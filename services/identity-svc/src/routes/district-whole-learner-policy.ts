/**
 * SEC-4 — the district's policy for sensitive whole-learner (P8 health &
 * SEL) content: the ONLY writer of
 * `district_settings.feature_overrides.wholeLearnerSensitiveContent`
 * (the generic PUT /api/district/settings refuses that key).
 *
 *   GET  /api/district/whole-learner/policy                       view
 *   GET  /api/district/whole-learner/policy/history               versions
 *   POST /api/district/whole-learner/policy/proposals             step-up
 *   POST /api/district/whole-learner/policy/proposals/:id/approve step-up, a DIFFERENT admin
 *   POST /api/district/whole-learner/policy/proposals/:id/reject  step-up, a DIFFERENT admin
 *   POST /api/district/whole-learner/policy/revoke                step-up, one admin
 *
 * Two-person rule: a proposal is a pending change request (proposer, value,
 * reason) in `district_whole_learner_policies`; nothing is written to the
 * district settings until a different district admin of the same tenant
 * approves it with their own step-up. Turning content OFF (revoke) needs
 * one admin with step-up, because switching off is always allowed.
 *
 * Every write needs a verified `x-step-up-token` (scope config:update),
 * enforced whatever ADMIN_ENTERPRISE_STEP_UP_AUTH says. Tenant comes from
 * the verified bearer only (requireDistrictAdmin). Impersonated sessions
 * cannot propose, decide or revoke. Every write leaves a hash-chained
 * admin_audit_log row carrying the value, plus a district activity row.
 *
 * Wire contract: docs/whole-learner/wire-contract.md.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import {
  adminAuditLog,
  appendAudit,
  buildWholeLearnerSetting,
  computeTopicBindings,
  consentModeAtLeastAsStrict,
  districtActivityLog,
  districtSettings,
  districtWholeLearnerPolicies,
  isWholeLearnerConsentMode,
  isWholeLearnerGradeBand,
  isWholeLearnerSensitiveTopic,
  revokedWholeLearnerSetting,
  tenants,
  tenantVerificationRefusal,
  users,
  wholeLearnerPolicyPacks,
  WHOLE_LEARNER_POLICY_GRADE_BANDS,
  WHOLE_LEARNER_SENSITIVE_TOPICS,
  WHOLE_LEARNER_SETTING_KEY,
  type WholeLearnerPolicyConsentMode,
  type WholeLearnerPolicyGradeBand,
  type WholeLearnerSensitiveTopic,
  type WholeLearnerTopicChoice,
} from "@aivo/db";
import { requireDistrictAdmin } from "../hooks/require-district-admin.js";
import { requireStepUp } from "./step-up.js";

export const WHOLE_LEARNER_POLICY_PATH = "/api/district/whole-learner/policy";
export const WHOLE_LEARNER_POLICY_STEP_UP_SCOPE = "config:update" as const;

const CHECKIN_TOPIC: WholeLearnerSensitiveTopic = "feelings_checkin";
const TITLE_IV_CITATION = {
  authority: "ESSA Title IV",
  citation: "20 U.S.C. §7101 ff. (§4001(a)): prior written, informed parent consent before a Title IV–funded mental-health assessment or service",
  url: null,
};

interface Citation {
  authority: string;
  citation: string;
  url?: string | null;
}

interface Floor {
  topic: WholeLearnerSensitiveTopic;
  allowed: boolean;
  gradeBands: WholeLearnerPolicyGradeBand[];
  consentMode: WholeLearnerPolicyConsentMode;
  noticeLeadDays: number;
  parentInspectionRequired: boolean;
  crisisProtocolRequired: boolean;
  dpiaRequired: boolean;
  ruleId: string | null;
  citations: Citation[];
}

interface CrisisProtocol {
  responderRole: string;
  hours: string;
  afterHoursFallback: string;
}

type Refusal = { status: number; body: Record<string, unknown> };

/**
 * Typed refusals use the programme error envelope the web client reads with
 * `contractErrors` (`{ error: { code, message, retryable, ...details } }`),
 * so a screen can branch on `policy.*` codes. The step-up refusal keeps the
 * shared requireStepUp shape (`{ error, code: "STEP_UP_REQUIRED", scope }`),
 * which the client maps to STEP_UP_REQUIRED.
 */
const refuse = (status: number, code: string, message: string, extra: Record<string, unknown> = {}): Refusal => ({
  status,
  body: { error: { code, message, retryable: false, ...extra } },
});

class PolicyRefusal extends Error {
  constructor(readonly refusal: Refusal) {
    super(String((refusal.body.error as { code?: unknown } | undefined)?.code ?? "policy_refusal"));
  }
}

// ── Floors ────────────────────────────────────────────────────────────────

function notOffered(topic: WholeLearnerSensitiveTopic): Floor {
  return {
    topic,
    allowed: false,
    gradeBands: [],
    consentMode: "not_permitted",
    noticeLeadDays: 0,
    parentInspectionRequired: false,
    crisisProtocolRequired: false,
    dpiaRequired: false,
    ruleId: null,
    citations: [],
  };
}

function parseCitations(raw: unknown): Citation[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .filter((c) => typeof c.authority === "string" && typeof c.citation === "string")
    .map((c) => ({ authority: c.authority as string, citation: c.citation as string, url: typeof c.url === "string" ? c.url : null }));
}

/** A pack's stored floors; a topic the pack is silent on (or malformed) is NOT offered. */
function parsePackFloors(raw: unknown): Map<WholeLearnerSensitiveTopic, Floor> {
  const out = new Map<WholeLearnerSensitiveTopic, Floor>();
  if (!Array.isArray(raw)) return out;
  for (const f of raw) {
    if (!f || typeof f !== "object") continue;
    const o = f as Record<string, unknown>;
    if (!isWholeLearnerSensitiveTopic(o.topic) || !isWholeLearnerConsentMode(o.consentMode)) continue;
    if (!Array.isArray(o.gradeBands) || !o.gradeBands.every(isWholeLearnerGradeBand)) continue;
    out.set(o.topic, {
      topic: o.topic,
      allowed: o.allowed === true,
      gradeBands: [...(o.gradeBands as WholeLearnerPolicyGradeBand[])],
      consentMode: o.consentMode,
      noticeLeadDays: typeof o.noticeLeadDays === "number" && o.noticeLeadDays >= 0 ? Math.ceil(o.noticeLeadDays) : 0,
      parentInspectionRequired: o.parentInspectionRequired === true,
      // The crisis protocol is required for every check-in topic, whatever the pack says.
      crisisProtocolRequired: o.crisisProtocolRequired === true || o.topic === CHECKIN_TOPIC,
      dpiaRequired: o.dpiaRequired === true,
      ruleId: typeof o.ruleId === "string" ? o.ruleId : null,
      citations: parseCitations(o.citations),
    });
  }
  return out;
}

/** The strictest of two layers (national, then subdivision): tighten only. */
function strictest(a: Floor, b: Floor): Floor {
  const mode = consentModeAtLeastAsStrict(a.consentMode, b.consentMode) ? a.consentMode : b.consentMode;
  return {
    topic: a.topic,
    allowed: a.allowed && b.allowed,
    gradeBands: a.gradeBands.filter((g) => b.gradeBands.includes(g)),
    consentMode: mode,
    noticeLeadDays: Math.max(a.noticeLeadDays, b.noticeLeadDays),
    parentInspectionRequired: a.parentInspectionRequired || b.parentInspectionRequired,
    crisisProtocolRequired: a.crisisProtocolRequired || b.crisisProtocolRequired,
    dpiaRequired: a.dpiaRequired || b.dpiaRequired,
    ruleId: b.ruleId ?? a.ruleId,
    citations: [...a.citations, ...b.citations],
  };
}

interface Jurisdiction {
  country: string;
  subdivision: string | null;
}

interface ResolvedPack {
  /** The most specific pack on record (shown on the screen). */
  display: any | null;
  /** The most specific ACTIVE pack (bound to a proposal), or null. */
  active: any | null;
  /** Effective floors: every topic, strictest of the active layers; nothing offered without one. */
  floors: Floor[];
}

async function resolvePack(db: any, j: Jurisdiction | null): Promise<ResolvedPack> {
  const none = { display: null, active: null, floors: WHOLE_LEARNER_SENSITIVE_TOPICS.map(notOffered) };
  if (!j) return none;
  const rows = await db
    .select()
    .from(wholeLearnerPolicyPacks)
    .where(
      and(
        eq(wholeLearnerPolicyPacks.country, j.country),
        j.subdivision
          ? or(isNull(wholeLearnerPolicyPacks.subdivision), eq(wholeLearnerPolicyPacks.subdivision, j.subdivision))
          : isNull(wholeLearnerPolicyPacks.subdivision),
      ),
    )
    .orderBy(desc(wholeLearnerPolicyPacks.updatedAt));
  const national = rows.filter((r: any) => !r.subdivision);
  const regional = rows.filter((r: any) => !!r.subdivision);
  const activeNational = national.find((r: any) => r.state === "active") ?? null;
  const activeRegional = regional.find((r: any) => r.state === "active") ?? null;
  const display = activeRegional ?? activeNational ?? regional[0] ?? national[0] ?? null;
  const active = activeRegional ?? activeNational;
  if (!active) return { ...none, display };
  const layers = [activeNational, activeRegional].filter(Boolean).map((p: any) => parsePackFloors(p.floors));
  const floors = WHOLE_LEARNER_SENSITIVE_TOPICS.map((topic) => {
    let floor: Floor | null = null;
    for (const layer of layers) {
      const f = layer.get(topic) ?? notOffered(topic);
      floor = floor ? strictest(floor, f) : f;
    }
    return floor ?? notOffered(topic);
  });
  return { display, active, floors };
}

function floorWire(f: Floor) {
  return {
    topic: f.topic,
    allowed: f.allowed && f.consentMode !== "not_permitted" && f.gradeBands.length > 0,
    gradeBands: f.gradeBands,
    consentMode: f.consentMode,
    noticeLeadDays: f.noticeLeadDays,
    parentInspectionRequired: f.parentInspectionRequired,
    crisisProtocolRequired: f.crisisProtocolRequired,
    citations: f.citations,
  };
}

function packWire(p: any | null) {
  if (!p) return null;
  return {
    id: p.id,
    version: p.version,
    state: p.state,
    reviewedBy: p.reviewedBy ?? null,
    reviewedAt: p.reviewedAt ? new Date(p.reviewedAt).toISOString() : null,
  };
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export function versionWire(row: any) {
  return {
    id: row.id,
    version: row.version,
    state: row.state,
    topics: Array.isArray(row.topics) ? row.topics : [],
    crisisProtocol: row.crisisProtocol ?? null,
    boardPolicyRef: row.boardPolicyRef ?? null,
    proposedBy: { id: row.proposedBy, name: row.proposedByName ?? "" },
    proposedAt: iso(row.proposedAt),
    decidedBy: row.decidedBy ? { id: row.decidedBy, name: row.decidedByName ?? "" } : null,
    decidedAt: iso(row.decidedAt),
    effectiveFrom: iso(row.effectiveFrom),
  };
}

async function tenantJurisdiction(db: any, tenantId: string): Promise<{ jurisdiction: Jurisdiction | null; tenant: any }> {
  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  const country = typeof tenant?.jurisdictionCountry === "string" ? tenant.jurisdictionCountry.toUpperCase() : null;
  if (!country || !/^[A-Z]{2}$/.test(country)) return { jurisdiction: null, tenant };
  const sub = typeof tenant?.jurisdictionSubdivision === "string" && tenant.jurisdictionSubdivision ? tenant.jurisdictionSubdivision.toUpperCase() : null;
  return { jurisdiction: { country, subdivision: sub }, tenant };
}

// ── Proposal validation ──────────────────────────────────────────────────

interface ProposalInput {
  topics: WholeLearnerTopicChoice[];
  crisisProtocol: CrisisProtocol | null;
  boardPolicyRef: string;
  titleIvFunded: boolean;
  dpiaOnFile: boolean;
  reason: string | null;
}

/** Shape-check the proposal body; floors are checked separately (they can change). */
export function parseProposal(body: unknown): { ok: true; value: ProposalInput } | { ok: false; refusal: Refusal } {
  const b = (body && typeof body === "object" && !Array.isArray(body) ? body : null) as Record<string, unknown> | null;
  if (!b || !Array.isArray(b.topics)) {
    return { ok: false, refusal: refuse(400, "policy.invalid_proposal", "topics[] is required") };
  }
  const byTopic = new Map<WholeLearnerSensitiveTopic, WholeLearnerTopicChoice>();
  for (const raw of b.topics) {
    const t = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (!isWholeLearnerSensitiveTopic(t.topic) || byTopic.has(t.topic)) {
      return { ok: false, refusal: refuse(400, "policy.invalid_proposal", "Each topic must be a known topic, listed once", { topic: t.topic ?? null }) };
    }
    if (typeof t.enabled !== "boolean" || !isWholeLearnerConsentMode(t.consentMode)) {
      return { ok: false, refusal: refuse(400, "policy.invalid_proposal", "enabled (boolean) and consentMode are required", { topic: t.topic }) };
    }
    if (!Array.isArray(t.gradeBands) || !t.gradeBands.every(isWholeLearnerGradeBand)) {
      return { ok: false, refusal: refuse(400, "policy.invalid_proposal", "gradeBands must be known grade bands", { topic: t.topic }) };
    }
    const lead = t.noticeLeadDays;
    if (typeof lead !== "number" || !Number.isInteger(lead) || lead < 0 || lead > 365) {
      return { ok: false, refusal: refuse(400, "policy.invalid_proposal", "noticeLeadDays must be an integer 0–365", { topic: t.topic }) };
    }
    const bands = WHOLE_LEARNER_POLICY_GRADE_BANDS.filter((g) => (t.gradeBands as string[]).includes(g));
    byTopic.set(t.topic, { topic: t.topic, enabled: t.enabled, consentMode: t.consentMode, gradeBands: bands, noticeLeadDays: lead });
  }
  // Every topic is recorded; one the proposal does not mention is off.
  const topics = WHOLE_LEARNER_SENSITIVE_TOPICS.map(
    (topic) => byTopic.get(topic) ?? { topic, enabled: false, consentMode: "parent_opt_in_written" as const, gradeBands: [], noticeLeadDays: 0 },
  );
  if (b.attestation !== true) {
    return { ok: false, refusal: refuse(422, "policy.attestation_required", "The proposer must attest they are authorized to adopt this on behalf of the district") };
  }
  const boardPolicyRef = typeof b.boardPolicyRef === "string" ? b.boardPolicyRef.trim() : "";
  if (!boardPolicyRef || boardPolicyRef.length > 500) {
    return { ok: false, refusal: refuse(422, "policy.board_policy_required", "boardPolicyRef (1–500 characters) is required") };
  }
  if (typeof b.titleIvFunded !== "boolean" || typeof b.dpiaOnFile !== "boolean") {
    return { ok: false, refusal: refuse(400, "policy.invalid_proposal", "titleIvFunded and dpiaOnFile must be booleans") };
  }
  let crisisProtocol: CrisisProtocol | null = null;
  if (b.crisisProtocol != null) {
    const c = (typeof b.crisisProtocol === "object" ? b.crisisProtocol : {}) as Record<string, unknown>;
    const field = (k: string) => (typeof c[k] === "string" ? (c[k] as string).trim().slice(0, 500) : "");
    crisisProtocol = { responderRole: field("responderRole"), hours: field("hours"), afterHoursFallback: field("afterHoursFallback") };
  }
  const reason = typeof b.reason === "string" && b.reason.trim() ? b.reason.trim().slice(0, 2000) : null;
  return {
    ok: true,
    value: { topics, crisisProtocol, boardPolicyRef, titleIvFunded: b.titleIvFunded, dpiaOnFile: b.dpiaOnFile, reason },
  };
}

/** A district version may only tighten the effective floor; null when it does. */
export function checkAgainstFloors(input: Pick<ProposalInput, "topics" | "crisisProtocol" | "titleIvFunded" | "dpiaOnFile">, floors: Floor[]): Refusal | null {
  const floorOf = (topic: WholeLearnerSensitiveTopic) => floors.find((f) => f.topic === topic) ?? notOffered(topic);
  const looser = (f: Floor, rule: string, citations: Citation[] = f.citations) =>
    refuse(422, "policy.looser_than_floor", `The ${f.topic} choice is looser than the legal floor (${rule})`, {
      topic: f.topic,
      ruleId: f.ruleId ?? `${f.topic}.${rule}`,
      citation: citations[0] ?? null,
      citations,
    });
  for (const c of input.topics) {
    if (!c.enabled) continue;
    const f = floorOf(c.topic);
    if (!f.allowed || f.consentMode === "not_permitted" || f.gradeBands.length === 0) return looser(f, "not_permitted");
    if (!consentModeAtLeastAsStrict(c.consentMode, f.consentMode)) return looser(f, "consent_mode");
    if (c.gradeBands.length === 0) {
      return refuse(400, "policy.invalid_proposal", "An enabled topic needs at least one grade band", { topic: c.topic });
    }
    if (!c.gradeBands.every((g) => f.gradeBands.includes(g))) return looser(f, "grade_bands");
    if (c.noticeLeadDays < f.noticeLeadDays) return looser(f, "notice_lead_days");
    if (input.titleIvFunded && c.topic === CHECKIN_TOPIC && !consentModeAtLeastAsStrict(c.consentMode, "parent_opt_in_written")) {
      return looser({ ...f, ruleId: "essa_title_iv.written_consent" }, "title_iv_written_consent", [TITLE_IV_CITATION]);
    }
  }
  const enabled = input.topics.filter((c) => c.enabled);
  const needsCrisis = enabled.some((c) => c.topic === CHECKIN_TOPIC || floorOf(c.topic).crisisProtocolRequired);
  const cp = input.crisisProtocol;
  if (needsCrisis && !(cp && cp.responderRole && cp.hours && cp.afterHoursFallback)) {
    return refuse(422, "policy.crisis_protocol_required", "A crisis protocol (responder role, hours, after-hours fallback) is required before a check-in topic is offered");
  }
  if (enabled.some((c) => floorOf(c.topic).dpiaRequired) && !input.dpiaOnFile) {
    return refuse(422, "policy.dpia_required", "This jurisdiction requires a DPIA on file before this topic is offered");
  }
  return null;
}

// ── Actor / audit ────────────────────────────────────────────────────────

function writeActorRefusal(req: any): Refusal | null {
  const u = req.user ?? {};
  if (u.impersonatedBy || u.imp === true || u.impersonator) {
    return refuse(403, "policy.impersonation_refused", "An impersonated session cannot change the whole-learner policy");
  }
  if (u.role !== "DISTRICT_ADMIN") {
    return refuse(403, "policy.district_admin_required", "District admin access required");
  }
  return null;
}

async function actorName(db: any, userId: string, fallback?: unknown): Promise<string> {
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  const name = typeof row?.name === "string" && row.name.trim() ? row.name.trim() : typeof fallback === "string" ? fallback : "";
  return name.slice(0, 255);
}

function clientIp(req: any): string | null {
  return req.headers?.["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

async function auditPolicy(
  tx: any,
  req: any,
  action: "proposed" | "approved" | "rejected" | "revoked",
  policyId: string,
  details: Record<string, unknown>,
): Promise<void> {
  const tenantId = req.tenantId as string;
  await appendAudit(tx, "admin_audit_log", adminAuditLog, {
    action: `district.whole_learner_policy.${action}`,
    actorId: req.user.sub,
    actorEmail: req.user.email || "",
    actorRole: req.user.role,
    onBehalfOfId: null,
    resourceType: "district_whole_learner_policy",
    resourceId: policyId,
    details: { stepUpScope: WHOLE_LEARNER_POLICY_STEP_UP_SCOPE, ...details },
    ipAddress: clientIp(req),
    userAgent: (req.headers?.["user-agent"] as string) || null,
    tenantId,
  });
  await appendAudit(tx, "district_activity_log", districtActivityLog, {
    tenantId,
    action: `whole_learner_policy.${action}`,
    actorId: req.user.sub,
    actorName: req.user.name || req.user.email || null,
    onBehalfOfId: null,
    resourceType: "whole_learner_policy",
    resourceId: policyId,
    details: { version: details.version ?? null },
  });
}

/**
 * Write the setting atomically into feature_overrides, leaving every other
 * key exactly as stored at commit time (no read-modify-write window).
 */
async function writeSetting(tx: any, tenantId: string, value: unknown): Promise<void> {
  const json = JSON.stringify(value);
  const updated = await tx
    .update(districtSettings)
    .set({
      featureOverrides: sql`COALESCE(${districtSettings.featureOverrides}, '{}'::jsonb) || jsonb_build_object(${WHOLE_LEARNER_SETTING_KEY}::text, ${json}::jsonb)`,
      updatedAt: new Date(),
    })
    .where(eq(districtSettings.tenantId, tenantId))
    .returning({ id: districtSettings.id });
  if (updated.length === 0) {
    await tx
      .insert(districtSettings)
      .values({ tenantId, featureOverrides: { [WHOLE_LEARNER_SETTING_KEY]: value } })
      .onConflictDoUpdate({
        target: districtSettings.tenantId,
        set: {
          featureOverrides: sql`COALESCE(${districtSettings.featureOverrides}, '{}'::jsonb) || jsonb_build_object(${WHOLE_LEARNER_SETTING_KEY}::text, ${json}::jsonb)`,
          updatedAt: new Date(),
        },
      });
  }
}

function send(reply: any, r: Refusal) {
  return reply.status(r.status).send(r.body);
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

// ── Routes ───────────────────────────────────────────────────────────────

export async function registerDistrictWholeLearnerPolicyRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  const stepUp = requireStepUp(WHOLE_LEARNER_POLICY_STEP_UP_SCOPE, { alwaysEnforce: true });

  /** Runs the always-enforced step-up check inline; true when the reply was sent (refused). */
  async function stepUpRefused(req: any, reply: any): Promise<boolean> {
    await stepUp(req, reply);
    return reply.sent === true;
  }

  async function loadVersions(tenantId: string) {
    return db
      .select()
      .from(districtWholeLearnerPolicies)
      .where(eq(districtWholeLearnerPolicies.tenantId, tenantId))
      .orderBy(desc(districtWholeLearnerPolicies.version));
  }

  app.get(WHOLE_LEARNER_POLICY_PATH, { preHandler: requireDistrictAdmin }, async (req: any) => {
    const tenantId = req.tenantId as string;
    const { jurisdiction } = await tenantJurisdiction(db, tenantId);
    const pack = await resolvePack(db, jurisdiction);
    const versions = await db
      .select()
      .from(districtWholeLearnerPolicies)
      .where(
        and(
          eq(districtWholeLearnerPolicies.tenantId, tenantId),
          inArray(districtWholeLearnerPolicies.state, ["active", "proposed"]),
        ),
      );
    const active = versions.find((v: any) => v.state === "active") ?? null;
    const pending = versions.find((v: any) => v.state === "proposed") ?? null;
    const label = pack.display?.label ?? (jurisdiction ? [jurisdiction.country, jurisdiction.subdivision].filter(Boolean).join(" · ") : "");
    return {
      jurisdiction: jurisdiction ? { country: jurisdiction.country, subdivision: jurisdiction.subdivision, label } : null,
      pack: packWire(pack.display),
      floors: pack.floors.map(floorWire),
      active: active ? versionWire(active) : null,
      pending: pending ? versionWire(pending) : null,
      viewerId: req.user.sub,
    };
  });

  app.get(`${WHOLE_LEARNER_POLICY_PATH}/history`, { preHandler: requireDistrictAdmin }, async (req: any) => {
    const rows = await loadVersions(req.tenantId);
    return { versions: rows.map(versionWire) };
  });

  app.post(`${WHOLE_LEARNER_POLICY_PATH}/proposals`, { preHandler: requireDistrictAdmin }, async (req: any, reply: any) => {
    const actor = writeActorRefusal(req);
    if (actor) return send(reply, actor);
    const parsed = parseProposal(req.body);
    if (!parsed.ok) return send(reply, parsed.refusal);
    if (await stepUpRefused(req, reply)) return;

    const tenantId = req.tenantId as string;
    const input = parsed.value;
    try {
      const row = await db.transaction(async (tx: any) => {
        // Serialize proposals per district (version numbering, one pending).
        await tx.execute(sql`SELECT id FROM tenants WHERE id = ${tenantId}::uuid FOR UPDATE`);
        const { jurisdiction, tenant } = await tenantJurisdiction(tx, tenantId);
        // SEC-4: a self-registered district awaiting verification adopts nothing.
        if (tenant?.verificationStatus !== "verified") {
          const v = tenantVerificationRefusal(tenant?.verificationStatus ?? null);
          throw new PolicyRefusal(refuse(403, v.code, v.error, { verificationStatus: v.verificationStatus }));
        }
        if (!jurisdiction) {
          throw new PolicyRefusal(refuse(409, "policy.jurisdiction_unknown", "The district's jurisdiction is not on record; nothing sensitive can be offered"));
        }
        const pack = await resolvePack(tx, jurisdiction);
        if (!pack.active) {
          throw new PolicyRefusal(refuse(409, "policy.pack_not_active", "No reviewed policy pack is active for the district's jurisdiction"));
        }
        const floorRefusal = checkAgainstFloors(input, pack.floors);
        if (floorRefusal) throw new PolicyRefusal(floorRefusal);
        const [pending] = await tx
          .select({ id: districtWholeLearnerPolicies.id })
          .from(districtWholeLearnerPolicies)
          .where(and(eq(districtWholeLearnerPolicies.tenantId, tenantId), eq(districtWholeLearnerPolicies.state, "proposed")))
          .limit(1);
        if (pending) {
          throw new PolicyRefusal(refuse(409, "policy.version_conflict", "A proposal is already awaiting a second approver", { pendingId: pending.id }));
        }
        const [{ next }] = await tx.execute(
          sql`SELECT COALESCE(MAX(version), 0) + 1 AS next FROM district_whole_learner_policies WHERE tenant_id = ${tenantId}::uuid`,
        );
        const version = Number(next);
        const name = await actorName(tx, req.user.sub, req.user.name);
        const [inserted] = await tx
          .insert(districtWholeLearnerPolicies)
          .values({
            tenantId,
            version,
            state: "proposed",
            packId: pack.active.id,
            topics: input.topics,
            crisisProtocol: input.crisisProtocol,
            boardPolicyRef: input.boardPolicyRef,
            titleIvFunded: input.titleIvFunded,
            dpiaOnFile: input.dpiaOnFile,
            attested: true,
            reason: input.reason,
            proposedBy: req.user.sub,
            proposedByName: name,
          })
          .returning();
        await auditPolicy(tx, req, "proposed", inserted.id, {
          version,
          packId: pack.active.id,
          packVersion: pack.active.version,
          value: {
            topics: input.topics,
            crisisProtocol: input.crisisProtocol,
            boardPolicyRef: input.boardPolicyRef,
            titleIvFunded: input.titleIvFunded,
            dpiaOnFile: input.dpiaOnFile,
          },
          reason: input.reason,
        });
        return inserted;
      });
      return reply.status(201).send(versionWire(row));
    } catch (err) {
      if (err instanceof PolicyRefusal) return send(reply, err.refusal);
      if (isUniqueViolation(err)) return send(reply, refuse(409, "policy.version_conflict", "Another proposal was recorded at the same time"));
      throw err;
    }
  });

  async function decide(req: any, reply: any, decision: "approve" | "reject") {
    const actor = writeActorRefusal(req);
    if (actor) return send(reply, actor);
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const approverName = typeof body.approverName === "string" ? body.approverName.trim().slice(0, 255) : "";
    if (decision === "approve" && approverName.length < 2) {
      return send(reply, refuse(400, "policy.approver_name_required", "approverName (the approver's typed name) is required"));
    }
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 2000) : null;
    const { id } = (req.params ?? {}) as { id?: string };
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
      return send(reply, refuse(404, "policy.proposal_not_found", "Proposal not found"));
    }
    if (await stepUpRefused(req, reply)) return;

    const tenantId = req.tenantId as string;
    const approverId = req.user.sub as string;
    try {
      const row = await db.transaction(async (tx: any) => {
        await tx.execute(sql`SELECT id FROM tenants WHERE id = ${tenantId}::uuid FOR UPDATE`);
        const [proposal] = await tx
          .select()
          .from(districtWholeLearnerPolicies)
          .where(and(eq(districtWholeLearnerPolicies.id, id), eq(districtWholeLearnerPolicies.tenantId, tenantId)))
          .limit(1);
        if (!proposal) throw new PolicyRefusal(refuse(404, "policy.proposal_not_found", "Proposal not found"));
        if (proposal.state !== "proposed") {
          throw new PolicyRefusal(refuse(409, "policy.version_conflict", `This version is ${proposal.state}, not awaiting approval`, { state: proposal.state }));
        }
        if (proposal.proposedBy === approverId) {
          throw new PolicyRefusal(refuse(403, "policy.same_approver", "A different district admin must decide this proposal"));
        }
        const name = await actorName(tx, approverId, approverName || req.user.name);
        const now = new Date();
        if (decision === "reject") {
          const [rejected] = await tx
            .update(districtWholeLearnerPolicies)
            .set({ state: "rejected", decidedBy: approverId, decidedByName: name, decidedAt: now, decisionReason: reason })
            .where(eq(districtWholeLearnerPolicies.id, proposal.id))
            .returning();
          await auditPolicy(tx, req, "rejected", proposal.id, {
            version: proposal.version,
            proposedBy: proposal.proposedBy,
            value: { topics: proposal.topics },
            approverName: approverName || null,
            reason,
          });
          return rejected;
        }

        // Approve: the floors are checked again — a pack can tighten (or be
        // rolled back) between proposal and approval.
        const { jurisdiction } = await tenantJurisdiction(tx, tenantId);
        if (!jurisdiction) throw new PolicyRefusal(refuse(409, "policy.jurisdiction_unknown", "The district's jurisdiction is not on record"));
        const pack = await resolvePack(tx, jurisdiction);
        if (!pack.active) throw new PolicyRefusal(refuse(409, "policy.pack_not_active", "No reviewed policy pack is active for the district's jurisdiction"));
        const topics = proposal.topics as WholeLearnerTopicChoice[];
        const floorRefusal = checkAgainstFloors(
          { topics, crisisProtocol: proposal.crisisProtocol, titleIvFunded: proposal.titleIvFunded, dpiaOnFile: proposal.dpiaOnFile },
          pack.floors,
        );
        if (floorRefusal) throw new PolicyRefusal(floorRefusal);

        const [previous] = await tx
          .select()
          .from(districtWholeLearnerPolicies)
          .where(and(eq(districtWholeLearnerPolicies.tenantId, tenantId), eq(districtWholeLearnerPolicies.state, "active")))
          .limit(1);
        const bindings = computeTopicBindings(
          previous ? { topics: previous.topics as WholeLearnerTopicChoice[], topicBindings: (previous.topicBindings ?? {}) as Record<string, string> } : null,
          { id: proposal.id, topics },
        );
        if (previous) {
          await tx
            .update(districtWholeLearnerPolicies)
            .set({ state: "superseded", endedAt: now, endedBy: approverId })
            .where(eq(districtWholeLearnerPolicies.id, previous.id));
        }
        const [activated] = await tx
          .update(districtWholeLearnerPolicies)
          .set({
            state: "active",
            decidedBy: approverId,
            decidedByName: name,
            decidedAt: now,
            decisionReason: reason,
            effectiveFrom: now,
            topicBindings: bindings,
          })
          .where(eq(districtWholeLearnerPolicies.id, proposal.id))
          .returning();
        const cp = proposal.crisisProtocol as CrisisProtocol | null;
        const setting = buildWholeLearnerSetting({
          policyId: proposal.id,
          version: proposal.version,
          topics,
          bindings,
          crisisProtocolOnFile: !!(cp && cp.responderRole && cp.hours && cp.afterHoursFallback),
          decidedAt: now,
        });
        await writeSetting(tx, tenantId, setting);
        await auditPolicy(tx, req, "approved", proposal.id, {
          version: proposal.version,
          proposedBy: proposal.proposedBy,
          supersedes: previous?.id ?? null,
          packId: pack.active.id,
          packVersion: pack.active.version,
          value: setting,
          approverName,
          reason,
        });
        return activated;
      });
      return reply.send(versionWire(row));
    } catch (err) {
      if (err instanceof PolicyRefusal) return send(reply, err.refusal);
      if (isUniqueViolation(err)) return send(reply, refuse(409, "policy.version_conflict", "The policy changed while this decision was recorded"));
      throw err;
    }
  }

  app.post(`${WHOLE_LEARNER_POLICY_PATH}/proposals/:id/approve`, { preHandler: requireDistrictAdmin }, async (req: any, reply: any) => {
    return decide(req, reply, "approve");
  },
  );
  app.post(`${WHOLE_LEARNER_POLICY_PATH}/proposals/:id/reject`, { preHandler: requireDistrictAdmin }, async (req: any, reply: any) => {
    return decide(req, reply, "reject");
  },
  );

  app.post(`${WHOLE_LEARNER_POLICY_PATH}/revoke`, { preHandler: requireDistrictAdmin }, async (req: any, reply: any) => {
    const actor = writeActorRefusal(req);
    if (actor) return send(reply, actor);
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 2000) : null;
    if (await stepUpRefused(req, reply)) return;
    const tenantId = req.tenantId as string;
    try {
      const row = await db.transaction(async (tx: any) => {
        await tx.execute(sql`SELECT id FROM tenants WHERE id = ${tenantId}::uuid FOR UPDATE`);
        const [active] = await tx
          .select()
          .from(districtWholeLearnerPolicies)
          .where(and(eq(districtWholeLearnerPolicies.tenantId, tenantId), eq(districtWholeLearnerPolicies.state, "active")))
          .limit(1);
        if (!active) throw new PolicyRefusal(refuse(409, "policy.no_active_version", "No active policy version to revoke"));
        const now = new Date();
        const [revoked] = await tx
          .update(districtWholeLearnerPolicies)
          .set({ state: "revoked", endedAt: now, endedBy: req.user.sub })
          .where(eq(districtWholeLearnerPolicies.id, active.id))
          .returning();
        const setting = revokedWholeLearnerSetting({ policyId: active.id, version: active.version, decidedAt: now });
        await writeSetting(tx, tenantId, setting);
        await auditPolicy(tx, req, "revoked", active.id, { version: active.version, value: setting, reason });
        return revoked;
      });
      return reply.send(versionWire(row));
    } catch (err) {
      if (err instanceof PolicyRefusal) return send(reply, err.refusal);
      throw err;
    }
  });
}
