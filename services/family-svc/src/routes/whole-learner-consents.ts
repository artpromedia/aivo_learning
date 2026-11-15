/**
 * Whole-learner (health & SEL) district policy — the parent's side
 * (docs/redesign/whole-learner-district-policy.md §4–§6; backend plan WP2).
 *
 *   GET /api/family/learners/:learnerId/whole-learner/consents
 *       → 200 { topics: WholeLearnerTopicConsent[] } for the six sensitive
 *         topics in client order. A topic is `offered` only when the district
 *         has a known jurisdiction, every required legal pack is active, an
 *         active district policy version enables the topic for the learner's
 *         grade band, the floor allows it, and no IEP/504 exclusion stands.
 *         `state` is the parent's (or, after rights transfer, the student's)
 *         decision as @aivo/db's `evaluateConsent` reads the ledger.
 *   PUT /api/family/learners/:learnerId/whole-learner/consents
 *       body { topic, granted, policyVersion } → 200 the updated topic.
 *       Writes the canonical `consents` ledger THROUGH data-governance-svc's
 *       internal upsert (one ledger writer, canonical grant/revoke semantics,
 *       `policyVersion` = the active district version id) — never directly.
 *   GET /api/family/learners/:learnerId/whole-learner/materials?topic=
 *       → 200 the approved instruments and materials the learner could be
 *         shown for the topic, projected WITHOUT answer keys (PPRA inspection).
 *
 * Authority: the learner read-policy engine with WHOLE_LEARNER_CONSENT_READ /
 * _WRITE (guardian `owner` or learner `self` only — teachers, caregivers and
 * therapists are denied). Every denial is a 403 `{ error, code }`, never a
 * 404 that the client would read as "not live". Typed `consent.*` /
 * `policy.*` refusals use the client's nested envelope
 * `{ error: { code, message, …fields } }`.
 *
 * The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL stays OFF; nothing
 * here reads or sets it — the resolver in learning-svc owns serving.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import {
  WHOLE_LEARNER_CONSENT_READ,
  WHOLE_LEARNER_CONSENT_WRITE,
  WHOLE_LEARNER_LEARNER_ACTOR_ROLE,
  WHOLE_LEARNER_LITERACY_SCHEMA,
  WHOLE_LEARNER_SENSITIVE_TOPICS,
  WHOLE_LEARNER_TOPIC_SCHEMAS,
  ageInYears,
  authorizeLearnerRead,
  consentRowsForTopic,
  domainItems,
  evaluateConsentDecision,
  gradeBandForGradeLevel,
  isWholeLearnerGradeBand,
  isWholeLearnerSensitiveTopic,
  learners,
  loadActiveDistrictPolicy,
  loadActivePacks,
  loadDistrictJurisdiction,
  loadLearnerExclusions,
  loadLearnerPolicyFacts,
  loadWholeLearnerConsentRows,
  resolveWholeLearnerFloors,
  wholeLearnerConsentType,
  withTenantContext,
  type DistrictWholeLearnerPolicyRow,
  type LearnerReadDecision,
  type LearnerReadPolicy,
  type ResolvedWholeLearnerFloors,
  type WholeLearnerConsentDecision,
  type WholeLearnerConsentMode,
  type WholeLearnerConsentRow,
  type WholeLearnerConsentState,
  type WholeLearnerGradeBand,
  type WholeLearnerJurisdiction,
  type WholeLearnerLearnerFacts,
  type WholeLearnerPackResolution,
  type WholeLearnerSensitiveTopic,
  type WholeLearnerTopicChoice,
} from "@aivo/db";
import { callInternalService } from "@aivo/security";
import { authenticateRequest, isUuid, type AuthUser } from "../auth.js";
import { sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { getWholeLearnerConsentsSchema, getWholeLearnerMaterialsSchema, putWholeLearnerConsentSchema } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

type FamilyDb = ReturnType<typeof import("@aivo/db").createDb>;

/** The client wire shape (apps/web/src/lib/api/whole-learner-policy.ts WholeLearnerTopicConsent). */
export interface WholeLearnerTopicConsentWire {
  topic: WholeLearnerSensitiveTopic;
  offered: boolean;
  consentMode: WholeLearnerConsentMode | null;
  state: WholeLearnerConsentState | null;
  policyVersion: string | null;
  /** ABSOLUTE web URL when offered (mobile opens it with Linking.openURL), else null. */
  materialsHref: string | null;
}

type Viewer = "guardian" | "learner";

/** Why a topic is not offered — logged/diagnosed, never on the consent wire. */
type NotOfferedReason =
  | "learner_not_in_tenant"
  | "jurisdiction_unknown"
  | "pack_not_active"
  | "no_active_version"
  | "topic_not_enabled"
  | "floor_not_allowed"
  | "mode_not_permitted"
  | "grade_band_unknown"
  | "grade_band_excluded"
  | "iep_excluded";

interface TopicResolution {
  wire: WholeLearnerTopicConsentWire;
  decision: WholeLearnerConsentDecision;
  choice: WholeLearnerTopicChoice | null;
  rightsTransferAge: number | null;
  notOffered: NotOfferedReason | null;
}

interface LearnerPolicyContext {
  tenantId: string;
  learnerId: string;
  facts: WholeLearnerLearnerFacts | null;
  band: WholeLearnerGradeBand | null;
  ageYears: number | null;
  jurisdiction: WholeLearnerJurisdiction | null;
  packs: WholeLearnerPackResolution | null;
  active: DistrictWholeLearnerPolicyRow | null;
  floors: ResolvedWholeLearnerFloors | null;
  exclusions: ReadonlySet<string>;
  rows: WholeLearnerConsentRow[];
}

// ── Configuration ───────────────────────────────────────────────────────────

const IS_PROD = () => process.env.NODE_ENV === "production";

/**
 * The web app origin every absolute family link uses (`APP_URL`, the same
 * source as the invite/accept links in collaboration.ts and the help link in
 * guardian-and-pin-help.ts). Null in production when unset: a relative
 * `materialsHref` would not open from the native app, so none is sent.
 */
function webAppOrigin(): string | null {
  const configured = (process.env.APP_URL ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  return IS_PROD() ? null : "http://localhost:5000";
}

/** data-governance-svc base URL (the same env name the web registry and reports-svc use). */
function dataGovernanceOrigin(): string | null {
  const configured = (process.env.DATA_GOVERNANCE_SVC_URL ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  return IS_PROD() ? null : "http://localhost:3070";
}

export const WHOLE_LEARNER_CONSENT_SOURCE = { guardian: "parent_app", learner: "learner_self" } as const;
export const WHOLE_LEARNER_CONSENT_ACTOR_ROLE = { guardian: "parent", learner: WHOLE_LEARNER_LEARNER_ACTOR_ROLE } as const;

export function wholeLearnerMaterialsHref(learnerId: string, topic: WholeLearnerSensitiveTopic): string | null {
  const origin = webAppOrigin();
  if (!origin) return null;
  return `${origin}/parent/learners/${encodeURIComponent(learnerId)}/whole-learner/materials?topic=${encodeURIComponent(topic)}`;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

// ── Typed refusals (nested envelope the client's transport understands) ────

type TypedErrorCode =
  | "consent.invalid_body"
  | "consent.invalid_topic"
  | "consent.not_required"
  | "consent.rights_transferred"
  | "consent.guardian_required"
  | "consent.store_unavailable"
  | "policy.version_conflict";

function sendTyped(reply: FastifyReply, status: number, code: TypedErrorCode, message: string, extra: Record<string, unknown> = {}) {
  return reply.code(status).send({ error: { code, message, ...extra } });
}

// ── Access ─────────────────────────────────────────────────────────────────

interface AccessGrant {
  claims: AuthUser;
  decision: Extract<LearnerReadDecision, { allow: true }>;
  viewer: Viewer;
}

/**
 * Authenticate + decide the learner read on the whole-learner consent policy.
 * Sends the uniform 403 and returns null on deny — the same body every family
 * learner read sends, so a caller who may not read the learner learns nothing
 * (and the client never sees a 404 it would read as "not live").
 */
async function requireWholeLearnerAccess(
  db: FamilyDb,
  request: FastifyRequest,
  reply: FastifyReply,
  policy: LearnerReadPolicy,
): Promise<AccessGrant | null> {
  const claims = await authenticateRequest(request, reply);
  if (!claims) return null;
  const learnerId = ((request.params ?? {}) as Record<string, string>).learnerId;
  if (typeof learnerId !== "string" || !learnerId) {
    reply.code(400).send({ error: "Missing :learnerId" });
    return null;
  }
  const decision = await authorizeLearnerRead(db, claims, learnerId, policy);
  if (!decision.allow) {
    sendLearnerReadDenied(reply, decision);
    return null;
  }
  return { claims, decision, viewer: decision.via === "self" ? "learner" : "guardian" };
}

/** The learner's tenant: the token's when it is a tenant id, else the learner row's (web-BFF tenant claims are not UUIDs). */
async function resolveLearnerTenantId(db: FamilyDb, claims: AuthUser, learnerId: string): Promise<string | null> {
  if (isUuid(claims.tenantId)) return claims.tenantId;
  if (!isUuid(learnerId)) return null;
  const [row] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)).limit(1);
  return row?.tenantId ?? null;
}

// ── Policy facts ───────────────────────────────────────────────────────────

/**
 * Every fact the consent view needs for one learner, read once per request
 * inside the tenant context (district_whole_learner_policies and the
 * exclusions table are RLS-scoped). Nothing is cached across requests.
 */
export async function loadLearnerPolicyContext(db: FamilyDb, args: { tenantId: string; learnerId: string; now?: Date }): Promise<LearnerPolicyContext> {
  const now = args.now ?? new Date();
  const empty: LearnerPolicyContext = {
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    facts: null,
    band: null,
    ageYears: null,
    jurisdiction: null,
    packs: null,
    active: null,
    floors: null,
    exclusions: new Set(),
    rows: [],
  };
  if (!isUuid(args.tenantId) || !isUuid(args.learnerId)) return empty;
  return withTenantContext(db, args.tenantId, async (tx) => {
    const facts = await loadLearnerPolicyFacts(tx, { tenantId: args.tenantId, learnerId: args.learnerId });
    if (!facts) return empty;
    const jurisdiction = await loadDistrictJurisdiction(tx, args.tenantId);
    const packs = jurisdiction ? await loadActivePacks(tx, jurisdiction.country, jurisdiction.subdivision) : null;
    const floors = packs && packs.status === "active" ? resolveWholeLearnerFloors(packs.layers) : null;
    const active = await loadActiveDistrictPolicy(tx, args.tenantId);
    const exclusions = await loadLearnerExclusions(tx, { tenantId: args.tenantId, learnerId: args.learnerId });
    const rows = await loadWholeLearnerConsentRows(tx, {
      tenantId: args.tenantId,
      subjectIds: [facts.learnerId, facts.userId],
      topics: [...WHOLE_LEARNER_SENSITIVE_TOPICS],
    });
    return {
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      facts,
      band: gradeBandForGradeLevel(facts.gradeLevel),
      ageYears: ageInYears(facts.dateOfBirth, now),
      jurisdiction,
      packs,
      active,
      floors,
      exclusions: new Set(exclusions.map((e) => e.topic)),
      rows,
    };
  });
}

function activeChoice(active: DistrictWholeLearnerPolicyRow | null, topic: WholeLearnerSensitiveTopic): WholeLearnerTopicChoice | null {
  const topics = Array.isArray(active?.topics) ? active!.topics : [];
  return topics.find((t) => t && t.topic === topic) ?? null;
}

/** One topic's consent view for `viewer` — the ONE decision the screen and the serving check share. */
export function resolveTopicConsent(ctx: LearnerPolicyContext, topic: WholeLearnerSensitiveTopic, viewer: Viewer, now: Date = new Date()): TopicResolution {
  const choice = activeChoice(ctx.active, topic);
  const floor = ctx.floors?.full.get(topic) ?? null;
  const rightsTransferAge = floor?.rightsTransferAge ?? null;

  let notOffered: NotOfferedReason | null = null;
  if (!ctx.facts) notOffered = "learner_not_in_tenant";
  else if (!ctx.jurisdiction) notOffered = "jurisdiction_unknown";
  else if (!ctx.packs || ctx.packs.status !== "active" || !ctx.floors) notOffered = "pack_not_active";
  else if (!ctx.active) notOffered = "no_active_version";
  else if (!choice || !choice.enabled) notOffered = "topic_not_enabled";
  else if (!floor || !floor.allowed) notOffered = "floor_not_allowed";
  else if (choice.consentMode === "not_permitted") notOffered = "mode_not_permitted";
  else if (!ctx.band) notOffered = "grade_band_unknown";
  else if (!Array.isArray(choice.gradeBands) || !choice.gradeBands.some((b) => isWholeLearnerGradeBand(b) && b === ctx.band)) notOffered = "grade_band_excluded";
  else if (ctx.exclusions.has(topic)) notOffered = "iep_excluded";

  const offered = notOffered === null;
  const mode: WholeLearnerConsentMode | null = offered ? (choice as WholeLearnerTopicChoice).consentMode : null;
  const decision = evaluateConsentDecision({
    offered,
    mode,
    rows: consentRowsForTopic(ctx.rows, topic),
    activeVersionId: ctx.active?.id ?? null,
    activatedAt: ctx.active?.effectiveFrom ?? null,
    noticeDispatchedAt: ctx.active?.noticeDispatchedAt ?? null,
    noticeLeadDays: typeof choice?.noticeLeadDays === "number" ? choice.noticeLeadDays : 0,
    learnerAgeYears: ctx.ageYears,
    rightsTransferAge,
    now,
    viewer,
  });
  const state: WholeLearnerConsentState | null = offered && decision.state !== "not_offered" ? decision.state : null;
  return {
    wire: {
      topic,
      offered,
      consentMode: mode,
      state,
      policyVersion: offered && ctx.active ? ctx.active.id : null,
      materialsHref: offered ? wholeLearnerMaterialsHref(ctx.learnerId, topic) : null,
    },
    decision,
    choice,
    rightsTransferAge,
    notOffered,
  };
}

export function resolveAllTopics(ctx: LearnerPolicyContext, viewer: Viewer, now: Date = new Date()): WholeLearnerTopicConsentWire[] {
  return WHOLE_LEARNER_SENSITIVE_TOPICS.map((topic) => resolveTopicConsent(ctx, topic, viewer, now).wire);
}

// ── Ledger write through data-governance-svc ───────────────────────────────

export interface WholeLearnerConsentUpsertBody {
  subjectId: string;
  consentTypes: string[];
  granted: boolean;
  policyVersion: string;
  source: (typeof WHOLE_LEARNER_CONSENT_SOURCE)[Viewer];
  actorId: string;
  actorRole: (typeof WHOLE_LEARNER_CONSENT_ACTOR_ROLE)[Viewer];
  tenantId: string;
}

/**
 * Write the decision to the canonical ledger through data-governance-svc's
 * internal upsert (`POST /api/data-governance/internal/consents`, service
 * envelope: x-service-token / x-internal-service / x-aivo-audience /
 * x-tenant-id). Returns false on ANY failure — the route answers 503 and
 * never reports a decision the ledger does not hold.
 */
async function writeConsentThroughGovernance(
  request: FastifyRequest,
  body: WholeLearnerConsentUpsertBody,
): Promise<{ ok: true } | { ok: false; detail: string }> {
  const origin = dataGovernanceOrigin();
  if (!origin) return { ok: false, detail: "DATA_GOVERNANCE_SVC_URL is not configured" };
  const correlationId = typeof request.id === "string" ? request.id : undefined;
  const result = await callInternalService<{ ok?: boolean }>({
    serviceName: "family-svc",
    audience: "data-governance-svc",
    tenantId: body.tenantId,
    correlationId,
    idempotencyKey: `whole-learner-consent:${body.tenantId}:${body.subjectId}:${body.consentTypes[0]}:${body.granted ? "grant" : "revoke"}:${body.policyVersion}`,
    method: "POST",
    url: `${origin}/api/data-governance/internal/consents`,
    body,
    timeoutMs: 5_000,
    retries: 1,
    parse: (json) => {
      if (!json || typeof json !== "object" || (json as { ok?: unknown }).ok !== true) {
        throw new Error("consent upsert did not acknowledge the write");
      }
      return json as { ok: true };
    },
  });
  if (!result.ok) return { ok: false, detail: `${result.error}${result.status != null ? ` (http ${result.status})` : ""}` };
  return { ok: true };
}

// ── PPRA inspection projection (never an answer key) ───────────────────────

const TOPIC_LABELS: Record<WholeLearnerSensitiveTopic, string> = {
  feelings_checkin: "Feelings check-ins",
  mental_health_literacy: "Mental health literacy",
  human_growth_puberty: "Human growth and puberty",
  relationships_sexual_health: "Relationships and sexual health",
  substance_use: "Substance use",
  personal_safety_abuse_prevention: "Personal safety and abuse prevention",
};

const BAND_LABELS: Record<WholeLearnerGradeBand, string> = { k2: "K-2", g35: "3-5", g68: "6-8", g912: "9-12" };

const MODE_LABELS: Record<WholeLearnerConsentMode, string> = {
  notice_opt_out: "included after notice unless you opt out",
  parent_opt_in_written: "your written opt-in is required first",
  parent_opt_in_separate: "your separate written opt-in is required first",
  not_permitted: "not permitted",
};

/**
 * Neutral, factual English notice (the multilingual notice pipeline is a
 * later package). Wording is always "under your district's policy" — never
 * "compliant" (design §5).
 */
export function wholeLearnerNoticeText(args: {
  topic: WholeLearnerSensitiveTopic;
  offered: boolean;
  band: WholeLearnerGradeBand | null;
  version: number | null;
  mode: WholeLearnerConsentMode | null;
}): string {
  const label = TOPIC_LABELS[args.topic];
  if (!args.offered) {
    return `Your district does not currently offer "${label}" to this learner under its whole-learner policy. Nothing on this topic is served, and there are no materials to inspect.`;
  }
  const band = args.band ? ` to learners in grades ${BAND_LABELS[args.band]}` : "";
  const version = args.version != null ? ` (version ${args.version})` : "";
  const mode = args.mode ? `; ${MODE_LABELS[args.mode]}` : "";
  return `Your district offers "${label}"${band} under its whole-learner policy${version}${mode}. You can inspect the instruments and materials below exactly as a learner would see them; answer keys are never shown here. Nothing on this topic is served to the learner unless the decision shown on the consent screen allows it.`;
}

interface InspectionOption {
  id: string;
  label: string;
}

export interface InspectionInstrument {
  schema: string;
  itemKey: string;
  version: number;
  construct: string;
  title: string;
  prompt: string;
  scale: string | null;
  options: InspectionOption[];
}

export interface InspectionMaterial {
  itemKey: string;
  title: string;
  summary: string;
}

type DomainItemRow = typeof domainItems.$inferSelect;

/** Learner-visible options only: `{ id, label }` — never accepted maps, keys or scoring hints. */
function projectOptions(payload: Record<string, unknown>): InspectionOption[] {
  const raw = Array.isArray(payload.options) ? payload.options : [];
  const out: InspectionOption[] = [];
  for (const entry of raw) {
    const o = asRecord(entry);
    const id = str(o.id);
    const label = str(o.label);
    if (id && label) out.push({ id, label });
  }
  return out;
}

/** The item names bands (`gradeBands` / `bands` array or `gradeBand` string) → keep only the learner's; silent items belong to every band. */
function itemFitsBand(payload: Record<string, unknown>, band: WholeLearnerGradeBand): boolean {
  const list = Array.isArray(payload.gradeBands) ? payload.gradeBands : Array.isArray(payload.bands) ? payload.bands : null;
  if (list) return list.some((b) => b === band);
  const single = str(payload.gradeBand);
  if (single) return single === band;
  return true;
}

/** An approved bank row carries the topic: feelings schemas always; VIG-LIT only when sensitive AND `payload.policyTopic` names it. */
function itemCarriesTopic(row: DomainItemRow, topic: WholeLearnerSensitiveTopic): boolean {
  const schemas = WHOLE_LEARNER_TOPIC_SCHEMAS[topic] ?? [];
  if (!schemas.includes(row.schema)) return false;
  if (row.schema !== WHOLE_LEARNER_LITERACY_SCHEMA) return true;
  const payload = asRecord(row.payload);
  if (payload.sensitivity === "general") return false;
  return payload.policyTopic === topic;
}

/**
 * The inspection projection is an ALLOWLIST built field by field — the row's
 * payload is never spread, so `acceptedAnswers`, `acceptedMaps`,
 * `acceptedRegionIds`, `answer_key`, rubrics and scoring modes cannot leak.
 */
export function projectInstrument(row: DomainItemRow): InspectionInstrument {
  const payload = asRecord(row.payload);
  return {
    schema: row.schema,
    itemKey: row.itemKey,
    version: row.version,
    construct: row.construct,
    title: str(payload.title) ?? str(payload.topic) ?? row.construct,
    prompt: str(payload.prompt) ?? str(payload.info) ?? "",
    scale: str(payload.scale),
    options: projectOptions(payload),
  };
}

export function projectMaterial(row: DomainItemRow): InspectionMaterial | null {
  if (row.schema !== WHOLE_LEARNER_LITERACY_SCHEMA) return null;
  const payload = asRecord(row.payload);
  const summary = str(payload.info);
  if (!summary) return null;
  return { itemKey: row.itemKey, title: str(payload.topic) ?? row.construct, summary };
}

async function loadApprovedItemsForTopic(db: FamilyDb, topic: WholeLearnerSensitiveTopic, band: WholeLearnerGradeBand): Promise<DomainItemRow[]> {
  const schemas = [...(WHOLE_LEARNER_TOPIC_SCHEMAS[topic] ?? [])];
  if (!schemas.length) return [];
  const rows = await db
    .select()
    .from(domainItems)
    .where(and(eq(domainItems.status, "approved"), inArray(domainItems.schema, schemas)))
    .orderBy(domainItems.itemKey, domainItems.version);
  return rows.filter((row) => itemCarriesTopic(row, topic) && itemFitsBand(asRecord(row.payload), band));
}

// ── Routes ──────────────────────────────────────────────────────────────────

export async function registerWholeLearnerConsentRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: FamilyDb }).db;

  app.get("/api/family/learners/:learnerId/whole-learner/consents", { schema: getWholeLearnerConsentsSchema }, async (request, reply) => {
    const access = await requireWholeLearnerAccess(db, request, reply, WHOLE_LEARNER_CONSENT_READ);
    if (!access) return;
    const learnerId = (request.params as { learnerId: string }).learnerId;
    const tenantId = await resolveLearnerTenantId(db, access.claims, learnerId);
    const ctx = await loadLearnerPolicyContext(db, { tenantId: tenantId ?? "", learnerId });
    return reply.send({ topics: resolveAllTopics(ctx, access.viewer) });
  });

  app.put("/api/family/learners/:learnerId/whole-learner/consents", { schema: putWholeLearnerConsentSchema }, async (request, reply) => {
    // 1. Who is asking (401 before anything else).
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const learnerId = (request.params as { learnerId: string }).learnerId;

    // 2. Body shape: { topic, granted, policyVersion }.
    const body = asRecord(request.body);
    const topic = body.topic;
    const granted = body.granted;
    const policyVersion = str(body.policyVersion);
    if (!isWholeLearnerSensitiveTopic(topic) || typeof granted !== "boolean" || !policyVersion) {
      return sendTyped(reply, 400, "consent.invalid_body", "Body must be { topic: <sensitive topic>, granted: boolean, policyVersion: string }", {
        topics: [...WHOLE_LEARNER_SENSITIVE_TOPICS],
      });
    }

    // 3. Learner access — the same engine decision as the read; 403 never 404.
    const decision = await authorizeLearnerRead(db, claims, learnerId, WHOLE_LEARNER_CONSENT_WRITE);
    if (!decision.allow) return sendLearnerReadDenied(reply, decision);
    if (decision.via !== "owner" && decision.via !== "self") {
      // Only the guardian or the student decides; a platform operator never does.
      return sendTyped(reply, 403, "consent.guardian_required", "Only the learner's guardian, or the learner once their rights have transferred, may decide this consent");
    }
    const viewer: Viewer = decision.via === "self" ? "learner" : "guardian";

    // 4. Is the topic offered to this learner under an active version?
    const tenantId = await resolveLearnerTenantId(db, claims, learnerId);
    const now = new Date();
    const ctx = await loadLearnerPolicyContext(db, { tenantId: tenantId ?? "", learnerId, now });
    const resolved = resolveTopicConsent(ctx, topic, viewer, now);
    if (!resolved.wire.offered || !ctx.active) {
      return sendTyped(reply, 409, "consent.not_required", "Your district does not offer this topic to this learner, so there is no consent to record", {
        topic,
        reason: resolved.notOffered ?? "not_offered",
      });
    }

    // 5. The decision binds to the version the parent was shown.
    if (policyVersion !== ctx.active.id) {
      return sendTyped(reply, 409, "policy.version_conflict", "The district policy changed since this screen was loaded; reload to see the current version", {
        currentVersion: ctx.active.id,
      });
    }

    // 6. Rights transfer: at/over the floor's age only the student decides; under it only the guardian.
    const transferred = resolved.decision.rightsTransferred;
    if (viewer === "guardian" && transferred) {
      return sendTyped(reply, 403, "consent.rights_transferred", "This learner has reached the age at which the decision is theirs; a guardian can no longer decide it", {
        rightsTransferAge: resolved.rightsTransferAge,
      });
    }
    if (viewer === "learner" && !transferred) {
      return sendTyped(reply, 403, "consent.guardian_required", "A guardian decides this consent until the learner reaches the rights-transfer age", {
        rightsTransferAge: resolved.rightsTransferAge,
      });
    }

    // 7. One ledger writer: data-governance-svc's internal upsert.
    const consentType = wholeLearnerConsentType(topic);
    const upsert: WholeLearnerConsentUpsertBody = {
      subjectId: learnerId,
      consentTypes: [consentType],
      granted,
      policyVersion: ctx.active.id,
      source: WHOLE_LEARNER_CONSENT_SOURCE[viewer],
      actorId: claims.sub,
      actorRole: WHOLE_LEARNER_CONSENT_ACTOR_ROLE[viewer],
      tenantId: ctx.tenantId,
    };
    const written = await writeConsentThroughGovernance(request, upsert);
    if (!written.ok) {
      familyRouteLog.logger.error({ learnerId, topic, granted, detail: written.detail }, "whole-learner consent ledger write failed; refusing");
      return sendTyped(reply, 503, "consent.store_unavailable", "The consent ledger could not record the decision; nothing was changed. Please try again", {
        retryable: true,
      });
    }

    // 8. Audit (hash-chained audit_events) — topic, decision and version only.
    await emitFamilyAudit({
      db,
      request,
      eventType: "WHOLE_LEARNER_CONSENT_CHANGED",
      tenantId: ctx.tenantId,
      learnerId,
      resourceId: learnerId,
      actor: { userId: claims.sub, role: claims.role },
      details: {
        topic,
        granted,
        policyVersion: ctx.active.id,
        districtPolicyVersion: ctx.active.version,
        consentType,
        source: upsert.source,
        actorRole: upsert.actorRole,
        via: decision.via,
      },
    });

    // 9. Re-read: the state the screen shows is what the ledger now holds.
    const after = await loadLearnerPolicyContext(db, { tenantId: ctx.tenantId, learnerId, now: new Date() });
    return reply.send(resolveTopicConsent(after, topic, viewer).wire);
  });

  app.get("/api/family/learners/:learnerId/whole-learner/materials", { schema: getWholeLearnerMaterialsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const learnerId = (request.params as { learnerId: string }).learnerId;
    const topic = (request.query as { topic?: unknown } | undefined)?.topic;
    if (!isWholeLearnerSensitiveTopic(topic)) {
      return sendTyped(reply, 400, "consent.invalid_topic", "topic must name one of the sensitive whole-learner topics", {
        topics: [...WHOLE_LEARNER_SENSITIVE_TOPICS],
      });
    }
    const decision = await authorizeLearnerRead(db, claims, learnerId, WHOLE_LEARNER_CONSENT_READ);
    if (!decision.allow) return sendLearnerReadDenied(reply, decision);
    const viewer: Viewer = decision.via === "self" ? "learner" : "guardian";

    const tenantId = await resolveLearnerTenantId(db, claims, learnerId);
    const ctx = await loadLearnerPolicyContext(db, { tenantId: tenantId ?? "", learnerId });
    const resolved = resolveTopicConsent(ctx, topic, viewer);
    const offered = resolved.wire.offered && !!ctx.active && !!ctx.band;
    const items = offered ? await loadApprovedItemsForTopic(db, topic, ctx.band as WholeLearnerGradeBand) : [];
    const materials: InspectionMaterial[] = [];
    for (const row of items) {
      const material = projectMaterial(row);
      if (material) materials.push(material);
    }
    return reply.send({
      topic,
      offered,
      policyVersion: resolved.wire.policyVersion,
      consentMode: resolved.wire.consentMode,
      gradeBand: ctx.band,
      noticeText: wholeLearnerNoticeText({
        topic,
        offered,
        band: ctx.band,
        version: offered ? ctx.active!.version : null,
        mode: resolved.wire.consentMode,
      }),
      instruments: items.map(projectInstrument),
      materials,
    });
  });
}
