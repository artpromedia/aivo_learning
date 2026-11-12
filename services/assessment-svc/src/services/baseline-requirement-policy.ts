/**
 * Baseline requirement-policy service (ADR 0014 Decision 1).
 *
 * Versioned, immutable requirement sets: every edit creates version n+1 with
 * `supersedes_id` lineage and a recomputed `policy_hash`; the superseded set
 * keeps its history forever (pinned sessions keep evaluating it). Waive /
 * reinstate are the ONLY in-place mutations (the audited runtime lever on
 * otherwise-immutable rows).
 *
 * Authority rules (pinned by test/baseline-requirements-api.test.ts):
 *   • parent callers manage ONLY source='parent' rows; system/district/
 *     school/programme rows are carried forward VERBATIM — a parent can
 *     never remove or weaken an org mandate (they see the exception path).
 *   • district/school callers manage ONLY their scoped rows and carry
 *     parent + system rows forward verbatim.
 *   • waiverAllowed=false rows can never be waived, by anyone.
 *   • Idempotent PUT: identical policy content (canonical hash) returns the
 *     current version instead of minting an empty new one.
 */
import { hasReadinessSchoolScope } from "../lib/readiness-read-access.js";
import type { FastifyRequest } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import {
  learners,
  users,
  learnerParents,
  baselineRequirementSets,
  baselineRequirements,
  enqueueAdaptiveEvent,
  BASELINE_EVIDENCE_TYPES,
  BASELINE_REQUIREMENT_SCOPES,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { emitAssessmentAudit } from "../lib/audit.js";
import { policyWaiverTotal } from "../lib/metrics.js";
import {
  computePolicyHash,
  enqueueReadinessChanged,
  ensureActiveRequirementSet,
  latestReadinessSnapshot,
  loadBaselineReadiness,
  persistReadinessSnapshot,
  readinessChangedPayload,
  type BaselineReadinessProjection,
} from "./baseline-readiness.js";

const SOURCE_SERVICE = "assessment-svc";
const BRAIN_RECHECK_PATH = "/api/brain/internal/readiness-recheck";

/** Policy sources an org-scope caller may manage. */
export type ManagedSource = "parent" | "district" | "school" | "programme" | "system";

/** Sources a caller may never touch — carried forward verbatim. */
const ORG_SOURCES = new Set(["district", "school", "programme"]);

export class PolicyAuthorizationError extends Error {
  readonly statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = "PolicyAuthorizationError";
  }
}

export class PolicyValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "PolicyValidationError";
  }
}

export interface PolicyActor {
  sub: string;
  role: string;
  tenantId: string | null;
}

/** Which policy source a caller manages; null = not authorized to PUT. */
export async function managedSourceForActor(
  db: any,
  actor: PolicyActor,
  learner: any,
): Promise<ManagedSource | null> {
  const role = String(actor.role ?? "").toUpperCase();
  // School and district staff manage their slice only with a CURRENT scope to
  // this learner's campus (lib/readiness-read-access.ts) — an active
  // assignment for a school admin / SPED lead, a campus of their district for
  // a district admin. Tenant membership alone used to be enough.
  if (role === "DISTRICT_ADMIN" || role === "SPED_LEAD" || role === "SCHOOL_ADMIN") {
    if (!(await hasReadinessSchoolScope(db, actor, learner))) return null;
    return role === "SCHOOL_ADMIN" ? "school" : "district";
  }
  if (role === "PLATFORM_ADMIN") return "parent"; // platform support acts on the family scope
  if (role === "PARENT" && learner.parentId === actor.sub) return "parent";
  // Equal-standing rule (spec §19 role matrix): an ACCEPTED/ACTIVE
  // learner_parents seat (invited co-parent / guardian) manages the parent
  // slice exactly like the primary — e.g. marking the additional parent
  // assessment optional or required. Keyed on the seat row, not the JWT role,
  // because an invited guardian's role depends on how they registered.
  if (isUuid(actor.sub)) {
    const [seat] = await db
      .select({ id: learnerParents.id })
      .from(learnerParents)
      .where(
        and(
          eq(learnerParents.learnerId, learner.id),
          eq(learnerParents.userId, actor.sub),
          inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
        ),
      )
      .limit(1);
    if (seat) return "parent";
  }
  return null;
}

/**
 * The learner's ACTIVE requirement set (creating the system-default v1 on
 * the fly for learners that predate the 0186 backfill).
 */
export async function getActiveSet(db: any, learnerOrId: any): Promise<any> {
  if (typeof learnerOrId === "string") {
    const [learner] = await db
      .select()
      .from(learners)
      .where(eq(learners.id, learnerOrId))
      .limit(1);
    if (!learner) throw new Error("learner_not_found");
    return ensureActiveRequirementSet(db, learner);
  }
  return ensureActiveRequirementSet(db, learnerOrId);
}

export interface RequirementSpec {
  evidenceType: string;
  relationshipRole?: string | null;
  relationshipId?: string | null;
  assessorUserId?: string | null;
  requirementScope?: string;
  discipline?: string | null;
  subject?: string | null;
  required?: boolean;
  dueAt?: string | null;
  waiverAllowed?: boolean;
}

const EVIDENCE_TYPES = new Set<string>(BASELINE_EVIDENCE_TYPES);
const SCOPES = new Set<string>(BASELINE_REQUIREMENT_SCOPES);
const ROLE_FOR_TYPE: Record<string, string | null> = {
  parent_assessment: "parent",
  caregiver_assessment: "caregiver",
  teacher_assessment: "teacher",
  therapist_assessment: "therapist",
  iep_document: null,
  support_plan: null,
  other_authorized_evidence: null,
};

/** Route-schema type coercion turns an explicit JSON null into "" for plain
 *  string fields; an empty string is never a valid uuid/role/date here, so
 *  both spellings mean "absent". */
const blankToUndef = (v: string | null | undefined): string | undefined =>
  typeof v === "string" && v.trim() === "" ? undefined : (v ?? undefined);

function normalizeSpec(rawSpec: RequirementSpec, source: ManagedSource) {
  const spec: RequirementSpec = {
    ...rawSpec,
    relationshipRole: blankToUndef(rawSpec.relationshipRole) as any,
    relationshipId: blankToUndef(rawSpec.relationshipId) as any,
    assessorUserId: blankToUndef(rawSpec.assessorUserId) as any,
    discipline: blankToUndef(rawSpec.discipline) as any,
    subject: blankToUndef(rawSpec.subject) as any,
    dueAt: blankToUndef(rawSpec.dueAt as any) as any,
  };
  if (!EVIDENCE_TYPES.has(spec.evidenceType)) {
    throw new PolicyValidationError(`invalid evidenceType: ${spec.evidenceType}`);
  }
  const scope = spec.requirementScope ?? "member_specific";
  if (!SCOPES.has(scope)) {
    throw new PolicyValidationError(`invalid requirementScope: ${scope}`);
  }
  if (scope === "discipline_any") {
    if (spec.evidenceType !== "therapist_assessment") {
      throw new PolicyValidationError("discipline_any applies to therapist_assessment only");
    }
    if (!spec.discipline) {
      throw new PolicyValidationError("discipline_any requires a discipline");
    }
  }
  const memberRole = ROLE_FOR_TYPE[spec.evidenceType] ?? null;
  if (scope === "member_specific" && memberRole && !spec.relationshipId && !spec.assessorUserId) {
    throw new PolicyValidationError(
      `member_specific ${spec.evidenceType} requires relationshipId or assessorUserId`,
    );
  }
  const dueAt = spec.dueAt ? new Date(spec.dueAt) : null;
  if (dueAt && Number.isNaN(dueAt.getTime())) {
    throw new PolicyValidationError("invalid dueAt");
  }
  return {
    evidenceType: spec.evidenceType,
    relationshipRole: spec.relationshipRole ?? memberRole,
    relationshipId: spec.relationshipId ?? null,
    assessorUserId: spec.assessorUserId ?? null,
    requirementScope: scope,
    discipline: spec.discipline ?? null,
    subject: spec.subject ?? null,
    required: spec.required !== false,
    dueAt,
    source,
    waiverAllowed: spec.waiverAllowed !== false,
  };
}

export interface ReplaceResult {
  set: any;
  requirements: any[];
  changed: boolean;
  readiness: BaselineReadinessProjection | null;
}

/**
 * Replace the caller-managed slice of the learner's requirements with a NEW
 * set version (immutability rule): out-of-scope rows are carried forward
 * verbatim (including their waiver ledger), the old set is marked SUPERSEDED,
 * and the policy hash is recomputed. Audit + outbox events ride the same
 * transaction. Identical content is a no-op returning the current version.
 */
export async function replaceRequirements(
  db: any,
  input: {
    learner: any;
    actor: PolicyActor;
    requirements: RequirementSpec[];
    startGate?: "strict" | "advisory";
    allowParentWaiver?: boolean;
    /**
     * Whether school staff with a current relationship to the learner may
     * PROCTOR the discovery run. An organisation decision: only a district or
     * school caller may change it; a parent edit carries it forward.
     */
    schoolProctoring?: "not_permitted" | "permitted";
    request: FastifyRequest;
  },
): Promise<ReplaceResult> {
  const { learner, actor } = input;
  const managed = await managedSourceForActor(db, actor, learner);
  if (!managed) {
    throw new PolicyAuthorizationError("not_authorized_to_manage_requirements");
  }
  if (input.startGate && input.startGate !== "strict" && input.startGate !== "advisory") {
    throw new PolicyValidationError("invalid startGate");
  }
  if (
    input.schoolProctoring !== undefined &&
    input.schoolProctoring !== "not_permitted" &&
    input.schoolProctoring !== "permitted"
  ) {
    throw new PolicyValidationError("invalid schoolProctoring");
  }

  // Ensure a current active set exists before entering the tx.
  await ensureActiveRequirementSet(db, learner);

  return db.transaction(async (tx: any) => {
    // Serialize concurrent edits on the active set row.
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

    // Rows the caller may NOT manage are carried forward VERBATIM — this is
    // the invariant that makes "a parent cannot remove a district row" (and
    // the system minimum) structural rather than a UI convention.
    const carried = existingRows.filter((r: any) => r.source !== managed);

    const managedRows = input.requirements.map((spec) => normalizeSpec(spec, managed));

    const hasOrgRows =
      carried.some((r: any) => ORG_SOURCES.has(r.source)) ||
      managedRows.some((r) => ORG_SOURCES.has(r.source));
    let startGate = active.startGate;
    if (input.startGate && input.startGate !== active.startGate) {
      if (managed === "parent" && hasOrgRows) {
        throw new PolicyAuthorizationError("start_gate_owned_by_org_policy");
      }
      startGate = input.startGate;
    }
    const allowParentWaiver =
      input.allowParentWaiver !== undefined && managed !== "parent"
        ? input.allowParentWaiver === true
        : active.allowParentWaiver;
    // School proctoring is the organisation's to decide. A parent (or
    // platform support acting on the family slice) asking to change it is
    // refused outright rather than silently ignored.
    const currentProctoring: string = active.schoolProctoring ?? "not_permitted";
    let schoolProctoring = currentProctoring;
    if (input.schoolProctoring !== undefined && input.schoolProctoring !== currentProctoring) {
      if (managed !== "district" && managed !== "school") {
        throw new PolicyAuthorizationError("school_proctoring_owned_by_org_policy");
      }
      schoolProctoring = input.schoolProctoring;
    }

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
      ...managedRows.map((r) => ({
        ...r,
        waivedAt: null,
        waivedBy: null,
        waiverReason: null,
        reinstatedAt: null,
      })),
    ];

    const setFields = {
      learnerId: learner.id,
      startGate,
      finalizeGate: "strict",
      allowParentWaiver: allowParentWaiver === true,
      schoolProctoring,
    };
    const nextHash = computePolicyHash(setFields, candidateRows);
    const currentHash = computePolicyHash(
      {
        learnerId: learner.id,
        startGate: active.startGate,
        finalizeGate: active.finalizeGate,
        allowParentWaiver: active.allowParentWaiver === true,
        schoolProctoring: currentProctoring,
      },
      existingRows,
    );
    if (nextHash === currentHash) {
      return { set: active, requirements: existingRows, changed: false, readiness: null };
    }

    // Highest-authority contributor across the new row set.
    const sourceOrder: ManagedSource[] = ["district", "school", "programme", "parent", "system"];
    const setSource =
      sourceOrder.find((s) => candidateRows.some((r: any) => r.source === s)) ?? "system";

    const now = new Date();
    // created_by / activated_by FK-reference users — a JWT sub without a
    // local users row (e.g. an org admin provisioned elsewhere) records null
    // rather than failing the whole edit.
    let actorUserId: string | null = null;
    if (isUuid(actor.sub)) {
      const [actorRow] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, actor.sub))
        .limit(1);
      actorUserId = actorRow?.id ?? null;
    }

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
        source: setSource,
        startGate,
        finalizeGate: "strict",
        allowParentWaiver: allowParentWaiver === true,
        schoolProctoring,
        effectiveFrom: now,
        createdBy: actorUserId,
        activatedBy: actorUserId,
        activatedAt: now,
        supersedesId: active.id,
        policyHash: nextHash,
      })
      .returning();

    const insertedRows: any[] = [];
    for (const r of candidateRows) {
      const [row] = await tx
        .insert(baselineRequirements)
        .values({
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
        })
        .returning();
      insertedRows.push(row);
    }

    // Evaluate against the NEW policy inside the same tx.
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
      targetPath: BRAIN_RECHECK_PATH,
      idempotencyKey: `reqset:${nextSet.id}:v${nextSet.version}`,
    });
    if (flipped) {
      await enqueueReadinessChanged(tx, { learner, readiness: loaded.readiness, snapshot });
    }

    await emitAssessmentAudit({
      db: tx,
      request: input.request,
      eventType: "BASELINE_REQUIREMENTS_REPLACED",
      tenantId: learner.tenantId ?? null,
      learnerId: learner.id,
      resourceId: nextSet.id,
      resourceType: "baseline_requirement_set",
      details: {
        version: nextSet.version,
        supersedesId: active.id,
        policyHash: nextHash,
        managedSource: managed,
        schoolProctoring,
        requirementCount: insertedRows.length,
        canStart: loaded.readiness.canStart,
        canFinalize: loaded.readiness.canFinalize,
      },
    });

    return { set: nextSet, requirements: insertedRows, changed: true, readiness: loaded.readiness };
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

function assertWaiverAuthority(
  actor: PolicyActor,
  learner: any,
  set: any,
  row: any,
  action: "waive" | "reinstate",
): void {
  if (row.waiverAllowed !== true) {
    throw new PolicyAuthorizationError("waiver_not_allowed_for_requirement");
  }
  const role = String(actor.role ?? "").toUpperCase();
  if (role === "PLATFORM_ADMIN") return;
  const sameTenant =
    learner.tenantId && actor.tenantId && String(actor.tenantId) === String(learner.tenantId);
  if (role === "PARENT" && learner.parentId === actor.sub) {
    // Parents may only waive rows they themselves demanded — org mandates
    // surface the exception path instead of a waive control.
    if (row.source !== "parent") {
      throw new PolicyAuthorizationError("waiver_not_allowed_for_source");
    }
    if (action === "waive" && set.allowParentWaiver !== true) {
      throw new PolicyAuthorizationError("parent_waiver_disabled_for_set");
    }
    return;
  }
  if ((role === "DISTRICT_ADMIN" || role === "SPED_LEAD") && sameTenant) {
    if (row.source === "district" || row.source === "programme" || row.source === "parent") return;
    throw new PolicyAuthorizationError("waiver_not_allowed_for_source");
  }
  if (role === "SCHOOL_ADMIN" && sameTenant) {
    if (row.source === "school") return;
    throw new PolicyAuthorizationError("waiver_not_allowed_for_source");
  }
  throw new PolicyAuthorizationError("not_authorized_to_waive");
}

export interface WaiverResult {
  requirement: any;
  readiness: BaselineReadinessProjection;
}

/**
 * Waive a LOCKED org requirement under an APPROVED policy exception.
 *
 * `waiver_allowed = false` rows are refused by every normal waiver path
 * (assertWaiverAuthority throws before anything else) — the exception
 * workflow is the ONE authority that may cross that line, and only after a
 * district admin approved the recorded request under step-up. The waiver
 * columns carry the exception id so the enforcement row and the decision
 * record stay permanently linked.
 */
export async function waiveRequirementByPolicyException(
  db: any,
  input: {
    learner: any;
    actor: PolicyActor;
    requirementId: string;
    exceptionId: string;
    reason?: string | null;
    request: FastifyRequest;
  },
): Promise<WaiverResult> {
  return applyWaiverAction(
    db,
    {
      ...input,
      reason: `policy_exception:${input.exceptionId}${input.reason ? ` — ${input.reason}` : ""}`,
    },
    "waive",
    { kind: "policy_exception", exceptionId: input.exceptionId },
  );
}

/** Waive a requirement (audited, reversible pre-baseline runtime lever). */
export async function waiveRequirement(
  db: any,
  input: {
    learner: any;
    actor: PolicyActor;
    requirementId: string;
    reason?: string | null;
    request: FastifyRequest;
  },
): Promise<WaiverResult> {
  return applyWaiverAction(db, input, "waive");
}

/** Reinstate a previously waived requirement. */
export async function reinstateRequirement(
  db: any,
  input: {
    learner: any;
    actor: PolicyActor;
    requirementId: string;
    reason?: string | null;
    request: FastifyRequest;
  },
): Promise<WaiverResult> {
  return applyWaiverAction(db, input, "reinstate");
}

async function applyWaiverAction(
  db: any,
  input: {
    learner: any;
    actor: PolicyActor;
    requirementId: string;
    reason?: string | null;
    request: FastifyRequest;
  },
  action: "waive" | "reinstate",
  override?: { kind: "policy_exception"; exceptionId: string },
): Promise<WaiverResult> {
  const { learner, actor } = input;
  return db.transaction(async (tx: any) => {
    const [row] = await tx
      .select()
      .from(baselineRequirements)
      .where(eq(baselineRequirements.id, input.requirementId))
      .for("update")
      .limit(1);
    if (!row || row.learnerId !== learner.id) {
      const err: any = new Error("requirement_not_found");
      err.statusCode = 404;
      throw err;
    }
    const [set] = await tx
      .select()
      .from(baselineRequirementSets)
      .where(eq(baselineRequirementSets.id, row.requirementSetId))
      .limit(1);
    if (!set || set.status !== "active") {
      const err: any = new Error("requirement_set_not_active");
      err.statusCode = 409;
      throw err;
    }

    // An approved policy exception is the one authority allowed past the
    // normal waiver gate (including waiver_allowed = false) — the approval
    // route has already verified the district-admin + step-up contract.
    if (!override) assertWaiverAuthority(actor, learner, set, row, action);

    const now = new Date();
    const currentlyWaived =
      row.waivedAt != null &&
      (row.reinstatedAt == null || new Date(row.reinstatedAt) < new Date(row.waivedAt));
    if (action === "waive" && currentlyWaived) {
      // Idempotent: waiving a waived row re-reads current state.
      const loaded = await loadBaselineReadiness(tx, { learnerId: learner.id });
      return { requirement: row, readiness: loaded.readiness };
    }
    if (action === "reinstate" && !currentlyWaived) {
      const loaded = await loadBaselineReadiness(tx, { learnerId: learner.id });
      return { requirement: row, readiness: loaded.readiness };
    }

    // waived_by FK-references users — record null for subs without a row.
    let actorUserId: string | null = null;
    if (isUuid(actor.sub)) {
      const [actorRow] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, actor.sub))
        .limit(1);
      actorUserId = actorRow?.id ?? null;
    }
    const patch =
      action === "waive"
        ? {
            waivedAt: now,
            waivedBy: actorUserId,
            waiverReason: input.reason ? String(input.reason).slice(0, 500) : null,
            reinstatedAt: null,
            updatedAt: now,
          }
        : { reinstatedAt: now, updatedAt: now };
    const [updated] = await tx
      .update(baselineRequirements)
      .set(patch)
      .where(eq(baselineRequirements.id, row.id))
      .returning();
    if (action === "waive") {
      policyWaiverTotal.increment(1, {
        source: String(row.source ?? "unknown"),
        role: String(actor.role ?? "unknown").toUpperCase(),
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
      aggregateType: "baseline_requirement",
      aggregateId: row.id,
      payload: readinessChangedPayload(loaded.readiness, snapshot.id) as unknown as Record<
        string,
        unknown
      >,
      sourceService: SOURCE_SERVICE,
      audience: "brain-svc",
      targetPath: BRAIN_RECHECK_PATH,
      idempotencyKey: `req${action}:${row.id}:${now.getTime()}`,
    });
    if (flipped) {
      await enqueueReadinessChanged(tx, { learner, readiness: loaded.readiness, snapshot });
    }

    await emitAssessmentAudit({
      db: tx,
      request: input.request,
      eventType: action === "waive" ? "BASELINE_REQUIREMENT_WAIVED" : "BASELINE_REQUIREMENT_REINSTATED",
      tenantId: learner.tenantId ?? null,
      learnerId: learner.id,
      resourceId: row.id,
      resourceType: "baseline_requirement",
      details: {
        requirementSetId: row.requirementSetId,
        evidenceType: row.evidenceType,
        source: row.source,
        ...(action === "waive" ? { reason: input.reason ?? null } : {}),
        ...(override ? { authority: override.kind, policyExceptionId: override.exceptionId } : {}),
        canStart: loaded.readiness.canStart,
        canFinalize: loaded.readiness.canFinalize,
      },
    });

    return { requirement: updated, readiness: loaded.readiness };
  });
}
