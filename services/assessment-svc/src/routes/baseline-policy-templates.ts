/**
 * District/school baseline policy templates (ADR 0014, migration 0189).
 *
 * Organizations author VERSIONED templates of baseline requirements; the
 * learner requirement set stays the ONE enforcement surface — templates are
 * the authoring surface that stamps district-sourced rows into in-scope
 * learners' sets. Lifecycle mirrors the learner sets:
 *
 *   POST   /api/assessments/baseline-policy-templates            create draft
 *   GET    /api/assessments/baseline-policy-templates            list (tenant)
 *   GET    /api/assessments/baseline-policy-templates/:id        read
 *   PUT    /api/assessments/baseline-policy-templates/:id        edit (DRAFT only —
 *                                                                ACTIVE is immutable → 409)
 *   POST   /api/assessments/baseline-policy-templates/:id/activate
 *          supersede the previous ACTIVE version, stamp policy_hash, THEN
 *          apply: for every in-scope learner (tenant match + scope_ref match
 *          against learners.schoolId/districtId when set) mint a new
 *          requirement-set version carrying existing parent/system rows
 *          VERBATIM plus this template's rows (source = template.scope,
 *          waiver_allowed from the rule, dueAt = now + dueDays). The minted
 *          set records source_scope_id = template id. Learners whose active
 *          set already carries identical rows from this template are skipped
 *          — re-activation is idempotent. Each applied learner gets
 *          BASELINE_REQUIREMENTS_CHANGED on the durable outbox.
 *
 *          ROW ATTRIBUTION (schema constraint, honest workaround): the
 *          frozen 0186 schema carries source_scope_id on requirement SETS
 *          only, not on individual requirement rows. Template-authored rows
 *          are therefore identified as (row.source == template.scope) AND
 *          (row's rule tuple ∈ this template lineage's rule tuples), and the
 *          minted set records the stamping template id. Two same-scope
 *          templates with byte-identical rule tuples are indistinguishable
 *          at the row level — semantically identical rows, an accepted
 *          limitation recorded in scratchpad recon/schema-change-requests.md
 *          (requesting baseline_requirements.source_scope_id).
 *   POST   /api/assessments/baseline-policy-templates/:id/archive
 *          end-date the template (status archived, effective_to) and mint
 *          new learner set versions WITHOUT this template lineage's rows —
 *          PROSPECTIVE ONLY: superseded/pinned historical set versions keep
 *          the rows forever (finalized sessions stay replayable), and
 *          parents regain full control of the go-forward policy.
 *   GET    /api/assessments/baseline-policy-templates/:id/coverage
 *          tenant-scoped aggregate: in-scope learner count, ready vs blocked
 *          (by blocker code), and the BLOCKED learners (id, displayName,
 *          blockerCodes) — never other tenants, no family-private details
 *          beyond the learner's display name.
 *   GET    /api/assessments/baseline-policy-templates/:id/audit
 *          the audit_events slice for this template.
 *
 * AUTHORIZATION: DISTRICT_ADMIN or SPED_LEAD of the SAME tenant only, plus
 * PLATFORM_ADMIN (whose reads are additionally audited). Cross-tenant access
 * is 403 even for valid org roles. Step-up: the platform's convention is the
 * `x-step-up-token` header (StepUpJWT, scope-bound, minted by identity-svc
 * /api/auth/step-up/*). When ADMIN_ENTERPRISE_STEP_UP_AUTH is on (default ON
 * in production) every MUTATION here requires a step-up token for scope
 * "config:update" verified against the caller. Honest limitation: the
 * single-use jti replay ledger lives in identity-svc and is not exported as
 * a reusable package, so this service verifies signature/purpose/scope/
 * subject/expiry — not single-use.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, or } from "drizzle-orm";
import {
  verifyJWT,
  loadAdminEnterpriseFlags,
  type StepUpJWT,
} from "@aivo/security";
import {
  learners,
  users,
  auditEvents,
  baselinePolicyTemplates,
  baselineRequirementSets,
  baselineRequirements,
  consumedStepUpJtis,
  enqueueAdaptiveEvent,
  BASELINE_TEMPLATE_SCOPES,
  BASELINE_EVIDENCE_TYPES,
  BASELINE_REQUIREMENT_SCOPES,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  canonicalJson,
  computePolicyHash,
  enqueueReadinessChanged,
  ensureActiveRequirementSet,
  latestReadinessSnapshot,
  loadBaselineReadiness,
  persistReadinessSnapshot,
  readinessChangedPayload,
  sha256Hex,
  BRAIN_READINESS_RECHECK_PATH,
} from "../services/baseline-readiness.js";
import { assessmentRouteLog } from "../lib/route-log.js";

const SOURCE_SERVICE = "assessment-svc";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

interface AuthClaims {
  sub: string;
  role: string;
  tenantId: string | null;
}

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

/**
 * Org authority for policy templates: DISTRICT_ADMIN / SPED_LEAD in-tenant,
 * or PLATFORM_ADMIN (audited by the callers). Returns the tenant the actor
 * operates on, or null when refused.
 */
function templateAuthority(
  user: AuthClaims,
  templateTenantId: string | null,
): { tenantId: string; platformAdmin: boolean } | null {
  const role = String(user.role ?? "").toUpperCase();
  if (role === "PLATFORM_ADMIN") {
    const tenantId = templateTenantId ?? (isUuid(user.tenantId) ? user.tenantId : null);
    return tenantId ? { tenantId, platformAdmin: true } : null;
  }
  if (role !== "DISTRICT_ADMIN" && role !== "SPED_LEAD") return null;
  if (!user.tenantId || !isUuid(user.tenantId)) return null;
  if (templateTenantId && String(templateTenantId) !== String(user.tenantId)) return null;
  return { tenantId: templateTenantId ?? user.tenantId, platformAdmin: false };
}

/** Step-up scope every template mutation is bound to. */
const STEP_UP_SCOPE = "config:update";

/**
 * Enforce the platform step-up convention on mutations when the
 * ADMIN_ENTERPRISE_STEP_UP_AUTH rollout flag is on. Returns true when the
 * request was refused (reply already sent).
 *
 * Single-use: consumption is an atomic INSERT ... ON CONFLICT DO NOTHING
 * into the shared `consumed_step_up_jtis` ledger (same table + semantics as
 * identity-svc's `checkAndConsumeJti`) — a conflict means the token was
 * already spent anywhere in the fleet, so replay is rejected with
 * STEP_UP_REPLAYED. Tokens without a jti cannot prove single-use and are
 * refused outright.
 */
const STEP_UP_JTI_RETENTION_MS = 6 * 60 * 1000; // ≥ token TTL (identity-svc parity)

// Exported: the policy-exception routes (same domain, same `config:update`
// scope, same single-use ledger) enforce the identical step-up contract on
// exception APPROVAL (doc 03: "Policy exception approve — step-up yes"), and
// the platform placement review of a profile revision does too. Routes that
// authenticate without populating `req.user` pass the verified caller's sub.
export async function stepUpRefused(
  req: any,
  reply: any,
  subject: string | undefined = req.user?.sub,
): Promise<boolean> {
  if (!loadAdminEnterpriseFlags().STEP_UP_AUTH) return false;
  const challenge = (code = "STEP_UP_REQUIRED") => {
    reply
      .header("WWW-Authenticate", "StepUp")
      .status(401)
      .send({ error: "Step-up required", code, scope: STEP_UP_SCOPE });
    return true;
  };
  const token = (req.headers["x-step-up-token"] || "") as string;
  if (!token) return challenge();
  let claims: StepUpJWT;
  try {
    claims = await verifyJWT<StepUpJWT>(token, { tokenUse: "exchange" });
  } catch {
    return challenge();
  }
  if (
    claims.purpose !== "step-up" ||
    // Round 9: require the explicit step_up token family.
    claims.token_use !== "step_up" ||
    claims.scope !== STEP_UP_SCOPE ||
    !subject ||
    claims.sub !== subject
  ) {
    return challenge();
  }
  if (!claims.jti) return challenge();
  const db = (req.server as any).db;
  const inserted = await db
    .insert(consumedStepUpJtis)
    .values({
      jti: claims.jti,
      userId: claims.sub ?? null,
      expiresAt: new Date(Date.now() + STEP_UP_JTI_RETENTION_MS),
    })
    .onConflictDoNothing()
    .returning({ jti: consumedStepUpJtis.jti });
  if (inserted.length === 0) return challenge("STEP_UP_REPLAYED");
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// Rules
// ─────────────────────────────────────────────────────────────────────────────

const EVIDENCE_TYPES = new Set<string>(BASELINE_EVIDENCE_TYPES);
const SCOPES = new Set<string>(BASELINE_REQUIREMENT_SCOPES);
const TEMPLATE_SCOPES = new Set<string>(BASELINE_TEMPLATE_SCOPES);
const ROLE_FOR_TYPE: Record<string, string | null> = {
  parent_assessment: "parent",
  caregiver_assessment: "caregiver",
  teacher_assessment: "teacher",
  therapist_assessment: "therapist",
  iep_document: null,
  support_plan: null,
  other_authorized_evidence: null,
};

export interface TemplateRuleSpec {
  evidenceType: string;
  relationshipRole?: string | null;
  requirementScope?: string;
  discipline?: string | null;
  subject?: string | null;
  required?: boolean;
  dueDays?: number | null;
  waiverAllowed?: boolean;
}

export interface NormalizedTemplateRule {
  evidenceType: string;
  relationshipRole: string | null;
  requirementScope: string;
  discipline: string | null;
  subject: string | null;
  required: boolean;
  dueDays: number | null;
  waiverAllowed: boolean;
}

class TemplateValidationError extends Error {
  readonly statusCode = 400;
}

/** Validate + normalize one template rule (exported for tests). */
export function normalizeTemplateRule(spec: TemplateRuleSpec): NormalizedTemplateRule {
  if (!EVIDENCE_TYPES.has(spec.evidenceType)) {
    throw new TemplateValidationError(`invalid evidenceType: ${spec.evidenceType}`);
  }
  const scope = spec.requirementScope ?? "role_any";
  if (!SCOPES.has(scope)) {
    throw new TemplateValidationError(`invalid requirementScope: ${scope}`);
  }
  if (scope === "member_specific") {
    // A tenant-wide template cannot anchor to one family's member.
    throw new TemplateValidationError(
      "member_specific rules are not valid in a policy template — templates apply per role/discipline",
    );
  }
  if (scope === "discipline_any") {
    if (spec.evidenceType !== "therapist_assessment") {
      throw new TemplateValidationError("discipline_any applies to therapist_assessment only");
    }
    if (!spec.discipline) {
      throw new TemplateValidationError("discipline_any requires a discipline");
    }
  }
  let dueDays: number | null = null;
  if (spec.dueDays !== undefined && spec.dueDays !== null) {
    if (!Number.isInteger(spec.dueDays) || spec.dueDays < 1 || spec.dueDays > 365) {
      throw new TemplateValidationError("dueDays must be an integer between 1 and 365");
    }
    dueDays = spec.dueDays;
  }
  return {
    evidenceType: spec.evidenceType,
    relationshipRole: spec.relationshipRole ?? ROLE_FOR_TYPE[spec.evidenceType] ?? null,
    requirementScope: scope,
    discipline: spec.discipline ?? null,
    subject: spec.subject ?? null,
    required: spec.required !== false,
    dueDays,
    // Org mandates default NON-waivable; the template must opt a rule in.
    waiverAllowed: spec.waiverAllowed === true,
  };
}

/** sha256:<hex> over the canonical serialization of scope + rules. */
export function computeTemplatePolicyHash(
  template: { scope: string; scopeRef: string | null },
  rules: NormalizedTemplateRule[],
): string {
  const body = canonicalJson({
    scope: template.scope,
    scopeRef: template.scopeRef ?? null,
    rules: rules.map((r) => canonicalJson(r)).sort(),
  });
  return `sha256:${sha256Hex(body)}`;
}

/** Tuple used for the idempotent-re-activation comparison (dueAt excluded —
 *  it is activation-time-relative by design). */
function ruleTuple(r: {
  evidenceType: string;
  relationshipRole: string | null;
  requirementScope: string;
  discipline: string | null;
  subject: string | null;
  required: boolean;
  waiverAllowed: boolean;
}): string {
  return canonicalJson([
    r.evidenceType,
    r.relationshipRole ?? null,
    r.requirementScope,
    r.discipline ?? null,
    r.subject ?? null,
    r.required === true,
    r.waiverAllowed === true,
  ]);
}

function serializeTemplate(t: any) {
  return {
    id: t.id,
    tenantId: t.tenantId,
    scope: t.scope,
    scopeRef: t.scopeRef,
    name: t.name,
    version: t.version,
    status: t.status,
    rules: t.rules,
    waiverRules: t.waiverRules,
    dueDefaults: t.dueDefaults,
    escalation: t.escalation,
    effectiveFrom: t.effectiveFrom,
    effectiveTo: t.effectiveTo,
    activatedAt: t.activatedAt,
    supersedesId: t.supersedesId,
    policyHash: t.policyHash,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

/**
 * All rule tuples ever authored by this template's lineage (every version of
 * (tenant, scope, name)) — the row-attribution key (see the header note on
 * the frozen 0186 schema).
 */
async function templateLineageTuples(db: any, template: any): Promise<Set<string>> {
  const rows = await db
    .select({ rules: baselinePolicyTemplates.rules })
    .from(baselinePolicyTemplates)
    .where(
      and(
        eq(baselinePolicyTemplates.tenantId, template.tenantId),
        eq(baselinePolicyTemplates.scope, template.scope),
        eq(baselinePolicyTemplates.name, template.name),
      ),
    );
  const tuples = new Set<string>();
  for (const r of rows) {
    for (const rule of (r.rules as any[]) ?? []) {
      if (rule && typeof rule === "object") {
        tuples.add(
          ruleTuple({
            evidenceType: String(rule.evidenceType ?? ""),
            relationshipRole: rule.relationshipRole ?? null,
            requirementScope: String(rule.requirementScope ?? "role_any"),
            discipline: rule.discipline ?? null,
            subject: rule.subject ?? null,
            required: rule.required !== false,
            waiverAllowed: rule.waiverAllowed === true,
          }),
        );
      }
    }
  }
  return tuples;
}

/** True when this row was authored by the template lineage (see header). */
function rowFromLineage(row: any, template: any, lineageTuples: Set<string>): boolean {
  return row.source === template.scope && lineageTuples.has(ruleTuple(row));
}

/** In-scope learners: tenant match + scope_ref match against
 *  learners.schoolId / learners.districtId when a scopeRef is set. */
async function learnersInScope(db: any, template: any): Promise<any[]> {
  const tenantCond = eq(learners.tenantId, template.tenantId);
  const ref: string | null = template.scopeRef ?? null;
  if (!ref) {
    return db.select().from(learners).where(tenantCond);
  }
  const refConds = [eq(learners.districtId, ref)];
  if (isUuid(ref)) refConds.push(eq(learners.schoolId, ref));
  return db
    .select()
    .from(learners)
    .where(and(tenantCond, refConds.length === 1 ? refConds[0] : or(...refConds)));
}

interface ApplyOutcome {
  applied: boolean;
  skipped: boolean;
}

/**
 * Stamp the template's rows into one learner's requirement set as a NEW set
 * version (learner sets stay immutable-per-version): rows NOT authored by
 * this template lineage — parent, system, other org templates — are carried
 * forward VERBATIM (waiver ledger included). Idempotent: an active set whose
 * this-template rows already equal the template's rules is left untouched.
 */
async function applyTemplateToLearner(
  db: any,
  input: {
    template: any;
    lineageTuples: Set<string>;
    rules: NormalizedTemplateRule[];
    learner: any;
    now: Date;
    actorUserId: string | null;
  },
): Promise<ApplyOutcome> {
  const { template, lineageTuples, rules, learner, now } = input;
  await ensureActiveRequirementSet(db, learner);
  return db.transaction(async (tx: any) => {
    const [active] = await tx
      .select()
      .from(baselineRequirementSets)
      .where(
        and(
          eq(baselineRequirementSets.learnerId, learner.id),
          eq(baselineRequirementSets.status, "active"),
        ),
      )
      .for("update")
      .limit(1);
    if (!active) throw new Error("baseline_requirement_set_unavailable");

    const existingRows = await tx
      .select()
      .from(baselineRequirements)
      .where(eq(baselineRequirements.requirementSetId, active.id));

    const managed = existingRows.filter((r: any) => rowFromLineage(r, template, lineageTuples));
    const wantedTuples = rules.map(ruleTuple).sort();
    const currentTuples = managed.map((r: any) => ruleTuple(r)).sort();
    if (
      wantedTuples.length === currentTuples.length &&
      wantedTuples.every((t, i) => t === currentTuples[i])
    ) {
      // The active set already carries exactly this template's rows —
      // idempotent re-activation.
      return { applied: false, skipped: true };
    }

    // Carried VERBATIM: everything this template lineage did not author.
    const carried = existingRows.filter((r: any) => !rowFromLineage(r, template, lineageTuples));
    const templateRowValues = rules.map((r) => ({
      learnerId: learner.id,
      evidenceType: r.evidenceType,
      relationshipRole: r.relationshipRole,
      relationshipId: null as string | null,
      assessorUserId: null as string | null,
      requirementScope: r.requirementScope,
      discipline: r.discipline,
      subject: r.subject,
      required: r.required,
      dueAt: r.dueDays != null ? new Date(now.getTime() + r.dueDays * 86_400_000) : null,
      source: template.scope,
      waiverAllowed: r.waiverAllowed,
      waivedAt: null as Date | null,
      waivedBy: null as string | null,
      waiverReason: null as string | null,
      reinstatedAt: null as Date | null,
    }));

    const candidateRows = [
      ...carried.map((r: any) => ({
        evidenceType: r.evidenceType,
        relationshipRole: r.relationshipRole,
        relationshipId: r.relationshipId,
        assessorUserId: r.assessorUserId,
        requirementScope: r.requirementScope,
        discipline: r.discipline,
        subject: r.subject,
        required: r.required,
        dueAt: r.dueAt,
        source: r.source,
        waiverAllowed: r.waiverAllowed,
        waivedAt: r.waivedAt,
        waivedBy: r.waivedBy,
        waiverReason: r.waiverReason,
        reinstatedAt: r.reinstatedAt,
      })),
      ...templateRowValues,
    ];

    const nextHash = computePolicyHash(
      {
        learnerId: learner.id,
        startGate: active.startGate,
        finalizeGate: active.finalizeGate,
        allowParentWaiver: active.allowParentWaiver === true,
        // Carried forward: a template changes requirements, never who may proctor.
        schoolProctoring: active.schoolProctoring ?? "not_permitted",
      },
      candidateRows,
    );

    const setNow = new Date();
    await tx
      .update(baselineRequirementSets)
      .set({ status: "superseded", effectiveTo: setNow, updatedAt: setNow })
      .where(eq(baselineRequirementSets.id, active.id));
    const [nextSet] = await tx
      .insert(baselineRequirementSets)
      .values({
        tenantId: learner.tenantId,
        learnerId: learner.id,
        version: active.version + 1,
        status: "active",
        source: template.scope,
        // Set-level template attribution (the 0186 schema's org-scope anchor).
        sourceScopeId: template.id,
        startGate: active.startGate,
        finalizeGate: "strict",
        allowParentWaiver: active.allowParentWaiver === true,
        schoolProctoring: active.schoolProctoring ?? "not_permitted",
        effectiveFrom: setNow,
        createdBy: input.actorUserId,
        activatedBy: input.actorUserId,
        activatedAt: setNow,
        supersedesId: active.id,
        policyHash: nextHash,
      })
      .returning();

    for (const r of candidateRows) {
      await tx.insert(baselineRequirements).values({
        requirementSetId: nextSet.id,
        learnerId: learner.id,
        evidenceType: r.evidenceType,
        relationshipRole: r.relationshipRole,
        relationshipId: r.relationshipId,
        assessorUserId: r.assessorUserId,
        requirementScope: r.requirementScope,
        discipline: r.discipline,
        subject: r.subject,
        required: r.required,
        dueAt: r.dueAt,
        source: r.source,
        waiverAllowed: r.waiverAllowed,
        waivedAt: r.waivedAt ?? null,
        waivedBy: r.waivedBy ?? null,
        waiverReason: r.waiverReason ?? null,
        reinstatedAt: r.reinstatedAt ?? null,
      });
    }

    // Readiness under the NEW policy + the mandatory change event, atomic
    // with the new set version.
    const loaded = await loadBaselineReadiness(tx, { learnerId: learner.id });
    const prev = await latestReadinessSnapshot(tx, learner.id);
    const snapshot = await persistReadinessSnapshot(tx, {
      learner,
      readiness: loaded.readiness,
      trigger: "requirements_changed",
    });
    const flipped =
      !prev ||
      prev.canStart !== loaded.readiness.canStart ||
      prev.canFinalize !== loaded.readiness.canFinalize;
    await enqueueAdaptiveEvent(tx, {
      tenantId: learner.tenantId,
      learnerId: learner.id,
      eventType: EVENTS.BASELINE_REQUIREMENTS_CHANGED,
      aggregateType: "baseline_requirement_set",
      aggregateId: nextSet.id,
      payload: readinessChangedPayload(loaded.readiness, snapshot.id) as unknown as Record<
        string,
        unknown
      >,
      sourceService: SOURCE_SERVICE,
      audience: "brain-svc",
      targetPath: BRAIN_READINESS_RECHECK_PATH,
      idempotencyKey: `template-apply:${template.id}:${learner.id}:v${nextSet.version}`,
    });
    if (flipped) {
      await enqueueReadinessChanged(tx, { learner, readiness: loaded.readiness, snapshot });
    }
    return { applied: true, skipped: false };
  });
}

/** Remove this template lineage's rows from one learner's ACTIVE set
 *  (prospective only — superseded versions keep their history). */
async function removeTemplateFromLearner(
  db: any,
  input: {
    template: any;
    lineageTuples: Set<string>;
    learner: any;
    actorUserId: string | null;
  },
): Promise<ApplyOutcome> {
  const { template, lineageTuples, learner } = input;
  return db.transaction(async (tx: any) => {
    const [active] = await tx
      .select()
      .from(baselineRequirementSets)
      .where(
        and(
          eq(baselineRequirementSets.learnerId, learner.id),
          eq(baselineRequirementSets.status, "active"),
        ),
      )
      .for("update")
      .limit(1);
    if (!active) return { applied: false, skipped: true };
    const existingRows = await tx
      .select()
      .from(baselineRequirements)
      .where(eq(baselineRequirements.requirementSetId, active.id));
    const carried = existingRows.filter((r: any) => !rowFromLineage(r, template, lineageTuples));
    if (carried.length === existingRows.length) return { applied: false, skipped: true };

    const nextHash = computePolicyHash(
      {
        learnerId: learner.id,
        startGate: active.startGate,
        finalizeGate: active.finalizeGate,
        allowParentWaiver: active.allowParentWaiver === true,
        schoolProctoring: active.schoolProctoring ?? "not_permitted",
      },
      carried,
    );
    const now = new Date();
    await tx
      .update(baselineRequirementSets)
      .set({ status: "superseded", effectiveTo: now, updatedAt: now })
      .where(eq(baselineRequirementSets.id, active.id));
    const [nextSet] = await tx
      .insert(baselineRequirementSets)
      .values({
        tenantId: learner.tenantId,
        learnerId: learner.id,
        version: active.version + 1,
        status: "active",
        source: active.source,
        startGate: active.startGate,
        finalizeGate: "strict",
        allowParentWaiver: active.allowParentWaiver === true,
        schoolProctoring: active.schoolProctoring ?? "not_permitted",
        effectiveFrom: now,
        createdBy: input.actorUserId,
        activatedBy: input.actorUserId,
        activatedAt: now,
        supersedesId: active.id,
        policyHash: nextHash,
      })
      .returning();
    for (const r of carried) {
      await tx.insert(baselineRequirements).values({
        requirementSetId: nextSet.id,
        learnerId: learner.id,
        evidenceType: r.evidenceType,
        relationshipRole: r.relationshipRole,
        relationshipId: r.relationshipId,
        assessorUserId: r.assessorUserId,
        requirementScope: r.requirementScope,
        discipline: r.discipline,
        subject: r.subject,
        required: r.required,
        dueAt: r.dueAt,
        source: r.source,
        waiverAllowed: r.waiverAllowed,
        waivedAt: r.waivedAt ?? null,
        waivedBy: r.waivedBy ?? null,
        waiverReason: r.waiverReason ?? null,
        reinstatedAt: r.reinstatedAt ?? null,
      });
    }
    const loaded = await loadBaselineReadiness(tx, { learnerId: learner.id });
    const prev = await latestReadinessSnapshot(tx, learner.id);
    const snapshot = await persistReadinessSnapshot(tx, {
      learner,
      readiness: loaded.readiness,
      trigger: "requirements_changed",
    });
    const flipped =
      !prev ||
      prev.canStart !== loaded.readiness.canStart ||
      prev.canFinalize !== loaded.readiness.canFinalize;
    await enqueueAdaptiveEvent(tx, {
      tenantId: learner.tenantId,
      learnerId: learner.id,
      eventType: EVENTS.BASELINE_REQUIREMENTS_CHANGED,
      aggregateType: "baseline_requirement_set",
      aggregateId: nextSet.id,
      payload: readinessChangedPayload(loaded.readiness, snapshot.id) as unknown as Record<
        string,
        unknown
      >,
      sourceService: SOURCE_SERVICE,
      audience: "brain-svc",
      targetPath: BRAIN_READINESS_RECHECK_PATH,
      idempotencyKey: `template-archive:${template.id}:${learner.id}:v${nextSet.version}`,
    });
    if (flipped) {
      await enqueueReadinessChanged(tx, { learner, readiness: loaded.readiness, snapshot });
    }
    return { applied: true, skipped: false };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Routes
// ─────────────────────────────────────────────────────────────────────────────

const idParamsSchema = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string" } },
} as const;

const rulesBodySchema = {
  type: "array",
  maxItems: 40,
  items: {
    type: "object",
    required: ["evidenceType"],
    properties: {
      evidenceType: { type: "string" },
      relationshipRole: { type: "string", maxLength: 16 },
      requirementScope: { type: "string", maxLength: 20 },
      discipline: { type: "string", maxLength: 40 },
      subject: { type: "string", maxLength: 60 },
      required: { type: "boolean" },
      dueDays: { type: "integer", minimum: 1, maximum: 365 },
      waiverAllowed: { type: "boolean" },
    },
    additionalProperties: false,
  },
} as const;

export async function registerBaselinePolicyTemplateRoutes(app: FastifyInstance) {
  const db = () => (app as any).db;

  async function actorUserIdOf(user: AuthClaims): Promise<string | null> {
    if (!isUuid(user.sub)) return null;
    const [row] = await db()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, user.sub))
      .limit(1);
    return row?.id ?? null;
  }

  async function loadTemplate(id: string): Promise<any | null> {
    if (!isUuid(id)) return null;
    const [row] = await db()
      .select()
      .from(baselinePolicyTemplates)
      .where(eq(baselinePolicyTemplates.id, id))
      .limit(1);
    return row ?? null;
  }

  async function auditPlatformAdminRead(
    req: any,
    template: any,
    what: "BASELINE_POLICY_TEMPLATE_COVERAGE_VIEWED" | "BASELINE_POLICY_TEMPLATE_AUDIT_VIEWED",
  ) {
    await emitAssessmentAudit({
      db: db(),
      request: req,
      eventType: what,
      tenantId: template.tenantId ?? null,
      learnerId: template.id, // template-scoped read; no single learner
      resourceId: template.id,
      resourceType: "baseline_policy_template",
      details: { scope: template.scope, name: template.name, version: template.version },
    });
  }

  // ===================================================================
  // POST /api/assessments/baseline-policy-templates  — create draft
  // ===================================================================
  app.post(
    "/api/assessments/baseline-policy-templates",
    {
      schema: {
        tags: ["Baseline Policy Templates"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["name", "scope", "rules"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 160 },
            scope: { type: "string", enum: [...BASELINE_TEMPLATE_SCOPES] },
            scopeRef: { type: "string", maxLength: 120 },
            rules: rulesBodySchema,
            waiverRules: { type: "object" },
            dueDefaults: { type: "object" },
            escalation: { type: "object" },
            // PLATFORM_ADMIN only: act on a specific tenant.
            tenantId: { type: "string" },
          },
          additionalProperties: false,
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const body = req.body as any;
      const authority = templateAuthority(
        user,
        isUuid(body.tenantId) ? body.tenantId : null,
      );
      if (!authority) return reply.status(403).send({ error: "Access denied" });
      if (await stepUpRefused(req, reply)) return;
      if (!TEMPLATE_SCOPES.has(body.scope)) {
        return reply.status(400).send({ error: `invalid scope: ${body.scope}` });
      }

      let rules: NormalizedTemplateRule[];
      try {
        rules = (body.rules as TemplateRuleSpec[]).map(normalizeTemplateRule);
      } catch (err: any) {
        return reply.status(400).send({ error: err.message });
      }
      if (rules.length === 0) {
        return reply.status(400).send({ error: "a template needs at least one rule" });
      }

      const priorVersions = await db()
        .select({ version: baselinePolicyTemplates.version })
        .from(baselinePolicyTemplates)
        .where(
          and(
            eq(baselinePolicyTemplates.tenantId, authority.tenantId),
            eq(baselinePolicyTemplates.scope, body.scope),
            eq(baselinePolicyTemplates.name, body.name),
          ),
        );
      const nextVersion =
        priorVersions.reduce((m: number, r: { version: number }) => Math.max(m, r.version), 0) + 1;

      const actorUserId = await actorUserIdOf(user);
      const [created] = await db()
        .insert(baselinePolicyTemplates)
        .values({
          tenantId: authority.tenantId,
          scope: body.scope,
          scopeRef: body.scopeRef ?? null,
          name: body.name,
          version: nextVersion,
          status: "draft",
          rules,
          waiverRules: body.waiverRules ?? {},
          dueDefaults: body.dueDefaults ?? {},
          escalation: body.escalation ?? {},
          createdBy: actorUserId,
          policyHash: computeTemplatePolicyHash(
            { scope: body.scope, scopeRef: body.scopeRef ?? null },
            rules,
          ),
        })
        .returning();

      await emitAssessmentAudit({
        db: db(),
        request: req as any,
        eventType: "BASELINE_POLICY_TEMPLATE_CREATED",
        tenantId: authority.tenantId,
        learnerId: created.id,
        resourceId: created.id,
        resourceType: "baseline_policy_template",
        details: {
          scope: created.scope,
          scopeRef: created.scopeRef,
          name: created.name,
          version: created.version,
          ruleCount: rules.length,
          platformAdmin: authority.platformAdmin,
        },
      });

      return reply.status(201).send({ template: serializeTemplate(created) });
    },
  );

  // ===================================================================
  // GET /api/assessments/baseline-policy-templates — tenant-scoped list
  // ===================================================================
  app.get(
    "/api/assessments/baseline-policy-templates",
    {
      schema: {
        tags: ["Baseline Policy Templates"],
        security: [{ bearerAuth: [] }],
        querystring: {
          type: "object",
          properties: {
            status: { type: "string", maxLength: 16 },
            tenantId: { type: "string" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const q = (req.query ?? {}) as { status?: string; tenantId?: string };
      const authority = templateAuthority(user, isUuid(q.tenantId) ? q.tenantId : null);
      if (!authority) return reply.status(403).send({ error: "Access denied" });

      const conds = [eq(baselinePolicyTemplates.tenantId, authority.tenantId)];
      if (q.status) conds.push(eq(baselinePolicyTemplates.status, q.status));
      const rows = await db()
        .select()
        .from(baselinePolicyTemplates)
        .where(and(...conds))
        .orderBy(desc(baselinePolicyTemplates.createdAt))
        .limit(200);
      return reply.send({ templates: rows.map(serializeTemplate) });
    },
  );

  // ===================================================================
  // GET /api/assessments/baseline-policy-templates/:id
  // ===================================================================
  app.get(
    "/api/assessments/baseline-policy-templates/:id",
    {
      schema: {
        tags: ["Baseline Policy Templates"],
        security: [{ bearerAuth: [] }],
        params: idParamsSchema,
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { id } = req.params as { id: string };
      const template = await loadTemplate(id);
      if (!template) return reply.status(404).send({ error: "Template not found" });
      if (!templateAuthority(user, template.tenantId)) {
        return reply.status(403).send({ error: "Access denied" });
      }
      return reply.send({ template: serializeTemplate(template) });
    },
  );

  // ===================================================================
  // PUT /api/assessments/baseline-policy-templates/:id — DRAFT only
  // ===================================================================
  app.put(
    "/api/assessments/baseline-policy-templates/:id",
    {
      schema: {
        tags: ["Baseline Policy Templates"],
        security: [{ bearerAuth: [] }],
        params: idParamsSchema,
        body: {
          type: "object",
          properties: {
            name: { type: "string", minLength: 1, maxLength: 160 },
            scopeRef: { type: "string", maxLength: 120 },
            rules: rulesBodySchema,
            waiverRules: { type: "object" },
            dueDefaults: { type: "object" },
            escalation: { type: "object" },
          },
          additionalProperties: false,
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { id } = req.params as { id: string };
      const body = req.body as any;
      const template = await loadTemplate(id);
      if (!template) return reply.status(404).send({ error: "Template not found" });
      const authority = templateAuthority(user, template.tenantId);
      if (!authority) return reply.status(403).send({ error: "Access denied" });
      if (await stepUpRefused(req, reply)) return;
      if (template.status !== "draft") {
        // ACTIVE (and superseded/archived) templates are IMMUTABLE — edits
        // are a new draft version (POST with the same name).
        return reply.status(409).send({
          error: "template_immutable",
          message: `A ${template.status} template cannot be edited; create a new draft version.`,
        });
      }

      let rules: NormalizedTemplateRule[] | undefined;
      if (body.rules !== undefined) {
        try {
          rules = (body.rules as TemplateRuleSpec[]).map(normalizeTemplateRule);
        } catch (err: any) {
          return reply.status(400).send({ error: err.message });
        }
        if (rules.length === 0) {
          return reply.status(400).send({ error: "a template needs at least one rule" });
        }
      }
      const nextScopeRef = body.scopeRef !== undefined ? (body.scopeRef ?? null) : template.scopeRef;
      const nextRules = rules ?? (template.rules as NormalizedTemplateRule[]);
      const [updated] = await db()
        .update(baselinePolicyTemplates)
        .set({
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.scopeRef !== undefined ? { scopeRef: body.scopeRef ?? null } : {}),
          ...(rules ? { rules } : {}),
          ...(body.waiverRules !== undefined ? { waiverRules: body.waiverRules ?? {} } : {}),
          ...(body.dueDefaults !== undefined ? { dueDefaults: body.dueDefaults ?? {} } : {}),
          ...(body.escalation !== undefined ? { escalation: body.escalation ?? {} } : {}),
          policyHash: computeTemplatePolicyHash(
            { scope: template.scope, scopeRef: nextScopeRef },
            nextRules,
          ),
          updatedAt: new Date(),
        })
        .where(
          and(eq(baselinePolicyTemplates.id, template.id), eq(baselinePolicyTemplates.status, "draft")),
        )
        .returning();
      if (!updated) return reply.status(409).send({ error: "template_immutable" });

      await emitAssessmentAudit({
        db: db(),
        request: req as any,
        eventType: "BASELINE_POLICY_TEMPLATE_UPDATED",
        tenantId: template.tenantId,
        learnerId: template.id,
        resourceId: template.id,
        resourceType: "baseline_policy_template",
        details: {
          name: updated.name,
          version: updated.version,
          ruleCount: (updated.rules as unknown[]).length,
          platformAdmin: authority.platformAdmin,
        },
      });
      return reply.send({ template: serializeTemplate(updated) });
    },
  );

  // ===================================================================
  // POST .../:id/activate — supersede previous active, then apply
  // ===================================================================
  app.post(
    "/api/assessments/baseline-policy-templates/:id/activate",
    {
      schema: {
        tags: ["Baseline Policy Templates"],
        security: [{ bearerAuth: [] }],
        params: idParamsSchema,
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { id } = req.params as { id: string };
      const template = await loadTemplate(id);
      if (!template) return reply.status(404).send({ error: "Template not found" });
      const authority = templateAuthority(user, template.tenantId);
      if (!authority) return reply.status(403).send({ error: "Access denied" });
      if (await stepUpRefused(req, reply)) return;
      if (template.status !== "draft" && template.status !== "active") {
        return reply.status(409).send({
          error: "template_not_activatable",
          message: `A ${template.status} template cannot be activated.`,
        });
      }

      let rules: NormalizedTemplateRule[];
      try {
        rules = (template.rules as TemplateRuleSpec[]).map(normalizeTemplateRule);
      } catch (err: any) {
        return reply.status(409).send({ error: `template rules invalid: ${err.message}` });
      }
      const actorUserId = await actorUserIdOf(user);

      // 1) Activate the template row (supersede the previous ACTIVE version
      //    of the same (tenant, scope, name)), stamping policy_hash. A POST
      //    against an already-ACTIVE template just re-runs the apply below —
      //    idempotent re-activation is how a partially-failed apply is
      //    completed.
      let activated = template;
      if (template.status === "draft") {
        activated = await db().transaction(async (tx: any) => {
          const now = new Date();
          const prior = await tx
            .select()
            .from(baselinePolicyTemplates)
            .where(
              and(
                eq(baselinePolicyTemplates.tenantId, template.tenantId),
                eq(baselinePolicyTemplates.scope, template.scope),
                eq(baselinePolicyTemplates.name, template.name),
                eq(baselinePolicyTemplates.status, "active"),
              ),
            )
            .for("update");
          for (const p of prior) {
            await tx
              .update(baselinePolicyTemplates)
              .set({ status: "superseded", effectiveTo: now, updatedAt: now })
              .where(eq(baselinePolicyTemplates.id, p.id));
          }
          const [row] = await tx
            .update(baselinePolicyTemplates)
            .set({
              status: "active",
              activatedAt: now,
              activatedBy: actorUserId,
              effectiveFrom: now,
              supersedesId: prior[0]?.id ?? template.supersedesId ?? null,
              policyHash: computeTemplatePolicyHash(
                { scope: template.scope, scopeRef: template.scopeRef ?? null },
                rules,
              ),
              rules,
              updatedAt: now,
            })
            .where(eq(baselinePolicyTemplates.id, template.id))
            .returning();
          return row;
        });
      }

      // 2) THEN apply to every in-scope learner — one transaction per
      //    learner so a single bad learner row cannot poison the batch; the
      //    per-learner apply is idempotent, so re-POSTing activate finishes
      //    a partial run.
      const lineageTuples = await templateLineageTuples(db(), activated);
      const scoped = await learnersInScope(db(), activated);
      let applied = 0;
      let skipped = 0;
      const failures: Array<{ learnerId: string; error: string }> = [];
      const now = new Date();
      for (const learner of scoped) {
        try {
          const outcome = await applyTemplateToLearner(db(), {
            template: activated,
            lineageTuples,
            rules,
            learner,
            now,
            actorUserId,
          });
          if (outcome.applied) applied += 1;
          else skipped += 1;
        } catch (err: any) {
          failures.push({ learnerId: learner.id, error: String(err?.message ?? err) });
          assessmentRouteLog.logger.error(
            { learner_id: learner.id, err_message: err?.message, template_id: activated.id },
            "baseline_policy_template_apply_failed",
          );
        }
      }

      await emitAssessmentAudit({
        db: db(),
        request: req as any,
        eventType: "BASELINE_POLICY_TEMPLATE_ACTIVATED",
        tenantId: activated.tenantId,
        learnerId: activated.id,
        resourceId: activated.id,
        resourceType: "baseline_policy_template",
        details: {
          name: activated.name,
          version: activated.version,
          policyHash: activated.policyHash,
          learnersInScope: scoped.length,
          applied,
          skipped,
          failed: failures.length,
          platformAdmin: authority.platformAdmin,
        },
      });

      return reply.status(failures.length > 0 ? 207 : 200).send({
        template: serializeTemplate(activated),
        apply: {
          learnersInScope: scoped.length,
          applied,
          skipped,
          failures,
        },
      });
    },
  );

  // ===================================================================
  // POST .../:id/archive — end-date; parents regain go-forward control
  // ===================================================================
  app.post(
    "/api/assessments/baseline-policy-templates/:id/archive",
    {
      schema: {
        tags: ["Baseline Policy Templates"],
        security: [{ bearerAuth: [] }],
        params: idParamsSchema,
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { id } = req.params as { id: string };
      const template = await loadTemplate(id);
      if (!template) return reply.status(404).send({ error: "Template not found" });
      const authority = templateAuthority(user, template.tenantId);
      if (!authority) return reply.status(403).send({ error: "Access denied" });
      if (await stepUpRefused(req, reply)) return;
      if (template.status === "draft") {
        // A never-activated draft has stamped nothing; archiving it is a
        // simple terminal state.
        await db()
          .update(baselinePolicyTemplates)
          .set({ status: "archived", effectiveTo: new Date(), updatedAt: new Date() })
          .where(eq(baselinePolicyTemplates.id, template.id));
      } else if (template.status === "active" || template.status === "superseded") {
        await db()
          .update(baselinePolicyTemplates)
          .set({ status: "archived", effectiveTo: new Date(), updatedAt: new Date() })
          .where(eq(baselinePolicyTemplates.id, template.id));
      }
      // else: already archived — the learner-set cleanup below is idempotent.

      const actorUserId = await actorUserIdOf(user);
      // PROSPECTIVE ONLY: existing (superseded/pinned) learner set versions
      // keep their rows — history and finalized sessions stay replayable.
      // The ACTIVE set of each in-scope learner gets a NEW version WITHOUT
      // this lineage's rows, so parents regain full go-forward control.
      const lineageTuples = await templateLineageTuples(db(), template);
      const scoped = await learnersInScope(db(), template);
      let cleaned = 0;
      let untouched = 0;
      const failures: Array<{ learnerId: string; error: string }> = [];
      for (const learner of scoped) {
        try {
          const outcome = await removeTemplateFromLearner(db(), {
            template,
            lineageTuples,
            learner,
            actorUserId,
          });
          if (outcome.applied) cleaned += 1;
          else untouched += 1;
        } catch (err: any) {
          failures.push({ learnerId: learner.id, error: String(err?.message ?? err) });
          assessmentRouteLog.logger.error(
            { learner_id: learner.id, err_message: err?.message, template_id: template.id },
            "baseline_policy_template_archive_cleanup_failed",
          );
        }
      }

      await emitAssessmentAudit({
        db: db(),
        request: req as any,
        eventType: "BASELINE_POLICY_TEMPLATE_ARCHIVED",
        tenantId: template.tenantId,
        learnerId: template.id,
        resourceId: template.id,
        resourceType: "baseline_policy_template",
        details: {
          name: template.name,
          version: template.version,
          learnersInScope: scoped.length,
          cleaned,
          untouched,
          failed: failures.length,
          platformAdmin: authority.platformAdmin,
        },
      });

      return reply.status(failures.length > 0 ? 207 : 200).send({
        archived: true,
        cleanup: { learnersInScope: scoped.length, cleaned, untouched, failures },
      });
    },
  );

  // ===================================================================
  // GET .../:id/coverage — tenant-scoped readiness aggregate
  // ===================================================================
  app.get(
    "/api/assessments/baseline-policy-templates/:id/coverage",
    {
      schema: {
        tags: ["Baseline Policy Templates"],
        security: [{ bearerAuth: [] }],
        params: idParamsSchema,
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { id } = req.params as { id: string };
      const template = await loadTemplate(id);
      if (!template) return reply.status(404).send({ error: "Template not found" });
      const authority = templateAuthority(user, template.tenantId);
      if (!authority) return reply.status(403).send({ error: "Access denied" });
      if (authority.platformAdmin) {
        await auditPlatformAdminRead(req as any, template, "BASELINE_POLICY_TEMPLATE_COVERAGE_VIEWED");
      }

      const scoped = await learnersInScope(db(), template);
      let ready = 0;
      const blockedByCode: Record<string, number> = {};
      const blockedLearners: Array<{
        id: string;
        displayName: string;
        blockerCodes: string[];
      }> = [];
      for (const learner of scoped) {
        // Tenant learners only (learnersInScope is tenant-bound); the
        // projection surfaces machine codes + display name — never
        // family-private evidence details.
        const loaded = await loadBaselineReadiness(db(), { learnerId: learner.id });
        if (loaded.readiness.canStart) {
          ready += 1;
          continue;
        }
        const codes = [...new Set(loaded.readiness.blockers.map((b) => b.code))];
        for (const code of codes) blockedByCode[code] = (blockedByCode[code] ?? 0) + 1;
        blockedLearners.push({
          id: learner.id,
          displayName: String(learner.name ?? "Learner"),
          blockerCodes: codes,
        });
      }

      return reply.send({
        templateId: template.id,
        tenantId: template.tenantId,
        scope: template.scope,
        scopeRef: template.scopeRef,
        learnersInScope: scoped.length,
        ready,
        blocked: blockedLearners.length,
        blockedByCode,
        blockedLearners,
      });
    },
  );

  // ===================================================================
  // GET .../:id/audit — audit_events slice for this template
  // ===================================================================
  app.get(
    "/api/assessments/baseline-policy-templates/:id/audit",
    {
      schema: {
        tags: ["Baseline Policy Templates"],
        security: [{ bearerAuth: [] }],
        params: idParamsSchema,
        querystring: {
          type: "object",
          properties: { limit: { type: "integer", minimum: 1, maximum: 200 } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { id } = req.params as { id: string };
      const { limit } = (req.query ?? {}) as { limit?: number };
      const template = await loadTemplate(id);
      if (!template) return reply.status(404).send({ error: "Template not found" });
      const authority = templateAuthority(user, template.tenantId);
      if (!authority) return reply.status(403).send({ error: "Access denied" });
      if (authority.platformAdmin) {
        await auditPlatformAdminRead(req as any, template, "BASELINE_POLICY_TEMPLATE_AUDIT_VIEWED");
      }

      const rows = await db()
        .select({
          id: auditEvents.id,
          eventType: auditEvents.eventType,
          userId: auditEvents.userId,
          resourceType: auditEvents.resourceType,
          resourceId: auditEvents.resourceId,
          details: auditEvents.details,
          createdAt: auditEvents.createdAt,
        })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.resourceId, template.id),
            eq(auditEvents.resourceType, "baseline_policy_template"),
            eq(auditEvents.tenantId, template.tenantId),
          ),
        )
        .orderBy(desc(auditEvents.createdAt))
        .limit(limit ?? 50);

      return reply.send({ templateId: template.id, events: rows });
    },
  );
}
