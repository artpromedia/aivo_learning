/**
 * Canonical IEP plane — typed BFF client.
 *
 * Every function here calls `/api/iep-canonical/*`
 * (app/api/iep-canonical/[...path]/route.ts), NEVER `services/iep-svc`
 * directly and NEVER the generic `/api/bff/*` catch-all — that dedicated
 * proxy is what enforces the `iep_canonical_cutover` per-tenant gate before
 * any canonical data reaches the client. A tenant that has not cut over
 * gets `error.code === "IEP_CANONICAL_NOT_ENABLED"` on every call; callers
 * render the honest "canonical plane not enabled" state, never an empty
 * table that looks like a served answer.
 *
 * Wire-shape note: `@aivo/iep-contracts` is the frozen contract package and
 * is used here for everything it actually GUARANTEES on the wire — the
 * closed vocabularies (`GoalProgressStatus`, `IepVersionState`,
 * `ConsentState`, …) and the Agent turn contract (iep-svc validates every
 * `AgentTurnResponse` against `@aivo/iep-contracts/schema` before it ever
 * leaves the service — see services/iep-svc/src/routes/agent.ts). The
 * plan/version/goal/consent/meeting REST routes, in this wave, return raw
 * drizzle rows rather than the contracts' fully-nested DTOs (e.g. a version
 * row carries flat `effectiveStart`/`effectiveEnd` columns, not the
 * contract's nested `effectivePeriod`) — so those are parsed defensively
 * into local wire interfaces below, the same discipline
 * `lib/api/brain-corrections.ts` uses for every other migrated-service
 * response: never trust a field's presence or type without checking.
 */
import type { Result } from "@/lib/contracts/types";
import type { CanonicalPlanType } from "@/lib/iep/accommodationMapping";
import { apiUrl, authHeaders } from "./wire/base";
import type {
  AgentAudience,
  AgentMode,
  AgentTurnResponse,
  CompliancePackState,
  ConsentKind,
  ConsentState,
  DeliveryState,
  EvidenceRef,
  GoalProgressStatus,
  IepLifecycleState,
  IepPatch,
  IepVersionState,
  MeasurementDirection,
  MetricType,
  MigrationConflictKind,
  MigrationRunState,
  ObservationChannel,
  RecommendationDecisionOutcome,
  RecommendationMateriality,
  ServiceSessionOutcome,
} from "@aivo/iep-contracts";

const PROXY = "/api/iep-canonical";

/* --------------------------------- transport ---------------------------- */

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type AccessDeniedListener = (event: { status: number; code: string; path: string }) => void;
const accessDeniedListeners = new Set<AccessDeniedListener>();

/**
 * Subscribe to canonical 401/403 access denials so protected client caches
 * (e.g. mobile scoped caches, web session/local drafts) purge immediately
 * when authority is revoked or expires.
 */
export function onCanonicalAccessDenied(listener: AccessDeniedListener): () => void {
  accessDeniedListeners.add(listener);
  return () => {
    accessDeniedListeners.delete(listener);
  };
}

function notifyCanonicalAccessDenied(status: number, code: string, path: string): void {
  if (status !== 401 && status !== 403) return;
  for (const listener of accessDeniedListeners) {
    try {
      listener({ status, code, path });
    } catch {
      /* listener isolation */
    }
  }
}

async function callCanonical<T>(
  path: string,
  init?: { method?: Method; body?: unknown; supportReason?: string; idempotencyKey?: string },
): Promise<Result<T>> {
  let res: Response;
  try {
    const reason = init?.supportReason?.trim();
    res = await fetch(apiUrl(`${PROXY}${path}`), {
      method: init?.method ?? "GET",
      headers: {
        accept: "application/json",
        ...(init?.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(reason ? { "x-support-reason": reason } : {}),
        ...(init?.idempotencyKey ? { "x-idempotency-key": init.idempotencyKey } : {}),
        ...authHeaders(),
      },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    return {
      status: "error",
      error: {
        code: "SERVICE_UNREACHABLE",
        message: "Could not reach the canonical IEP plane.",
        ref: "AIVO-IEP-CANONICAL-502",
      },
    };
  }

  const raw = (await res.json().catch(() => null)) as Record<string, unknown> | null;

  if (res.ok) {
    return { status: "success", data: raw as T };
  }

  // A 410 is the one status this client renders a DISTINCT, honest message
  // for — regardless of which body shape produced it (this proxy's own
  // synthesized envelope, or a future typed retirement from iep-svc
  // itself). Never flattened into a generic "request failed".
  if (res.status === 410) {
    const errObj = raw?.error;
    const detail =
      (typeof raw?.detail === "string" && raw.detail) ||
      (typeof errObj === "string" && errObj) ||
      "This canonical route has been retired.";
    return {
      status: "error",
      error: { code: "IEP_CANONICAL_RETIRED", message: detail, ref: "AIVO-IEP-CANONICAL-410", details: raw ?? undefined },
    };
  }

  // This proxy's own synthesized error envelope: { status:"error", error:{code,message,ref} }.
  const errField = raw?.error;
  if (errField && typeof errField === "object") {
    const e = errField as { code?: string; message?: string; ref?: string };
    const code = e.code ?? `SVC_${res.status}`;
    notifyCanonicalAccessDenied(res.status, code, path);
    return {
      status: "error",
      error: {
        code,
        message: e.message ?? "Request failed",
        ref: e.ref ?? `AIVO-IEP-CANONICAL-${res.status}`,
      },
    };
  }

  // iep-svc's own raw error shape: { error: "Forbidden", code?: "..." }.
  const message = typeof errField === "string" ? errField : "Request failed";
  const code = typeof raw?.code === "string" ? raw.code : `SVC_${res.status}`;
  notifyCanonicalAccessDenied(res.status, code, path);
  return { status: "error", error: { code, message, ref: `AIVO-IEP-CANONICAL-${res.status}`, details: raw ?? undefined } };
}

/** True for the honest "this tenant hasn't cut over yet" state. */
export function isCanonicalNotEnabled(error: { code: string } | undefined): boolean {
  return error?.code === "IEP_CANONICAL_NOT_ENABLED";
}

/** True when the canonical proxy (or, eventually, iep-svc itself) answered with a typed 410. */
export function isCanonicalRetired(error: { code: string } | undefined): boolean {
  return error?.code === "IEP_CANONICAL_RETIRED";
}

/** True when a canonical read requires a purpose-audited x-support-reason header. */
export function isSupportReasonRequired(error: { code: string } | undefined): boolean {
  return error?.code === "IEP_SUPPORT_REASON_REQUIRED" || error?.code === "support_reason_required";
}

/* ----------------------------- Agent workspace --------------------------- */

export interface AgentSessionWire {
  id: string;
  learnerId: string;
  planId: string;
  audience: AgentAudience;
  mode: AgentMode;
  language: string | null;
  state: "active" | "closed" | string;
  createdBy: string;
  createdAt: string;
}

export function createAgentSession(
  learnerId: string,
  input: { mode: AgentMode; planId?: string; language?: string },
): Promise<Result<AgentSessionWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/agent/sessions`, { method: "POST", body: input });
}

export function listAgentSessions(learnerId: string): Promise<Result<AgentSessionWire[]>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/agent/sessions`);
}

export interface AgentTurnRecordWire {
  id: string;
  sessionId: string;
  state: string;
  action: string;
  createdAt: string;
  explanation?: string;
  /** The user's message (or structured task input) that produced this turn. */
  input?: string;
  mode?: AgentMode;
  /** The turn's own idempotency key — an alternative reference for typed artifact actions. */
  requestKey?: string;
  /**
   * The FULL stored validated `AgentTurnResponse` (migration 0279). Replay
   * renders exactly this — every answer segment, the proposal, sufficiency,
   * missing and conflicts — never a truncation or a re-generation. `null`
   * only on pre-migration rows, which fall back to `explanation` and refuse
   * typed artifact actions server-side (409 `no_stored_content`).
   */
  response?: AgentTurnResponse | null;
  /** Committed artifacts bound to this turn (draft / task / recommendation ids). */
  createdArtifacts?: { kind: "draft" | "task" | "recommendation"; id: string }[];
}

export function getAgentSession(
  sessionId: string,
): Promise<Result<AgentSessionWire & { turns: AgentTurnRecordWire[] }>> {
  return callCanonical(`/agent/sessions/${encodeURIComponent(sessionId)}`);
}

export interface CreateAgentTurnInput {
  input: string;
  requestKey: string;
  baseVersionId: string;
  mode: AgentMode;
  language?: string;
}

/** iep-svc validates this response against `@aivo/iep-contracts/schema` before it is ever sent. */
export function createAgentTurn(
  sessionId: string,
  input: CreateAgentTurnInput,
): Promise<Result<AgentTurnResponse>> {
  return callCanonical(`/agent/sessions/${encodeURIComponent(sessionId)}/turns`, { method: "POST", body: input });
}

/* ------------------------- Typed artifact actions ------------------------ */

export type AgentArtifactKind = "draft" | "task" | "recommendation";

/**
 * `POST /api/iep/agent/sessions/:id/artifacts` (wave-5 C6, F09) — the TYPED
 * save action behind Save draft / Create task / Submit recommendation. This
 * body carries ONLY references: the immutable stored source turn (`turnId`
 * or the turn's own `turnRequestKey`), the content hash proving the client
 * acts on exactly the stored validated content, the plan + base version the
 * turn was drafted against, and an idempotency key for THIS action. It
 * NEVER carries free text — the server builds the entity from the stored
 * validated response alone.
 */
export interface CreateAgentArtifactInput {
  kind: AgentArtifactKind;
  /** The stored turn id (`AgentTurnResponse.turnId`). One of turnId / turnRequestKey is required. */
  turnId?: string;
  /** The source turn's own requestKey — resolves only within this session. */
  turnRequestKey?: string;
  /**
   * The source turn's `AgentTurnResponse.contentHash`, echoed back verbatim.
   * REQUIRED for kind draft|recommendation; optional for task.
   */
  proposalHash?: string;
  planId: string;
  baseVersionId: string;
  /**
   * Idempotency key for THIS action. A retry after a transient failure MUST
   * reuse the SAME key so concurrent/duplicate saves surface exactly one
   * entity (the design contract's `idempotencyKey`).
   */
  requestKey: string;
  /** Presentation only — content always comes from the stored turn. */
  title?: string;
}

/**
 * The committed SaveResult: there is no server-side "pending" — a stable
 * `entityId`/`href` exists ONLY after the transactional commit (201 first
 * commit, 200 on any replay). The UI's pending state is purely local and
 * must never render an entity link.
 */
export interface AgentArtifactCommittedWire {
  state: "committed";
  kind: AgentArtifactKind;
  entityId: string;
  href: string;
  turnId: string;
  created: boolean;
}

export function createAgentArtifact(
  sessionId: string,
  input: CreateAgentArtifactInput,
): Promise<Result<AgentArtifactCommittedWire>> {
  return callCanonical(`/agent/sessions/${encodeURIComponent(sessionId)}/artifacts`, { method: "POST", body: input });
}

/**
 * The SaveResult conflict shape: a 409 `stale_base_version` carries the
 * plan's CURRENT `activeVersionId` so the client can offer a safe refresh
 * that preserves edits. Returns `null` for any other error.
 */
export function artifactConflictInfo(
  error: { code: string; details?: unknown } | undefined,
): { activeVersionId: string | null } | null {
  if (error?.code !== "stale_base_version") return null;
  const details = error.details as { activeVersionId?: unknown } | undefined;
  return { activeVersionId: typeof details?.activeVersionId === "string" ? details.activeVersionId : null };
}

/** True for the transient 502 `write_failed` — retry with the SAME requestKey; nothing committed. */
export function isArtifactRetryable(error: { code: string } | undefined): boolean {
  return error?.code === "write_failed";
}

/**
 * `GET /api/iep/agent/drafts/:id` — one committed agent draft
 * (`sped_agent_drafts` row): the durable, NON-AUTHORITATIVE workspace entity
 * a typed save created. Its `segments`/`proposal` are the stored validated
 * content verbatim; nothing about a draft activates a version or touches
 * the legal record.
 */
export interface AgentDraftWire {
  id: string;
  tenantId: string;
  learnerId: string;
  planId: string;
  baseVersionId: string;
  sessionId: string;
  turnId: string;
  requestKey: string;
  mode: AgentMode;
  title: string;
  segments: AgentTurnResponse["answer"];
  proposal: AgentTurnResponse["proposal"];
  contentHash: string;
  state: "open" | string;
  createdAt: string;
  createdBy: string;
}

export function getAgentDraft(draftId: string): Promise<Result<AgentDraftWire>> {
  return callCanonical(`/agent/drafts/${encodeURIComponent(draftId)}`);
}

/* -------------------------------- Plan & versions ------------------------ */

export interface CanonicalPlanWire {
  id: string;
  learnerId: string;
  lifecycleState: IepLifecycleState;
  /** D9 / DB-09 plan type (`iep`, `section_504`, `mtss_tier2`, `mtss_tier3`). Defaults to `iep` when omitted. */
  planType?: CanonicalPlanType;
  activeVersionId: string | null;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  annualReviewDue: string | null;
  reevaluationDue: string | null;
  rightsTransferredAt: string | null;
}

export interface CreateCanonicalPlanInput {
  learnerId: string;
  planType?: CanonicalPlanType;
  effectivePeriod?: { start: string; end?: string };
  annualReviewDue?: string;
  reevaluationDue?: string;
  compliancePackVersionId?: string;
}

/** `POST /api/iep/plans` — creates a new plan head for a school-enrolled learner (D9, DV10). */
export function createCanonicalPlan(input: CreateCanonicalPlanInput): Promise<Result<CanonicalPlanWire>> {
  return callCanonical(`/plans`, { method: "POST", body: input });
}

export function listLearnerPlans(learnerId: string): Promise<Result<CanonicalPlanWire[]>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/plans`);
}

export interface CanonicalVersionSummaryWire {
  id: string;
  planId: string;
  versionNumber: number;
  state: IepVersionState;
  reason: string;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  activatedAt: string | null;
  supersededAt: string | null;
  amendmentOfVersionId: string | null;
  contentHash: string;
}

export function listPlanVersions(planId: string): Promise<Result<CanonicalVersionSummaryWire[]>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/versions`);
}

export interface CanonicalGoalWire {
  id: string;
  versionId: string;
  statement: string;
  domain: string;
  baselineStatement?: string;
  targetStatement?: string;
  measurementPlanId?: string | null;
}

export interface CanonicalServicePrescriptionWire {
  id: string;
  serviceType: string;
  category: "special_education" | "related_service" | "supplementary" | string;
  providerRole: string;
  frequency: { count: number; period: string };
  sessionMinutes: number;
  location: string;
  groupSize: string;
  startDate: string;
  endDate: string;
  goalIds?: string[];
}

/**
 * `sped_transition_plans` row (see `services/iep-svc/src/lib/version-content.ts`
 * `assembleVersionContent` — one of the typed child tables bound to a
 * version). Wave 1 ships no dedicated write route for this table (only
 * `getIepVersion`'s assembled `content.transitionPlans[0]` reads it), so
 * this client is READ-ONLY: `learnerVoiceText` is quoted verbatim wherever
 * it is rendered, never paraphrased or edited from any screen in this app.
 */
export interface TransitionPlanWire {
  id: string;
  versionId: string;
  learnerId: string;
  transitionAssessments: EvidenceRef[];
  postsecondaryGoals: { area: string; goal: string }[];
  transitionServices: { service: string; provider?: string; timeline?: string }[];
  coursesOfStudy: unknown[];
  learnerVoiceText: string | null;
  learnerVoiceRecordedAt: string | null;
  agencyInvitations: { agency: string; consentObtained: boolean; invitedAt?: string }[];
  ageOfMajorityRequiredBy: string | null;
  ageOfMajorityProvidedAt: string | null;
  ageOfMajorityNoticeId: string | null;
}

export interface CanonicalVersionDetailWire extends CanonicalVersionSummaryWire {
  content: {
    goals: CanonicalGoalWire[];
    servicePrescriptions: CanonicalServicePrescriptionWire[];
    transitionPlans: TransitionPlanWire[];
    [key: string]: unknown;
  };
}

export function getVersion(versionId: string): Promise<Result<CanonicalVersionDetailWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}`);
}

export interface SignatureStatusWire {
  versionId: string;
  contentHash: string;
  required: { personId: string; role: string; signed: boolean }[];
  complete: boolean;
  collectedCount: number;
}

export function getSignatureStatus(versionId: string): Promise<Result<SignatureStatusWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/signature-status`);
}

export type FamilyNotSignableReason =
  | "version_superseded"
  | "version_historical"
  | "version_voided"
  | "no_signing_role"
  | "already_signed";

/** One of the caller's own signatures on the version (B06 guardian projection). */
export interface FamilySignatureReceiptWire {
  id: string;
  signerRole: string;
  intent: string;
  signatureKind: string;
  consentEstablishing: boolean;
  signedAt: string;
  validity: string;
  versionHash: string;
}

/**
 * `GET /versions/:id/family-signature-status` — the family decision holder's
 * OWN line only (guardian, or the eligible student after a rights transfer).
 * `contentHash` is exactly the `versionHash` a signature must send.
 */
export interface FamilySignatureStatusWire {
  versionId: string;
  versionNumber: number;
  versionState: string;
  contentHash: string;
  relationship: "guardian" | "self";
  signerRole: string | null;
  signatureRequired: boolean;
  signable: boolean;
  notSignableReason: FamilyNotSignableReason | null;
  signed: boolean;
  mySignatures: FamilySignatureReceiptWire[];
  asOf: string;
}

export function getFamilySignatureStatus(versionId: string): Promise<Result<FamilySignatureStatusWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/family-signature-status`);
}

/* ---------------------------- Team memberships ---------------------------- */

/**
 * `GET /api/iep/plans/:planId/team` — raw team-membership rows
 * (`services/iep-svc/src/routes/team.ts`, staff-gated). Returns EVERY
 * membership row regardless of state — callers filter `state === "active"`
 * for a current roster. `personId` is an opaque id: no name-resolution
 * route exists for arbitrary team members, so callers render role +
 * authority flags and never present the id as a name.
 */
export interface TeamMembershipWire {
  id: string;
  planId: string;
  learnerId: string;
  personId: string;
  role: string;
  relationshipBasis: string;
  canReview: boolean;
  canApprove: boolean;
  canConsent: boolean;
  signatureRequired: boolean;
  advisory: boolean;
  expiresAt: string | null;
  state: "active" | "revoked" | "expired" | string;
  createdAt: string;
}

export function listPlanTeamMemberships(planId: string): Promise<Result<TeamMembershipWire[]>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/team`);
}

/* ------------------------------ Goal detail -------------------------------- */

/** `GET /api/iep/goals/:goalId` — raw `sped_goals` row (see goals.ts loadGoalWithVersion). */
export interface GoalDetailWire {
  id: string;
  versionId: string;
  planId: string;
  learnerId: string;
  statement: string;
  domain: string;
  standardRefs: { framework: string; code: string; description?: string }[];
  skillRefs: { skillGraphId: string; skillId: string }[];
  baselineStatement: string;
  targetStatement: string;
  measurementPlanId: string | null;
  objectivesRequired: boolean;
  evidence: EvidenceRef[];
}

export function getGoal(goalId: string): Promise<Result<GoalDetailWire>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}`);
}

export interface GoalObjectiveWire {
  id: string;
  goalId: string;
  statement: string;
  sequence: number;
  criterion: string;
  targetDate?: string | null;
}

export function listGoalObjectives(goalId: string): Promise<Result<GoalObjectiveWire[]>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}/objectives`);
}

export interface CreateGoalObjectiveInput {
  statement: string;
  sequence: number;
  criterion: string;
  targetDate?: string;
  skillRefs?: Array<{ skillGraphId: string; skillId: string }>;
}

/** `POST /api/iep/goals/:goalId/objectives` — adds a short-term objective on a DRAFT version (AG8). */
export function createGoalObjective(
  goalId: string,
  input: CreateGoalObjectiveInput,
): Promise<Result<GoalObjectiveWire>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}/objectives`, { method: "POST", body: input });
}

/* --------------------------- Measurement plans ------------------------------ */

/** `GET/POST .../measurement-plans` — raw `sped_measurement_plans` row shape (goals.ts). */
export interface MeasurementPlanWire {
  id: string;
  goalId: string;
  objectiveId?: string | null;
  planVersion: number;
  skillRefs: { skillGraphId: string; skillId: string }[];
  standardRefs: { framework: string; code: string }[];
  instrument: string;
  metricType: MetricType;
  unit: string;
  direction: MeasurementDirection;
  baselineValue: number;
  baselineAsOf: string;
  baselineNote?: string | null;
  targetValue: number;
  targetBy: string;
  targetNote?: string | null;
  expectedTrajectory: { at: string; value: number }[];
  decisionRuleKind: string;
  decisionRuleParams: Record<string, number | string | boolean>;
  cadencePeriod: "daily" | "weekly" | "biweekly" | "monthly" | "quarterly";
  cadencePerPeriod: number;
  settings: string[];
  responsibleCollectorId?: string | null;
  responsibleCollectorRole: string;
  minimumObservations: number;
  channels: ObservationChannel[];
  generalizationSettings: string[];
  maintenanceIntervalDays?: number | null;
  dataQualityRules: string[];
  approvedByTeamAt?: string | null;
  effectiveStart: string;
  effectiveEnd?: string | null;
  createdAt: string;
  createdBy?: string | null;
  source: string;
}

export interface CreateMeasurementPlanInput {
  objectiveId?: string;
  skillRefs?: { skillGraphId: string; skillId: string }[];
  standardRefs?: { framework: string; code: string }[];
  instrument: string;
  metricType: MetricType;
  unit: string;
  direction: MeasurementDirection;
  baseline: { value: number; asOf: string; note?: string };
  target: { value: number; by: string; note?: string };
  expectedTrajectory?: { at: string; value: number }[];
  decisionRule: { kind: string; params: Record<string, number | string | boolean> };
  cadence: { period: "daily" | "weekly" | "biweekly" | "monthly" | "quarterly"; perPeriod: number };
  settings?: string[];
  responsibleCollector: { personId?: string; role: string };
  minimumObservations: number;
  channels: ObservationChannel[];
  generalizationSettings?: string[];
  maintenanceIntervalDays?: number;
  dataQualityRules?: string[];
  approvedByTeamAt?: string;
  effectivePeriod: { start: string; end?: string };
}

/**
 * Always records `source: "human_entry"` server-side (goals.ts) — there is
 * no client-settable provenance field. That is precisely the mechanism the
 * "AI-suggested vs team-accepted" rule relies on: whatever pre-filled this
 * form (a blank form or an accepted agent proposal), calling this endpoint
 * is what makes the plan team-entered. A 409 with `code: "version_not_draft"`
 * means the owning version left draft state — surfaced verbatim, never
 * retried silently.
 */
export function createMeasurementPlan(
  goalId: string,
  input: CreateMeasurementPlanInput,
): Promise<Result<MeasurementPlanWire>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}/measurement-plans`, { method: "POST", body: input });
}

export function listMeasurementPlans(goalId: string): Promise<Result<MeasurementPlanWire[]>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}/measurement-plans`);
}

/* ----------------------------- Observations --------------------------------- */

/** `GET /api/iep/goals/:goalId/observations` — raw `sped_goal_observations` row (observations.ts). */
export interface ObservationWire {
  id: string;
  learnerId: string;
  planId: string | null;
  versionId: string | null;
  goalId: string | null;
  objectiveId?: string | null;
  measurementPlanId: string | null;
  measurementPlanVersion: number | null;
  sourceKind:
    | "probe"
    | "teacher_entry"
    | "provider_entry"
    | "tutor_session"
    | "mastery_evidence"
    | "cbm"
    | "work_sample"
    | "external_assessment";
  instrument: string;
  observerId?: string | null;
  observerRole: string;
  setting: string;
  channel: ObservationChannel;
  supportDetail?: string | null;
  accessBarriers: string[];
  /**
   * `null` is an EXPLICIT unknown — "the source reported no measurement"
   * (migration 0278, C7). Renderers show "not reported"; a null is NEVER
   * coerced to 0 and never silently dropped from a list (progress math
   * already excludes unknowns server-side via its finite-number filter).
   */
  valueRaw: number | null;
  valueNumerator?: number | null;
  valueDenominator?: number | null;
  normalizedValue?: number | null;
  quality: "high" | "medium" | "low";
  observedAt: string;
  evidenceArtifact?: EvidenceRef | null;
  sourceEventId: string;
  excludedReason?: string | null;
  excludedBy?: string | null;
  excludedAt?: string | null;
  correctionOfId?: string | null;
  correctionReason?: string | null;
  supersededById?: string | null;
  createdAt: string;
}

export function listGoalObservations(
  goalId: string,
  opts?: { includeExcluded?: boolean },
): Promise<Result<ObservationWire[]>> {
  const qs = opts?.includeExcluded ? "?includeExcluded=true" : "";
  return callCanonical(`/goals/${encodeURIComponent(goalId)}/observations${qs}`);
}

export interface CreateObservationInput {
  learnerId: string;
  planId?: string;
  versionId?: string;
  goalId?: string;
  objectiveId?: string;
  sourceKind: ObservationWire["sourceKind"];
  instrument: string;
  observerRole: string;
  setting: string;
  channel: ObservationChannel;
  supportDetail?: string;
  accessBarriers?: string[];
  value: { raw: number; numerator?: number; denominator?: number };
  normalizedValue?: number;
  quality: "high" | "medium" | "low";
  observedAt: string;
  evidenceArtifact?: EvidenceRef;
  sourceEventId: string;
}

/** Ingestion result — `{ linked: true, observations }` or `{ linked: false, reason, taskId? }` (evidence-ingestion.ts). */
export interface IngestObservationResultWire {
  linked: boolean;
  observations?: ObservationWire[];
  reason?: string;
  taskId?: string;
}

export function createObservation(input: CreateObservationInput): Promise<Result<IngestObservationResultWire>> {
  return callCanonical(`/observations`, { method: "POST", body: input });
}

export function excludeObservation(observationId: string, reason: string): Promise<Result<ObservationWire>> {
  return callCanonical(`/observations/${encodeURIComponent(observationId)}/exclude`, {
    method: "PATCH",
    body: { reason },
  });
}

export interface CorrectObservationInput {
  reason: string;
  value: { raw: number; numerator?: number; denominator?: number };
  normalizedValue?: number;
  quality?: "high" | "medium" | "low";
  observedAt?: string;
}

export function correctObservation(
  observationId: string,
  input: CorrectObservationInput,
): Promise<Result<ObservationWire>> {
  return callCanonical(`/observations/${encodeURIComponent(observationId)}/correct`, { method: "POST", body: input });
}

export function assignObservationGoal(
  observationId: string,
  goalId: string,
  objectiveId?: string,
): Promise<Result<ObservationWire>> {
  return callCanonical(`/observations/${encodeURIComponent(observationId)}/assign-goal`, {
    method: "PATCH",
    body: { goalId, ...(objectiveId ? { objectiveId } : {}) },
  });
}

/* -------------------------------- Progress -------------------------------- */

export interface GoalProgressSnapshotWire {
  goalId: string;
  measurementPlanId?: string;
  measurementPlanVersion?: number;
  status: GoalProgressStatus;
  currentLevel: Partial<Record<ObservationChannel, { value: number; asOf: string }>>;
  trend: Partial<Record<ObservationChannel, { slopePerWeek: number; observationCount: number } | null>>;
  expectedValueNow?: number;
  sufficiency: string;
  observationCount: number;
  includedObservationIds?: string[];
  excludedObservationIds?: string[];
  dataFreshAsOf: string;
  decisionTrace?: { rule: string; fired: string[] };
  /** DV2: set when a signed plan uses a legacy decision rule with no faithful canonical equivalent. */
  decisionRuleChoiceRequired?: { legacyKind: string; options: readonly string[] };
}

export function getGoalProgress(goalId: string): Promise<Result<GoalProgressSnapshotWire>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}/progress`);
}

/* -------------------------------- Consents -------------------------------- */

/**
 * `ConsentWire.boundChange` — the recommendation a consent was collected
 * for, as `GET /learners/:id/consents`, `GET /consents/:id` and the
 * `POST /consents/:id/decision` / `POST /consents/:id/revoke` responses all
 * serialize it (iep-svc routes/consents.ts `attachBoundChanges` — one row
 * shape, so a decided row carries what the listed row did). It travels on
 * the consent row, so it is readable by exactly the callers that row is
 * readable by — a guardian on the learner included — and ONLY when the
 * recommendation is in the consent's own tenant and for the consent's own
 * learner. The
 * recommendation routes stay staff-only; this is the family's one authorized
 * view of the exact change (D03 §2). Evidence citations are not on it
 * (`evidenceCount` is), and neither is the requesting user's id — `origin`
 * names the responsible source.
 */
export interface BoundChangeWire {
  /** `sped_recommendations.id` — equals the consent's `linkedRecommendationId`. */
  recommendationId: string;
  title: string;
  rationale: string;
  origin: RecommendationDetailWire["origin"];
  /** `sped_recommendations.state` — what backs the `waiting` / `applied` decision states. */
  state: RecommendationDetailWire["state"];
  materiality: RecommendationMateriality;
  impact: string;
  /** `sped_recommendations.base_version_id` — the exact version the patches were computed against. */
  baseVersionId: string;
  /** `sped_iep_versions.version_number` of that base; `null` when the version row is missing. */
  baseVersionNumber: number | null;
  /** The recommendation's own patch list, unchanged — each patch carries its own `from`/`to` values. */
  patches: IepPatch[];
  /** `sped_recommendations.evidence.length`. */
  evidenceCount: number;
  createdAt: string;
}

/**
 * `ConsentWire.binding` (C07) — the server's verdict on the consent's stored
 * plan/version reference, on every consent-shaped response (request 201,
 * list, single read, decision, revoke — iep-svc `lib/consent-binding.ts`
 * `describeConsentBinding`). `null` when the consent carries no plan AND
 * when the stored reference does not resolve inside the consent's own
 * tenant + learner (+ plan): nothing about a foreign record travels, and
 * the row reads exactly like an unbound one. `state` is the ONE place
 * staleness is decided — a client never re-derives it:
 *   - `waiting` — the bound version is current; a decision (pending) or its
 *     effect (granted, change not yet applied) is outstanding;
 *   - `stale`   — the plan moved past the bound version; a grant is refused
 *     by the server (`CONSENT_BINDING_STALE`), decline and revoke are not;
 *   - `null`    — nothing outstanding (consent closed, change applied /
 *     withdrawn / expired, a human-authored version already active, or a
 *     plan-bound consent with no version).
 * Refusal codes on `POST /consents/:id/decision`, rendered verbatim:
 * `CONSENT_DECISION_DENIED` (403), `CONSENT_REFERENCE_INVALID` (409),
 * `CONSENT_BINDING_STALE` (409), `already_decided` (409).
 */
export interface ConsentBindingWire {
  planId: string;
  versionId: string | null;
  /** `sped_iep_versions.version_number` of the bound version; `null` for a plan-bound-only consent. */
  versionNumber: number | null;
  /** The plan's CURRENT active version, when it has one. */
  activeVersionId: string | null;
  activeVersionNumber: number | null;
  state: "waiting" | "stale" | null;
}

export interface ConsentWire {
  id: string;
  learnerId: string;
  planId: string | null;
  /**
   * The EXACT plan version this consent binds to (C7 amendment-prerequisite
   * binding). A consent satisfies a recommendation's parent-consent step
   * ONLY when granted AND `linkedRecommendationId` equals that
   * recommendation AND `versionId` equals its base version — prior unbound
   * paperwork never transfers.
   */
  versionId?: string | null;
  /** The one recommendation this consent was collected for; `null` = unbound (legacy / plan-level). */
  linkedRecommendationId?: string | null;
  /**
   * The bound recommendation itself, when the reader may see it: `null` for
   * an unbound consent and for a link that is not this learner's. A service
   * older than this field omits it entirely — callers treat `undefined`
   * exactly like `null` (the change is not readable here), never as bound.
   */
  boundChange?: BoundChangeWire | null;
  /**
   * Server-resolved version binding (see `ConsentBindingWire`). A service
   * older than this field omits it — callers treat `undefined` like `null`
   * (no binding verdict available), never as `waiting`.
   */
  binding?: ConsentBindingWire | null;
  kind: ConsentKind;
  state: ConsentState;
  consentText: string;
  requestedAt: string;
  decidedAt: string | null;
  decidedByPersonId: string | null;
  decisionMethod: string | null;
  revokedAt: string | null;
  revocationReason: string | null;
  language: string;
}

export function listConsents(learnerId: string): Promise<Result<ConsentWire[]>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/consents`);
}

/**
 * Grant and decline are the SAME call — equal weight, no default, no extra
 * friction on decline. The response is the decided row in the same shape the
 * reads carry (`boundChange` included); a service older than that field
 * omits it, and callers keep the row's already-read value rather than
 * treating the decided row as unbound.
 */
export function decideConsent(
  consentId: string,
  decision: "granted" | "declined",
  opts?: { decisionMethod?: string },
): Promise<Result<ConsentWire>> {
  return callCanonical(`/consents/${encodeURIComponent(consentId)}/decision`, {
    method: "POST",
    body: { decision, ...(opts?.decisionMethod ? { decisionMethod: opts.decisionMethod } : {}) },
  });
}

/** Same response shape as `decideConsent`: the revoked row with its `boundChange`. */
export function revokeConsent(consentId: string, reason: string): Promise<Result<ConsentWire>> {
  return callCanonical(`/consents/${encodeURIComponent(consentId)}/revoke`, { method: "POST", body: { reason } });
}

/* -------------------------------- Meetings -------------------------------- */

export interface MeetingSummaryWire {
  id: string;
  planId: string;
  meetingType: string;
  status: string;
  agreedTime: string | null;
  purpose: string;
  /**
   * The one recommendation this meeting is bound to (C7): a HELD amendment
   * meeting satisfies a recommendation's meeting step ONLY when this equals
   * that recommendation's id. Present on the staff `listPlanMeetings` rows
   * (full drizzle rows); the FAMILY overview projection omits it — family
   * meeting rows therefore render without a binding claim.
   */
  linkedRecommendationId?: string | null;
}

export function listPlanMeetings(planId: string): Promise<Result<MeetingSummaryWire[]>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/meetings`);
}

/** `GET /api/iep/meetings/:id` — raw `sped_meetings` row (meetings.ts). */
export interface MeetingDetailWire {
  id: string;
  planId: string;
  learnerId: string;
  meetingType: string;
  purpose: string;
  proposedTimes: string[];
  agreedTime: string | null;
  timezone: string;
  location: { kind: "physical" | "virtual" | "hybrid"; detail: string } | null;
  requiredRoles: string[];
  interpreter: { language: string; status: "not_required" | "requested" | "booked" | "confirmed" } | null;
  parentLanguage: string | null;
  communicationMode: string | null;
  agenda: { item: string; decisionNeeded: boolean }[];
  documentIds: string[];
  notes: string | null;
  decisions: { subject: string; decision: string; decidedAt: string; recordedBy: string }[];
  unresolvedIssues: string[];
  noticeIds: string[];
  recordingPolicy: string | null;
  status: "proposed" | "scheduled" | "held" | "cancelled" | "rescheduled";
  /** See `MeetingSummaryWire.linkedRecommendationId`. */
  linkedRecommendationId?: string | null;
}

export function getMeeting(meetingId: string): Promise<Result<MeetingDetailWire>> {
  return callCanonical(`/meetings/${encodeURIComponent(meetingId)}`);
}

export interface UpdateMeetingInput {
  agreedTime?: string;
  location?: { kind: "physical" | "virtual" | "hybrid"; detail: string };
  interpreter?: { language: string; status: "not_required" | "requested" | "booked" | "confirmed" };
  parentLanguage?: string;
  communicationMode?: string;
  agenda?: { item: string; decisionNeeded: boolean }[];
  documentIds?: string[];
  notes?: string;
  unresolvedIssues?: string[];
  recordingPolicy?: string;
  status?: "proposed" | "scheduled" | "held" | "cancelled" | "rescheduled";
  /**
   * Retro-link this meeting to the ONE recommendation it covers (C7):
   * invalid / foreign / other-plan values are refused with
   * `code: "invalid_linked_recommendation"`.
   */
  linkedRecommendationId?: string;
}

export function updateMeeting(meetingId: string, input: UpdateMeetingInput): Promise<Result<MeetingDetailWire>> {
  return callCanonical(`/meetings/${encodeURIComponent(meetingId)}`, { method: "PATCH", body: input });
}

/** `POST /api/iep/meetings/:id/participants` result — raw `sped_meeting_participants` row. */
export interface MeetingParticipantWire {
  id: string;
  meetingId: string;
  personId: string | null;
  displayRole: string;
  required: boolean;
  attendance: "invited" | "confirmed" | "declined" | "attended" | "absent" | "excused";
  writtenInputDocumentId: string | null;
}

export interface AddMeetingParticipantInput {
  personId?: string;
  displayRole: string;
  required?: boolean;
  attendance?: MeetingParticipantWire["attendance"];
}

/**
 * iep-svc has no `GET .../participants` list route yet (only add + update-
 * attendance) — see `services/iep-svc/src/routes/meetings.ts`. Callers that
 * need the roster keep the participants THEY added in local component state
 * across this add call; there is no way to read back a roster added in a
 * previous session. `MeetingCenter` states this limitation explicitly rather
 * than rendering an empty roster as if none had ever been invited.
 */
export function addMeetingParticipant(
  meetingId: string,
  input: AddMeetingParticipantInput,
): Promise<Result<MeetingParticipantWire>> {
  return callCanonical(`/meetings/${encodeURIComponent(meetingId)}/participants`, { method: "POST", body: input });
}

export function updateMeetingParticipantAttendance(
  meetingId: string,
  participantId: string,
  input: { attendance?: MeetingParticipantWire["attendance"]; writtenInputDocumentId?: string },
): Promise<Result<MeetingParticipantWire>> {
  return callCanonical(`/meetings/${encodeURIComponent(meetingId)}/participants/${encodeURIComponent(participantId)}`, {
    method: "PATCH",
    body: input,
  });
}

/** `POST /api/iep/meetings/:meetingId/excusals` result — raw `sped_excusals` row. */
export interface ExcusalWire {
  id: string;
  meetingId: string;
  participantId: string;
  role: string;
  areaDiscussed: boolean;
  parentAgreementDocumentId: string | null;
  parentConsentId: string | null;
  writtenInputDocumentId: string | null;
  state: "requested" | "parent_agreed" | "denied" | "withdrawn";
}

/** Same no-list-route limitation as participants — see `addMeetingParticipant`. */
export function requestExcusal(
  meetingId: string,
  input: { participantId: string; role: string; areaDiscussed: boolean; writtenInputDocumentId?: string },
): Promise<Result<ExcusalWire>> {
  return callCanonical(`/meetings/${encodeURIComponent(meetingId)}/excusals`, { method: "POST", body: input });
}

export function decideExcusal(
  excusalId: string,
  input: {
    state: "parent_agreed" | "denied" | "withdrawn";
    parentAgreementDocumentId?: string;
    parentConsentId?: string;
    writtenInputDocumentId?: string;
  },
): Promise<Result<ExcusalWire>> {
  return callCanonical(`/excusals/${encodeURIComponent(excusalId)}`, { method: "PATCH", body: input });
}

export function recordMeetingDecision(
  meetingId: string,
  input: { subject: string; decision: string },
): Promise<Result<MeetingDetailWire>> {
  return callCanonical(`/meetings/${encodeURIComponent(meetingId)}/decisions`, { method: "POST", body: input });
}

export interface MeetingReadinessCheckWire {
  ruleId: string;
  ruleLayer: string;
  severity: string;
  passed: boolean;
  finding?: string;
}

export interface MeetingReadinessWire {
  meetingId: string;
  meetingType: string;
  ready: boolean;
  checks: MeetingReadinessCheckWire[];
}

export function getMeetingReadiness(meetingId: string): Promise<Result<MeetingReadinessWire>> {
  return callCanonical(`/meetings/${encodeURIComponent(meetingId)}/readiness`);
}

/* --------------------------- Recommendations -------------------------------- */

export interface RequiredChainEntryWire {
  step: string;
  satisfied: boolean;
  satisfiedBy?: string;
  at?: string;
}

/** `GET /api/iep/recommendations/:id` — raw `sped_recommendations` row + server-computed `requiredChain` (recommendations.ts `withChain`). */
export interface RecommendationDetailWire {
  id: string;
  planId: string;
  learnerId: string;
  baseVersionId: string;
  baseVersionHash: string;
  origin: "iep_agent" | "brain_engine" | "team_member" | "parent_request";
  originAgentTurnId?: string | null;
  title: string;
  rationale: string;
  reasonCodes: string[];
  evidence: EvidenceRef[];
  sufficiency: string;
  materiality: RecommendationMateriality;
  patches: IepPatch[];
  requiredChain: RequiredChainEntryWire[];
  impact: string;
  expiresAt?: string | null;
  state: "open" | "in_review" | "decided" | "applied" | "expired" | "withdrawn";
  createdAt: string;
}

export function listPlanRecommendations(planId: string): Promise<Result<RecommendationDetailWire[]>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/recommendations`);
}

export function getRecommendation(id: string): Promise<Result<RecommendationDetailWire>> {
  return callCanonical(`/recommendations/${encodeURIComponent(id)}`);
}

export interface RecommendationDecisionResultWire {
  decision: {
    id: string;
    recommendationId: string;
    outcome: RecommendationDecisionOutcome;
    reason: string;
    decidedBy: string;
    decidedByRole: string;
    decidedAt: string;
  };
  saga: { id: string; state: string } | null;
}

/**
 * `code: "stale_base"` (409) means the plan's active version moved since
 * this recommendation was drafted — the caller must reload and re-review
 * against the new base rather than retry the same decision blindly.
 */
export function decideRecommendation(
  id: string,
  input: { outcome: RecommendationDecisionOutcome; reason: string; modifiedPatches?: IepPatch[] },
): Promise<Result<RecommendationDecisionResultWire>> {
  return callCanonical(`/recommendations/${encodeURIComponent(id)}/decision`, { method: "POST", body: input });
}

/* --------------------------------- Evidence ---------------------------------- */

/**
 * D05 `EvidencePreview` (R19): the authorized readable resolution of one
 * EvidenceRef. `state` is the server's honest vocabulary — `available`
 * carries real fields of the cited record, `redacted` names why content is
 * withheld, `unavailable` names the missing resolver. A 403 (denied) and a
 * 404 surface through the Result error channel.
 */
export interface EvidencePreviewWire {
  evidenceId: string;
  kind: string;
  state: "available" | "redacted" | "unavailable";
  title: string | null;
  excerpt: string | null;
  location: string | null;
  observedAt: string | null;
  version: string | null;
  reason?: string;
}

export function getEvidencePreview(
  kind: string,
  evidenceId: string,
  learnerId: string,
): Promise<Result<EvidencePreviewWire>> {
  return callCanonical(
    `/evidence/${encodeURIComponent(kind)}/${encodeURIComponent(evidenceId)}?learnerId=${encodeURIComponent(learnerId)}`,
  );
}

/* ---------------------------------- Notices ---------------------------------- */

export interface NoticeWire {
  id: string;
  learnerId: string;
  planId: string | null;
  noticeType:
    | "meeting_notice"
    | "prior_written_notice"
    | "procedural_safeguards"
    | "age_of_majority"
    | "progress_report_delivery"
    | "records_delivery";
  meetingId: string | null;
  linkedRecommendationId: string | null;
  language: string;
  translation: "not_required" | "pending" | "machine_translated" | "human_reviewed";
  deliveryState: DeliveryState;
  issuedBy: string | null;
  issuedAt: string | null;
  deliveredAt: string | null;
  viewedAt: string | null;
  deliveryMethod: string | null;
  createdAt: string;
}

export function listLearnerNotices(learnerId: string): Promise<Result<NoticeWire[]>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/notices`);
}

export function getNotice(noticeId: string): Promise<Result<NoticeWire>> {
  return callCanonical(`/notices/${encodeURIComponent(noticeId)}`);
}

export function recordNoticeDelivery(
  noticeId: string,
  input: { state: "delivered" | "viewed" | "acknowledged" | "delivery_failed"; method?: string },
): Promise<Result<NoticeWire>> {
  return callCanonical(`/notices/${encodeURIComponent(noticeId)}/deliver`, { method: "POST", body: input });
}

/**
 * `code: "already_issued"` (409) on an already-issued notice; for a PWN
 * carrier a 409 also carries `details.issues: string[]` — the exact
 * `pwn-missing:*` codes blocking issuance, surfaced verbatim.
 */
export function issueNotice(noticeId: string): Promise<Result<NoticeWire>> {
  return callCanonical(`/notices/${encodeURIComponent(noticeId)}/issue`, { method: "POST" });
}

/* ------------------------------------ PWN ------------------------------------ */

export interface PwnOptionConsidered {
  option: string;
  rejectedReason: string;
}

/** `GET/POST/PATCH .../pwn` — raw `sped_prior_written_notices` row (notices.ts `toContractPwn`). */
export interface PwnWire {
  id: string;
  noticeId: string;
  learnerId: string;
  planId?: string | null;
  linkedVersionId?: string | null;
  linkedRecommendationId?: string | null;
  actionKind: "proposed" | "refused";
  actionDescription: string;
  explanation: string;
  evidenceReliedUpon: EvidenceRef[];
  proceduralSafeguardsStatement: string;
  assistanceResources: string[];
  optionsConsidered: PwnOptionConsidered[];
  otherRelevantFactors?: string | null;
  effectiveDate?: string | null;
  issuingAgency: string;
  language: string;
  narrativeText?: string | null;
  narrativeProvenance?: "ai_summary" | "team" | null;
  narrativeDraftedAt?: string | null;
  authorId: string;
  reviewerId?: string | null;
  reviewerCountersignedAt?: string | null;
}

export interface PwnFieldsInput {
  planId?: string;
  linkedVersionId?: string;
  linkedRecommendationId?: string;
  actionKind: "proposed" | "refused";
  actionDescription: string;
  explanation: string;
  evidenceReliedUpon?: EvidenceRef[];
  proceduralSafeguardsStatement?: string;
  assistanceResources?: string[];
  optionsConsidered?: PwnOptionConsidered[];
  otherRelevantFactors?: string;
  effectiveDate?: string;
  issuingAgency: string;
  language?: string;
}

/**
 * iep-svc has no `GET /api/iep/notices/:noticeId/pwn` lookup-by-carrier
 * route (only `GET /api/iep/pwn/:id` by the PWN's OWN id) and this create
 * call has no duplicate guard — calling it twice for the same notice
 * creates two ambiguous PWN rows. `PwnBuilder` therefore calls this AT MOST
 * ONCE per notice per browser (caching the returned id — see the component)
 * and never as a "does one already exist" probe.
 */
export function createPwn(noticeId: string, input: PwnFieldsInput): Promise<Result<PwnWire>> {
  return callCanonical(`/notices/${encodeURIComponent(noticeId)}/pwn`, { method: "POST", body: input });
}

export function getPwn(pwnId: string): Promise<Result<PwnWire>> {
  return callCanonical(`/pwn/${encodeURIComponent(pwnId)}`);
}

/** 409 with `code: "notice_already_issued"` once the carrying notice has issued — fields are frozen. */
export function updatePwn(pwnId: string, input: Partial<PwnFieldsInput>): Promise<Result<PwnWire>> {
  return callCanonical(`/pwn/${encodeURIComponent(pwnId)}`, { method: "PATCH", body: input });
}

/**
 * 409 with `issues: string[]` (`pwn-missing:*` codes) while any required
 * field is empty — the deterministic narrative is never partially drafted.
 */
export function draftPwnNarrative(pwnId: string): Promise<Result<PwnWire>> {
  return callCanonical(`/pwn/${encodeURIComponent(pwnId)}/narrative`, { method: "POST" });
}

/** 409 `code: "reviewer_equals_author"` if the caller wrote the PWN themselves. */
export function countersignPwn(pwnId: string): Promise<Result<PwnWire>> {
  return callCanonical(`/pwn/${encodeURIComponent(pwnId)}/countersign`, { method: "POST" });
}

/* ------------------------- Composed: learner overview --------------------- */

export interface CanonicalGoalOverview {
  id: string;
  statement: string;
  domain: string;
  progress: GoalProgressSnapshotWire | null;
}

export interface CanonicalLearnerOverview {
  learnerId: string;
  plan: CanonicalPlanWire;
  versions: CanonicalVersionSummaryWire[];
  /** The version this overview renders (plan's active version, or the newest version when none is active yet). */
  renderedVersion: null | {
    id: string;
    versionNumber: number;
    state: IepVersionState;
    reason: string;
    goals: CanonicalGoalOverview[];
    servicePrescriptions: CanonicalServicePrescriptionWire[];
  };
  signatureStatus: SignatureStatusWire | null;
  consents: ConsentWire[];
  meetings: MeetingSummaryWire[];
  /** Open recommendations awaiting a team decision — links to the Recommendation Review screen. */
  openRecommendations: RecommendationDetailWire[];
  /** Most recent notices (any type) — links to the PWN Builder for prior_written_notice carriers. */
  recentNotices: NoticeWire[];
  /** When this client-composed aggregate was assembled — NOT a server-authoritative timestamp. */
  assembledAt: string;
}

/**
 * Composes the Learner IEP overview from several canonical reads (iep-svc
 * ships no single learner-overview read-model route yet). Each sub-read
 * degrades independently and honestly: a failed sub-read leaves its slice
 * empty rather than failing the whole page, EXCEPT the plan lookup itself,
 * without which there is nothing to render.
 */
export async function getCanonicalLearnerOverview(learnerId: string): Promise<Result<CanonicalLearnerOverview>> {
  const plansResult = await listLearnerPlans(learnerId);
  if (plansResult.status !== "success") {
    return { status: "error", error: plansResult.error };
  }
  const plan = (plansResult.data ?? [])[0];
  if (!plan) {
    return {
      status: "error",
      error: {
        code: "IEP_CANONICAL_NO_PLAN",
        message: "No canonical IEP plan exists yet for this learner.",
        ref: "AIVO-IEP-CANONICAL-NO-PLAN",
      },
    };
  }

  const [versionsResult, consentsResult, meetingsResult, recommendationsResult, noticesResult] = await Promise.all([
    listPlanVersions(plan.id),
    listConsents(learnerId),
    listPlanMeetings(plan.id),
    listPlanRecommendations(plan.id),
    listLearnerNotices(learnerId),
  ]);
  const versions = versionsResult.status === "success" ? (versionsResult.data ?? []) : [];
  const consents = consentsResult.status === "success" ? (consentsResult.data ?? []) : [];
  const meetings = meetingsResult.status === "success" ? (meetingsResult.data ?? []) : [];
  const openRecommendations =
    recommendationsResult.status === "success"
      ? (recommendationsResult.data ?? []).filter((r) => r.state === "open" || r.state === "in_review")
      : [];
  const recentNotices = noticesResult.status === "success" ? (noticesResult.data ?? []).slice(0, 6) : [];

  const targetVersionId = plan.activeVersionId ?? versions[0]?.id ?? null;
  let renderedVersion: CanonicalLearnerOverview["renderedVersion"] = null;
  let signatureStatus: SignatureStatusWire | null = null;

  if (targetVersionId) {
    const versionResult = await getVersion(targetVersionId);
    if (versionResult.status === "success" && versionResult.data) {
      const v = versionResult.data;
      const goalsRaw = v.content?.goals ?? [];
      const progressResults = await Promise.all(goalsRaw.map((g) => getGoalProgress(g.id)));
      renderedVersion = {
        id: v.id,
        versionNumber: v.versionNumber,
        state: v.state,
        reason: v.reason,
        goals: goalsRaw.map((g, i) => ({
          id: g.id,
          statement: g.statement,
          domain: g.domain,
          progress: progressResults[i]?.status === "success" ? (progressResults[i]?.data ?? null) : null,
        })),
        servicePrescriptions: v.content?.servicePrescriptions ?? [],
      };
      const sigResult = await getSignatureStatus(targetVersionId);
      signatureStatus = sigResult.status === "success" ? (sigResult.data ?? null) : null;
    }
  }

  return {
    status: "success",
    data: {
      learnerId,
      plan,
      versions,
      renderedVersion,
      signatureStatus,
      consents,
      meetings,
      openRecommendations,
      recentNotices,
      assembledAt: new Date().toISOString(),
    },
  };
}

/* -------------------------- Family (parent) overview ----------------------- */

export type IepPlanStatus = "in_force" | "lapsed" | "scheduled_only" | "none_in_force" | "no_plan";

export interface ScheduledVersionSummaryWire {
  id: string;
  versionNumber: number;
  effectiveStart: string | null;
  effectiveEnd?: string | null;
  activatedAt?: string | null;
  contentHash8?: string;
}

export interface FamilyOverviewVersionWire {
  id: string;
  versionNumber: number;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  contentHash?: string | null;
  contentHash8?: string | null;
}

export interface FamilyOverviewGoalWire {
  id: string;
  statement: string;
  domain: string;
  /** Already worded server-side — never a bare number. */
  progress: string;
  snapshotAsOf?: string | null;
  latestObservationAt?: string | null;
  snapshotStale?: boolean;
}

export interface FamilyOverviewConsentWire {
  id: string;
  kind: ConsentKind;
  requestedAt: string;
}

export interface FamilyOverviewNoticeWire {
  id: string;
  noticeType: string;
  deliveryState: DeliveryState;
  issuedAt: string | null;
  canAcknowledgeReceipt?: boolean;
  acknowledgedByMeAt?: string | null;
}

/**
 * Positive release allowlist matching backend `family-release.ts`: families
 * may only ever see notices that have been issued (never unpublished drafts).
 */
export const FAMILY_RELEASED_NOTICE_STATES = new Set<string>([
  "issued",
  "delivered",
  "viewed",
  "acknowledged",
  "delivery_failed",
]);

export function isReleasedFamilyNotice(notice: { deliveryState: string; issuedAt: string | null }): boolean {
  return Boolean(notice.issuedAt) && FAMILY_RELEASED_NOTICE_STATES.has(notice.deliveryState);
}

export interface CanonicalFamilyOverview {
  hasSchoolPlan?: boolean;
  learnerId: string;
  /** Resolved from `learners.name`, tenant-scoped to the same authz boundary as the row — `null` renders honestly, never a placeholder name. */
  learnerName: string | null;
  /** Effective-version status from the shared backend selector. */
  planStatus?: IepPlanStatus;
  version: FamilyOverviewVersionWire | null;
  /** Upcoming activated version whose effectiveStart is in the future. Show as upcoming, never as current. */
  scheduledVersion?: ScheduledVersionSummaryWire | null;
  goals: FamilyOverviewGoalWire[];
  consentsPending: FamilyOverviewConsentWire[];
  notices: FamilyOverviewNoticeWire[];
  meetings: MeetingSummaryWire[];
}

export function acknowledgeFamilyNotice(learnerId: string, noticeId: string, noticeType: "procedural_safeguards" | "prior_written_notice") {
  return callCanonical<{ noticeId: string; noticeType: string; acknowledgedAt: string }>(
    `/family/${encodeURIComponent(learnerId)}/notices/${encodeURIComponent(noticeId)}/acknowledge`,
    { method: "POST", body: { noticeType } },
  );
}

export function getCanonicalFamilyOverview(learnerId: string): Promise<Result<CanonicalFamilyOverview>> {
  return callCanonical(`/family/${encodeURIComponent(learnerId)}/overview`);
}

export interface ParentPackageWire {
  generatedAt: string;
  learnerId: string;
  receiptId?: string;
  planStatus?: IepPlanStatus;
  activeVersion: (FamilyOverviewVersionWire & { contentHash?: string | null }) | null;
  scheduledVersion?: ScheduledVersionSummaryWire | null;
  goals: FamilyOverviewGoalWire[];
  accommodations?: { id: string; name?: string; description: string; contexts?: string[]; frequency?: string | null }[];
  notices?: FamilyOverviewNoticeWire[];
}

export function getParentPackage(learnerId: string): Promise<Result<ParentPackageWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/export/parent-package`);
}

/* ---------------------- Oversight read models (district/school/staff) ------ */

/**
 * District-aggregate small-cohort suppression rule
 * (`services/iep-svc/src/domain/read-models.ts` `suppressSmallCohort`): any
 * count in the open interval (0, 10) comes back as `count: null` with this
 * reason — never a real 1-9 figure that could re-identify a single learner.
 * A GENUINE zero (no suppression triggered) passes through as `count: 0`;
 * only the suppressed case gets `unavailableReason`. Callers must render the
 * reason word, never coerce a null count to 0 (05-states.md truthfulness
 * rule #1).
 */
export interface CohortCount {
  count: number | null;
  unavailableReason?: "suppressed_small_cohort";
}

/**
 * `GET /api/iep/district/:districtId/summary` — cohort-suppressed counts by
 * ADR 0010 lifecycle state plus compliance aggregates. Contains NO
 * learner identifiers anywhere (server-side projection, not client
 * filtering) — see `read-models.ts` `getIepDistrictSummary`.
 */
export interface DistrictSpedSummaryWire {
  districtId: string;
  byLifecycle: Record<string, CohortCount>;
  overdueAnnualReviews: CohortCount;
  reviewsDueIn30Days?: CohortCount;
  unsignedActiveVersions: CohortCount;
  consentsPending: CohortCount;
}

/**
 * District-scoped read; 403 when the caller's role fails
 * `requireDistrictScope` (district_admin / platform_admin only) — the caller
 * renders that as a named permission-denied state, never a blank or
 * zeroed-out dashboard.
 */
export function getDistrictSpedSummary(districtId: string): Promise<Result<DistrictSpedSummaryWire>> {
  return callCanonical(`/district/${encodeURIComponent(districtId)}/summary`);
}

export interface RecommendationPipelineStateRow {
  state: string;
  materiality: string;
  count: number | null;
  unavailableReason?: "suppressed_small_cohort";
}

export interface RecommendationDecisionLatencyRow {
  materiality: string;
  decidedCount: CohortCount;
  /** null whenever `decidedCount` is suppressed OR no decided cohort exists yet for this materiality — never a fabricated duration. */
  p50Hours: number | null;
  p90Hours: number | null;
  unavailableReason?: "suppressed_small_cohort";
}

/**
 * `GET /api/iep/district/:districtId/sped/recommendation-pipeline` — the
 * district command center's drilldown from coarse KPI tiles into
 * recommendation volume + decision-latency detail. Same cohort suppression
 * as the summary, applied independently to both the state/materiality
 * counts and the decided-cohort latency percentiles.
 */
export interface DistrictRecommendationPipelineWire {
  districtId: string;
  byStateMateriality: RecommendationPipelineStateRow[];
  decisionLatency: RecommendationDecisionLatencyRow[];
}

export function getDistrictRecommendationPipeline(districtId: string): Promise<Result<DistrictRecommendationPipelineWire>> {
  return callCanonical(`/district/${encodeURIComponent(districtId)}/sped/recommendation-pipeline`);
}

/**
 * `GET /api/iep/schools/:schoolId/sped/queues` — one row per school-workspace
 * queue. `count === null` means this service's schema genuinely cannot
 * answer the question scoped to one school (e.g. `transfers-pending` — see
 * `read-models.ts` `getIepSchoolSpedQueues`) — the reason is always present
 * alongside a null count and must be rendered verbatim, never as 0.
 */
export interface SchoolSpedQueueRow {
  key: string;
  count: number | null;
  unavailableReason?: string;
}

export function getSchoolSpedQueues(schoolId: string): Promise<Result<SchoolSpedQueueRow[]>> {
  return callCanonical(`/schools/${encodeURIComponent(schoolId)}/sped/queues`);
}

/** One open IDEA-timeline deadline (`domain/compliance/timeline.ts` `OpenDeadline`). */
export interface OpenDeadlineWire {
  ruleId: string;
  layer: "federal_baseline" | "state_required" | "district_policy" | "recommended_practice";
  description: string;
  startedByEventId: string;
  startedAt: string;
  dueDate: string;
  severity: "blocking" | "required" | "advisory";
  daysRemaining: number;
  overdue: boolean;
}

export interface SatisfiedDeadlineWire {
  ruleId: string;
  startedByEventId: string;
  satisfiedByEventId: string;
  dueDate: string;
  satisfiedAt: string;
  onTime: boolean;
}

/** `GET /api/iep/learners/:learnerId/timeline` — the pure timeline engine evaluated over one learner's IDEA event log. */
export interface LearnerTimelineWire {
  learnerId: string;
  asOf: string;
  open: OpenDeadlineWire[];
  satisfied: SatisfiedDeadlineWire[];
}

export function getLearnerTimeline(learnerId: string, opts?: { asOf?: string }): Promise<Result<LearnerTimelineWire>> {
  const qs = opts?.asOf ? `?asOf=${encodeURIComponent(opts.asOf)}` : "";
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/timeline${qs}`);
}

/**
 * `GET /api/iep/staff/me/caseload` — the SIGNED-IN case manager's own active
 * `sped_team_memberships` (role `case_manager`). School-/district-wide
 * enumeration lives at `getSchoolSpedCaseload` below — callers must not
 * present THIS list as anything broader than "your own caseload".
 * `learnerName` is resolved server-side (`resolveLearnerNames`,
 * tenant-scoped to the same authz boundary as the row) and is `null` only
 * for a genuine data-integrity gap — never a fabricated placeholder; render
 * the localized "name unavailable" fallback in that case.
 */
export interface StaffCaseloadRowWire {
  learnerId: string;
  learnerName: string | null;
  planId: string;
  lifecycleState: string;
  nextDeadline: OpenDeadlineWire | null;
  openTaskCount: number;
  latestReportStatus: "none" | "drafted" | "released" | string;
}

export function getStaffCaseload(): Promise<Result<StaffCaseloadRowWire[]>> {
  return callCanonical(`/staff/me/caseload`);
}

/**
 * `GET /api/iep/staff/me/caseload-actions` — the case-manager command
 * center's next-required-action list, flattened from the same caseload:
 * open timeline deadlines, pending consents, missing required signatures on
 * the active version, and open recommendation decisions. Pre-sorted by
 * `dueAt` (nulls last) server-side. Deliberately carries no aggregate
 * risk/priority score — each condition is its own row with its own
 * `kind`/`severity`, never blended into one number (handoff acceptance
 * rule). `learnerName` is resolved the same way as `StaffCaseloadRowWire`'s.
 */
export interface StaffCaseloadActionWire {
  learnerId: string;
  learnerName: string | null;
  planId: string;
  kind: "deadline" | "consent" | "signature" | "decision";
  description: string;
  dueAt: string | null;
  severity: "blocking" | "required" | "advisory";
}

export function getStaffCaseloadActions(): Promise<Result<StaffCaseloadActionWire[]>> {
  return callCanonical(`/staff/me/caseload-actions`);
}

/**
 * `GET /api/iep/schools/:schoolId/sped/caseload` — school-WIDE SPED caseload
 * enumeration: every learner at the school with an IEP plan, one row each.
 * Distinct from `getStaffCaseload` above (the signed-in case manager's own
 * list only) — this is the admin-facing roster `SchoolSpedWorkspaceCanonical`
 * renders. SPED_LEAD/SCHOOL_ADMIN need a verified school assignment;
 * DISTRICT_ADMIN/PLATFORM_ADMIN need an audited support reason
 * (`requireSchoolCaseloadScope`). Paginated (`limit`/`offset`, server caps
 * `limit` at 200) — `total` may exceed the returned `rows.length`.
 */
export interface SchoolCaseloadActiveVersionWire {
  id: string;
  effectiveStart: string | null;
  effectiveEnd: string | null;
}
export interface SchoolCaseloadOpenItemsWire {
  pendingConsents: number;
  unsignedRequiredSignatures: number;
  overdueDeadlines: number;
}
export interface SchoolCaseloadRowWire {
  learnerId: string;
  learnerName: string | null;
  planId: string;
  caseManager: { personId: string } | null;
  caseManagerUnavailableReason: string | null;
  lifecycleState: string;
  activeVersion: SchoolCaseloadActiveVersionWire | null;
  openItems: SchoolCaseloadOpenItemsWire;
  evidenceGapCount: number;
}
export interface SchoolCaseloadWire {
  schoolId: string;
  rows: SchoolCaseloadRowWire[];
  limit: number;
  offset: number;
  total: number;
}

export function getSchoolSpedCaseload(
  schoolId: string,
  opts?: { limit?: number; offset?: number; supportReason?: string },
): Promise<Result<SchoolCaseloadWire>> {
  const params = new URLSearchParams();
  if (opts?.limit != null) params.set("limit", String(opts.limit));
  if (opts?.offset != null) params.set("offset", String(opts.offset));
  const qs = params.toString();
  return callCanonical(`/schools/${encodeURIComponent(schoolId)}/sped/caseload${qs ? `?${qs}` : ""}`, {
    supportReason: opts?.supportReason,
  });
}

/** One goal's evidence status (`read-models.ts` `getIepEvidenceReadiness`). */
export interface EvidenceReadinessGoalWire {
  goalId: string;
  statement: string;
  measurementPlan: { id: string; minimumObservations: number; cadence: { period: string; perPeriod: number } } | null;
  observations: { state: "ok" | "missing"; count: number | null; minimumRequired: number | null; reason?: string };
  freshness: { state: "ok" | "missing" | "stale"; latestObservedAt: string | null; reason?: string };
  excluded: { count: number };
}

/** `GET /api/iep/learners/:learnerId/evidence-readiness` — per-goal + per-requirement evidence status for a learner's active version. */
export interface EvidenceReadinessWire {
  learnerId: string;
  planId: string;
  versionId: string | null;
  goals: EvidenceReadinessGoalWire[];
  unlinkedEvidence: { count: number | null; unavailableReason?: string };
  evidenceSnapshot: { id: string; hash: string } | null;
  sourceDocuments: { state: string; count: number | null; unavailableReason?: string };
}

export function getEvidenceReadiness(learnerId: string): Promise<Result<EvidenceReadinessWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/evidence-readiness`);
}

/* ----------------------------- Provider workspace --------------------------- */

/** `sped_service_prescriptions` row — one prescribed service line a provider is assigned to. */
export interface ServicePrescriptionWire {
  id: string;
  tenantId: string;
  learnerId: string;
  planId: string;
  versionId: string;
  appliesFromScheduledVersion?: boolean;
  serviceType: string;
  category: "special_education" | "related_service" | "supplementary" | string;
  providerRole: string;
  providerId: string | null;
  frequencyCount: number;
  frequencyPeriod: "daily" | "weekly" | "biweekly" | "monthly" | string;
  sessionMinutes: number;
  location: string;
  groupSize: "individual" | "small_group" | "class" | string;
  startDate: string;
  endDate: string;
  goalIds: string[];
}

/** `sped_service_deliveries` row — one logged (or missed) session. */
export interface ServiceDeliveryWire {
  id: string;
  tenantId: string;
  learnerId: string;
  planId: string;
  versionId: string;
  servicePrescriptionId: string;
  providerId: string;
  supervisorId: string | null;
  scheduledFor: string;
  outcome: ServiceSessionOutcome;
  deliveredMinutes: number;
  learnerAttended: boolean;
  providerAttended: boolean;
  cancellationReason: string | null;
  makeupRequired: boolean;
  makeupOfDeliveryId: string | null;
  note: string | null;
  goalIds: string[];
  sourceEventId: string;
  createdAt: string;
}

/**
 * `GET /api/iep/providers/me/services` (`read-models.ts`) — the provider's
 * OWN prescriptions (every learner they're assigned to, tenant-wide, not
 * just one week), this week's sessions (`week` defaults to now), and the
 * make-up ledger (every delivery still owed a make-up session). No fee
 * schedule field exists anywhere on this wire shape — Provider Workspace
 * never renders a billing amount because none is ever sent.
 */
export interface ProviderServicesWire {
  prescriptions: ServicePrescriptionWire[];
  sessions: ServiceDeliveryWire[];
  makeupLedger: ServiceDeliveryWire[];
}

export function getProviderServices(opts?: { week?: string }): Promise<Result<ProviderServicesWire>> {
  const qs = opts?.week ? `?week=${encodeURIComponent(opts.week)}` : "";
  return callCanonical(`/providers/me/services${qs}`);
}

/**
 * `GET /api/iep/learners/:learnerId/service-deliveries` — staff full ledger;
 * a provider viewing a learner they're assigned to sees their own sessions
 * (`service-deliveries.ts`'s `requireStaffOnLearner`, which the provider's
 * `service_provider` relationship on their own prescription satisfies).
 */
export function listLearnerServiceDeliveries(
  learnerId: string,
  opts?: { servicePrescriptionId?: string },
): Promise<Result<ServiceDeliveryWire[]>> {
  const qs = opts?.servicePrescriptionId ? `?servicePrescriptionId=${encodeURIComponent(opts.servicePrescriptionId)}` : "";
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/service-deliveries${qs}`);
}

export interface LogServiceDeliveryInput {
  servicePrescriptionId: string;
  scheduledFor: string;
  outcome: ServiceSessionOutcome;
  deliveredMinutes?: number;
  learnerAttended: boolean;
  providerAttended: boolean;
  cancellationReason?: string;
  /**
   * Advisory only — a `missed_provider_cancelled` outcome ALWAYS forces a
   * make-up obligation server-side (`service-deliveries.ts`) regardless of
   * what this carries; never read this field back as the source of truth.
   */
  makeupRequired?: boolean;
  makeupOfDeliveryId?: string;
  note?: string;
  goalIds?: string[];
  /** Client-generated idempotency key — required by the wire contract. */
  sourceEventId: string;
}

/** `POST /api/iep/service-deliveries` — logs one session; idempotent on `sourceEventId`. */
export function logServiceDelivery(input: LogServiceDeliveryInput): Promise<Result<ServiceDeliveryWire>> {
  return callCanonical(`/service-deliveries`, { method: "POST", body: input });
}

/* ------------------------------- Migration ----------------------------------- */

export interface MigrationConflictWire {
  id: string;
  runId: string;
  kind: MigrationConflictKind | string;
  sourceTable: string | null;
  sourceId: string | null;
  description: string;
  detail: Record<string, unknown>;
  state: "open" | "resolved";
  resolution: string | null;
  resolvedReason: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface MigrationTalliesWire {
  inventoried: number;
  mapped: number;
  imported: number;
  rejected: number;
  conflicts: number;
  reconciled: number;
}

export interface MigrationRunWire {
  id: string;
  tenantId: string;
  districtId: string | null;
  sourceSystem: string;
  state: MigrationRunState | string;
  dryRun: boolean;
  sourceFiles: { name?: string; digest?: string; [key: string]: unknown }[];
  tallies: MigrationTalliesWire;
  appliedAt: string | null;
  signedBy: string | null;
  signedAt: string | null;
  rollbackRef: string | null;
  rolledBackAt: string | null;
  rolledBackReason: string | null;
  createdAt: string;
}

export interface MigrationRunDetailWire extends MigrationRunWire {
  conflicts: MigrationConflictWire[];
}

export function listMigrationRuns(): Promise<Result<MigrationRunWire[]>> {
  return callCanonical(`/migration/runs`);
}

export function getMigrationRun(runId: string): Promise<Result<MigrationRunDetailWire>> {
  return callCanonical(`/migration/runs/${encodeURIComponent(runId)}`);
}

/**
 * Records a chosen resolution + the reason a human gave — never a silent
 * auto-pick (`migration.ts` `resolveIepMigrationConflict`).
 */
export function resolveMigrationConflict(
  runId: string,
  conflictId: string,
  resolution: string,
  reason: string,
): Promise<Result<MigrationConflictWire>> {
  return callCanonical(`/migration/runs/${encodeURIComponent(runId)}/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
    method: "POST",
    body: { resolution, reason },
  });
}

export interface MigrationIdMapping {
  sourceTable: string;
  sourceId: string;
  canonicalTable: string;
  canonicalId: string;
  sourceDigest?: string;
}

/**
 * Apply gate: iep-svc 409s unless zero open conflicts, a dry run has
 * passed, AND the caller is an authenticated human district admin — a
 * service account or AI actor is rejected outright
 * (`domain/migration.ts` `isDistrictAdminActor`). `signedByName` is the
 * typed human signature this action records on the receipt.
 */
export function applyMigrationRun(
  runId: string,
  signedByName: string,
  idMappings?: MigrationIdMapping[],
): Promise<Result<{ run: MigrationRunWire; receipt: Record<string, unknown> }>> {
  return callCanonical(`/migration/runs/${encodeURIComponent(runId)}/apply`, {
    method: "POST",
    body: { signedByName, ...(idMappings ? { idMappings } : {}) },
  });
}

export function rollbackMigrationRun(
  runId: string,
  reason: string,
): Promise<Result<{ run: MigrationRunWire; receipt: Record<string, unknown> }>> {
  return callCanonical(`/migration/runs/${encodeURIComponent(runId)}/rollback`, { method: "POST", body: { reason } });
}

/* --------------------------- Compliance packs -------------------------------- */

export interface CompliancePackWire {
  id: string;
  tenantId: string;
  jurisdiction: string;
  layer: "federal_baseline" | "state_required" | "district_policy" | "recommended_practice" | string;
  name: string;
  version: string;
  state: CompliancePackState | string;
  sourceAuthority: string;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  timelineRules: unknown[];
  requiredSections: unknown[];
  transitionAgeDefault: number | null;
  approvedBy: string | null;
  approvedAt: string | null;
  legalReview: {
    approverName: string;
    approverRole: string;
    approvedAt: string;
    sourceDocuments: string[];
    effectiveStart: string;
    effectiveEnd?: string;
    limitations: string;
  } | null;
  createdAt: string;
}

export function listCompliancePacks(opts?: {
  jurisdiction?: string;
  layer?: string;
  state?: string;
}): Promise<Result<CompliancePackWire[]>> {
  const params = new URLSearchParams();
  if (opts?.jurisdiction) params.set("jurisdiction", opts.jurisdiction);
  if (opts?.layer) params.set("layer", opts.layer);
  if (opts?.state) params.set("state", opts.state);
  const qs = params.toString();
  return callCanonical(`/compliance-packs${qs ? `?${qs}` : ""}`);
}

export function getCompliancePack(id: string): Promise<Result<CompliancePackWire>> {
  return callCanonical(`/compliance-packs/${encodeURIComponent(id)}`);
}

export interface ApproveCompliancePackInput {
  approverName: string;
  approverRole: string;
  sourceDocuments: string[];
  effectivePeriod: { start: string; end?: string };
  limitations: string;
}

/**
 * Legal-review gate: draft -> legal_review -> approved. iep-svc requires an
 * authenticated human holding DISTRICT_ADMIN + `compliance:manage` — a
 * service token or AI actor is rejected server-side
 * (`compliance-packs.ts` `requireComplianceAuthority`). `approverName` is
 * TYPED by the human in this form, never pre-filled from the session.
 */
export function approveCompliancePack(
  id: string,
  input: ApproveCompliancePackInput,
): Promise<Result<CompliancePackWire>> {
  return callCanonical(`/compliance-packs/${encodeURIComponent(id)}/approve`, { method: "POST", body: input });
}

/* ---------------- Implementation loop (design handoff 2026-09, S12/S13) ---- */

export type ResponsibilityState = "pending_ack" | "acknowledged" | "reassigned" | "superseded" | "blocked" | string;
export type ResponsibilitySubjectKind =
  | "accommodation"
  | "modification"
  | "supplementary_aid"
  | "assistive_technology"
  | "service_prescription"
  | "goal_measure"
  | "behavior_support"
  | "transportation"
  | string;

export interface ResponsibilityWire {
  id: string;
  versionId?: string;
  appliesFromScheduledVersion?: boolean;
  subjectKind: ResponsibilitySubjectKind;
  subjectId: string;
  subjectSummary: string;
  classContext: string | null;
  state: ResponsibilityState;
  acknowledgedAt: string | null;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  assignedAt: string;
  assignedBy?: string | null;
  revision: number;
}

export interface ActiveVersionSummaryWire {
  id: string;
  versionNumber: number;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  activatedAt: string | null;
  contentHash8: string;
}

export interface CaseManagerContactWire {
  personId: string;
  name: string | null;
}

export interface UpcomingMeetingWire {
  id: string;
  meetingType: string;
  agreedTime: string | null;
  status: string;
}

export interface TeacherImplementationLearnerWire {
  learnerId: string;
  learnerName: string | null;
  planId: string;
  activeVersion: ActiveVersionSummaryWire;
  scheduledVersion?: ActiveVersionSummaryWire | null;
  planStatus?: IepPlanStatus;
  caseManager: CaseManagerContactWire | null;
  upcomingMeeting: UpcomingMeetingWire | null;
  accommodationCount: number;
  responsibilities: ResponsibilityWire[];
  pendingAcknowledgmentCount: number;
  assignedMeasureCount: number;
  openBlockers: { id: string; state: string }[];
}

export interface TeacherImplementationInboxWire {
  generatedAt: string;
  rosterLearnerCount: number;
  learners: TeacherImplementationLearnerWire[];
}

/** The classroom-teacher priority inbox — every rostered learner with an ACTIVE version, this person's duties only. */
export function getTeacherImplementation(): Promise<Result<TeacherImplementationInboxWire>> {
  return callCanonical(`/teachers/me/implementation`);
}

export interface AccommodationCardWire {
  id: string;
  versionId?: string;
  name: string;
  description: string;
  contexts: string[];
  frequency: string | null;
  settings: string[];
  responsibilityId: string | null;
  responsibilityState: ResponsibilityState | null;
  acknowledgedAt: string | null;
}

export interface AssignedMeasureWire {
  goalId: string;
  statement: string;
  domain: string;
  measurementPlan: {
    id: string;
    planVersion: number;
    metricType: string;
    unit: string;
    cadencePeriod: string;
    cadencePerPeriod: number;
    minimumObservations: number;
  } | null;
  responsibilityId: string;
  responsibilityState: ResponsibilityState;
  lastObservationByMe: { id: string; observedAt: string; valueRaw: number; corrected: boolean } | null;
}

export interface ImplementationBlockerWire {
  id: string;
  responsibilityId: string;
  state: "open" | "responded" | "resolved" | string;
  urgency: string;
  reasonCode: string;
  createdAt: string;
  respondedAt: string | null;
  resolvedAt: string | null;
  response: string | null;
}

export interface TeacherLearnerImplementationWire {
  generatedAt: string;
  learnerId: string;
  learnerName: string | null;
  /** `active` or `no_active_version` (draft only / superseded / no plan). */
  state: "active" | "no_active_version" | string;
  planId?: string;
  planStatus?: IepPlanStatus;
  activeVersion: ActiveVersionSummaryWire | null;
  scheduledVersion?: ActiveVersionSummaryWire | null;
  caseManager?: CaseManagerContactWire | null;
  upcomingMeeting?: UpcomingMeetingWire | null;
  accommodations?: AccommodationCardWire[];
  scheduledAccommodations?: AccommodationCardWire[];
  responsibilities?: ResponsibilityWire[];
  measures?: AssignedMeasureWire[];
  blockers?: ImplementationBlockerWire[];
}

/** One learner's active-version implementation view in THIS teacher's class context. */
export function getTeacherImplementationLearner(learnerId: string): Promise<Result<TeacherLearnerImplementationWire>> {
  return callCanonical(`/teachers/me/implementation/${encodeURIComponent(learnerId)}`);
}

export interface LearnerImplementationWire {
  learnerId?: string;
  planStatus?: IepPlanStatus;
  version: ActiveVersionSummaryWire | null;
  scheduledVersion: ActiveVersionSummaryWire | null;
  responsibilities: (ResponsibilityWire & { personId: string; staffRole?: string | null })[];
  goals: { id: string; domain: string; statement: string; versionId?: string }[];
  accommodations: {
    id: string;
    versionId?: string;
    name?: string;
    description: string;
    contexts?: string[];
    frequency?: string | null;
    supportTokens?: string[];
    unmapped?: boolean;
    confirmationStatus?: "confirmed" | "declined" | "pending" | null;
    confirmedAt?: string | null;
    reviewedBy?: string | null;
    reviewedAt?: string | null;
    agentReviewedAt?: string | null;
    agentBatch?: string | null;
  }[];
  /** DV7: accommodation wordings that do not map to an automatic support token. */
  unmappedAccommodations?: string[];
}

/** Case-manager / staff tenant-scoped learner implementation view (in-force + scheduled versions and live duties). */
export function getLearnerImplementation(
  learnerId: string,
  opts?: { supportReason?: string },
): Promise<Result<LearnerImplementationWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/implementation`, {
    supportReason: opts?.supportReason,
  });
}

export type AccommodationConfirmationSource = "iep" | "section_504" | "parent";
export type AccommodationConfirmationDecision = "confirmed" | "declined";
export type AccommodationConfirmationStatus = "confirmed" | "declined" | "pending";

export interface AccommodationConfirmationWire {
  confirmationStatus: AccommodationConfirmationStatus;
  confirmedAt: string | null;
  reviewedAt: string | null;
  agentReviewedAt: string | null;
}

export interface AccommodationConfirmationQuery {
  source: AccommodationConfirmationSource;
  planId?: string;
  accommodationText: string;
  supportToken: string;
  mappingId?: string;
}

/** DB-19 / 0495: Read the live confirmation decision for one accommodation-to-support mapping. */
export function getAccommodationConfirmation(
  learnerId: string,
  query: AccommodationConfirmationQuery,
): Promise<Result<AccommodationConfirmationWire>> {
  const params = new URLSearchParams({
    source: query.source,
    accommodationText: query.accommodationText,
    supportToken: query.supportToken,
  });
  if (query.planId) params.set("planId", query.planId);
  if (query.mappingId) params.set("mappingId", query.mappingId);
  return callCanonical(
    `/learners/${encodeURIComponent(learnerId)}/accommodation-confirmations?${params.toString()}`,
  );
}

/** DB-19 / 0495: Case manager (IEP/504) or parent confirms or declines an automated lesson support. */
export function setAccommodationConfirmation(
  learnerId: string,
  input: AccommodationConfirmationQuery & { decision: AccommodationConfirmationDecision },
): Promise<Result<AccommodationConfirmationWire>> {
  const body: Record<string, string> = {
    source: input.source,
    accommodationText: input.accommodationText.trim(),
    supportToken: input.supportToken,
    decision: input.decision,
  };
  if (input.planId) body.planId = input.planId;
  if (input.mappingId) body.mappingId = input.mappingId;
  return callCanonical(
    `/learners/${encodeURIComponent(learnerId)}/accommodation-confirmations`,
    { method: "PUT", body },
  );
}

export function reassignResponsibility(
  responsibilityId: string,
  input: { personId: string; staffRole?: string; reason?: string; idempotencyKey?: string },
): Promise<Result<AssignResponsibilityWire>> {
  return callCanonical(`/responsibilities/${encodeURIComponent(responsibilityId)}/reassign`, {
    method: "POST",
    body: input,
  });
}

export function respondToBlocker(
  blockerId: string,
  input: { response: string; resolve?: boolean; idempotencyKey?: string },
): Promise<Result<{ blocker: ImplementationBlockerWire; idempotent?: boolean }>> {
  return callCanonical(`/blockers/${encodeURIComponent(blockerId)}/respond`, {
    method: "POST",
    body: input,
  });
}

export interface AcknowledgeReceiptWire {
  responsibility: ResponsibilityWire & { personId: string };
  idempotent: boolean;
  receipt: {
    id: string;
    actorId: string;
    authorityBasis: string | null;
    policyVersion: string;
    at: string;
    acknowledgedAt: string | null;
    /** The exact receipt-not-consent statement — render verbatim. */
    statement: string;
  };
}

/**
 * Acknowledge RECEIPT of one's own responsibility. Idempotent: a retry
 * returns the same receipt. The server refuses anyone but the assignee and
 * refuses drafts / superseded versions with a 409 code.
 */
export function acknowledgeResponsibility(responsibilityId: string, note?: string): Promise<Result<AcknowledgeReceiptWire>> {
  return callCanonical(`/responsibilities/${encodeURIComponent(responsibilityId)}/acknowledge`, {
    method: "POST",
    body: note ? { note } : {},
  });
}

export interface RaiseBlockerInput {
  reasonCode: "scheduling" | "staffing" | "materials" | "training" | "conflict" | "safety" | "other";
  reason: string;
  urgency: "today" | "this_week" | "next_review";
  contextCode?: "classroom" | "testing" | "transition" | "related_service" | "other";
  classContext?: string;
  temporaryMitigation?: string;
  idempotencyKey?: string;
}

export interface BlockerReceiptWire {
  blocker: ImplementationBlockerWire & { notifiedCaseManagerId: string | null };
  idempotent: boolean;
  receipt: { id: string; at: string; notifiedCaseManagerId: string | null; statement: string };
}

/** "I can't implement this" — notifies the case manager, yields a receipt, never pauses the plan. */
export function raiseImplementationBlocker(responsibilityId: string, input: RaiseBlockerInput): Promise<Result<BlockerReceiptWire>> {
  return callCanonical(`/responsibilities/${encodeURIComponent(responsibilityId)}/blockers`, { method: "POST", body: input });
}

export interface AssignResponsibilityInput {
  personId: string;
  staffRole: string;
  subjectKind: ResponsibilitySubjectKind;
  subjectId: string;
  subjectSummary?: string;
  classContext?: string;
  effectiveStart?: string;
  effectiveEnd?: string;
  idempotencyKey?: string;
}

export interface AssignResponsibilityWire {
  responsibility: ResponsibilityWire & { personId: string; versionId: string };
  idempotent: boolean;
  receipt: { id: string; actorId: string; authorityBasis: string | null; policyVersion: string; at: string };
}

/** Case manager assigns one implementer to one item on a version (idempotent on `idempotencyKey`). */
export function assignResponsibility(versionId: string, input: AssignResponsibilityInput): Promise<Result<AssignResponsibilityWire>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/responsibilities`, { method: "POST", body: input });
}

export function listVersionResponsibilities(versionId: string): Promise<Result<(ResponsibilityWire & { personId: string })[]>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/responsibilities`);
}

/* ------------------ Case-manager assignment (design handoff S5) ----------- */

export interface CaseManagerMembershipWire {
  id: string;
  planId: string;
  personId: string;
  role: "case_manager" | string;
  state: "active" | "revoked" | "expired" | string;
  effectiveAt: string | null;
  createdAt: string;
}

export interface CaseManagerAssignmentWire {
  membership: CaseManagerMembershipWire;
  plan: { id: string; lifecycleState: string };
  createdPlan: boolean;
  supersededMembershipIds: string[];
  receipt: { id: string; actorId: string; authorityBasis: string | null; policyVersion: string; at: string };
}

/**
 * School-scoped oversight names (or replaces) the learner's case manager —
 * `team.bootstrap_case_manager`. Creates the plan head when none is open,
 * supersedes the prior holder, effective-dated, idempotent for the current
 * holder (200). Server-authorized: only a SPED lead / school admin with a
 * DURABLE assignment on the learner's school ever succeeds.
 */
export function assignCaseManager(
  learnerId: string,
  input: { personId: string; effectiveAt?: string; reason?: string; planId?: string; planType?: CanonicalPlanType },
): Promise<Result<CaseManagerAssignmentWire>> {
  const { planType, ...rest } = input;
  const body = planType && planType !== "iep" ? { ...rest, planType } : rest;
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/case-manager`, { method: "POST", body });
}

export interface CaseManagerStateWire {
  planId: string | null;
  current: CaseManagerMembershipWire | null;
  history: CaseManagerMembershipWire[];
}

export function getCaseManager(learnerId: string): Promise<Result<CaseManagerStateWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/case-manager`);
}

/* ------------------------------------------------------------------ */
/* B06 family requests                                                 */
/* ------------------------------------------------------------------ */

export type FamilyRequestTopic = "goal" | "support" | "service" | "child" | "meeting" | "other";
export type FamilyRequestState = "submitted" | "acknowledged" | "in_review" | "responded" | "closed" | "withdrawn";

export interface FamilyRequestWire {
  id: string;
  reference: string;
  learnerId: string;
  planId: string | null;
  versionId: string | null;
  topic: FamilyRequestTopic;
  concern: string;
  evidence: string;
  state: FamilyRequestState;
  /** Optimistic-concurrency counter; every mutation sends it as `expectedVersion`. */
  version: number;
  requesterRelationship: string;
  requesterPersonId?: string;
  routedToPersonId?: string | null;
  routed: boolean;
  acknowledgedAt: string | null;
  respondedAt: string | null;
  withdrawnAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FamilyRequestEventWire {
  seq: number;
  kind: string;
  actorSide: "family" | "staff";
  body: string | null;
  fromState: string | null;
  toState: string | null;
  createdAt: string;
}

export interface FamilyRequestDetailWire {
  sharedIngestionId?: string;
  request: FamilyRequestWire;
  history: FamilyRequestEventWire[];
  replayed?: boolean;
}

export interface CreateFamilyRequestInput {
  clientRequestId: string;
  topic: FamilyRequestTopic;
  concern: string;
  evidence?: string;
  versionId?: string;
}

export const OPEN_FAMILY_REQUEST_STATES: readonly FamilyRequestState[] = ["submitted", "acknowledged", "in_review", "responded"];

export function isOpenFamilyRequestState(state: string): boolean {
  return (OPEN_FAMILY_REQUEST_STATES as readonly string[]).includes(state);
}

export function createFamilyRequest(learnerId: string, input: CreateFamilyRequestInput): Promise<Result<FamilyRequestDetailWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/family-requests`, { method: "POST", body: input });
}

export function listFamilyRequests(learnerId: string): Promise<Result<{ requests: FamilyRequestWire[] }>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/family-requests`);
}

export function listFamilyRequestQueue(): Promise<Result<{ requests: FamilyRequestWire[] }>> {
  return callCanonical(`/family-requests/queue`);
}

export function getFamilyRequest(requestId: string): Promise<Result<FamilyRequestDetailWire>> {
  return callCanonical(`/family-requests/${encodeURIComponent(requestId)}`);
}

export type FamilyRequestAction = "amend" | "reply" | "withdraw" | "acknowledge" | "start-review" | "respond" | "close";

export interface FamilyRequestTransitionInput {
  expectedVersion: number;
  clientRequestId?: string;
  concern?: string;
  evidence?: string;
  body?: string;
  reason?: string;
}

export function transitionFamilyRequest(
  requestId: string,
  action: FamilyRequestAction,
  input: FamilyRequestTransitionInput,
): Promise<Result<FamilyRequestDetailWire>> {
  return callCanonical(`/family-requests/${encodeURIComponent(requestId)}/${action}`, { method: "POST", body: input });
}

/** Stable idempotency key for one logical write (server pattern `^[A-Za-z0-9._:-]{8,100}$`). */
export function newClientRequestId(prefix = "fr"): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${rand}`;
}

/* ------------------------ Provider contributions ------------------------- */

export type ProviderContributionKind = "present_levels" | "goal_input" | "service_recommendation" | "progress_note";
export const PROVIDER_CONTRIBUTION_KINDS: readonly ProviderContributionKind[] = ["present_levels", "goal_input", "service_recommendation", "progress_note"];
export type ProviderContributionState = "draft" | "submitted" | "incorporated" | "declined";

export interface ProviderContributionWire {
  id: string;
  learnerId: string;
  taskRequestId: string | null;
  kind: ProviderContributionKind;
  body: string;
  state: ProviderContributionState;
  /** Send back as `expectedVersion` on the next edit or submit. */
  version: number;
  submittedAt: string | null;
}

export function listProviderContributions(
  learnerId: string,
  taskRequestId?: string,
): Promise<Result<{ contributions: ProviderContributionWire[] }>> {
  const query = taskRequestId ? `?taskRequestId=${encodeURIComponent(taskRequestId)}` : "";
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/provider-contributions${query}`);
}

export function createProviderContribution(
  learnerId: string,
  input: { clientRequestId: string; taskRequestId?: string; kind: ProviderContributionKind; body: string },
): Promise<Result<{ contribution: ProviderContributionWire; idempotent: boolean }>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/provider-contributions`, { method: "POST", body: input });
}

export function updateProviderContribution(
  contributionId: string,
  input: { expectedVersion: number; body?: string; kind?: ProviderContributionKind },
): Promise<Result<{ contribution: ProviderContributionWire }>> {
  return callCanonical(`/provider-contributions/${encodeURIComponent(contributionId)}`, { method: "PATCH", body: input });
}

/** Submitting completes the linked task request server-side — never call the task-request complete route for it. */
export function submitProviderContribution(
  contributionId: string,
  input: { expectedVersion: number; clientRequestId: string },
): Promise<Result<{ contribution: ProviderContributionWire; idempotent: boolean; taskRequest: { id: string; completed: boolean } | null }>> {
  return callCanonical(`/provider-contributions/${encodeURIComponent(contributionId)}/submit`, { method: "POST", body: input });
}

/** The current row carried by a `409 stale_version` / `illegal_transition` refusal, when present. */
export function contributionFromConflict(error: { details?: unknown } | undefined): ProviderContributionWire | null {
  const c = (error?.details as { contribution?: ProviderContributionWire } | undefined)?.contribution;
  return c && typeof c.id === "string" && typeof c.version === "number" ? c : null;
}

/* ------------------------- IEP progress reports ------------------------- */

export interface StaffProgressReportWire {
  id: string;
  planId: string;
  learnerId: string;
  reportingPeriodLabel: string;
  goals: Array<{ goalId: string; narrative: string }>;
  contentHash: string;
  releasedAt: string | null;
}

interface DraftProgressReportInput {
  reportingPeriod: { start: string; end: string; label: string };
  goals: Array<{ goalId: string; narrative: string }>;
  language: string;
}

export function listStaffProgressReports(planId: string): Promise<Result<StaffProgressReportWire[]>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/progress-reports`);
}

export function draftStaffProgressReport(
  planId: string,
  input: DraftProgressReportInput,
): Promise<Result<StaffProgressReportWire>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/progress-reports`, { method: "POST", body: input });
}

export function releaseStaffProgressReport(reportId: string): Promise<Result<StaffProgressReportWire>> {
  return callCanonical(`/progress-reports/${encodeURIComponent(reportId)}/release`, {
    method: "POST",
    body: { deliveryMethod: "portal" },
    idempotencyKey: `pr-release-${reportId}`,
  });
}

export interface FamilyProgressReportDeliveryWire {
  state: string;
  method?: string | null;
  deliveredAt?: string | null;
  viewedAt?: string | null;
  acknowledgedAt?: string | null;
}

export interface FamilyProgressReportSummaryWire {
  id: string;
  periodLabel: string;
  reportingPeriod?: string | null;
  releasedAt: string | null;
  deliveryState: string;
  delivery?: FamilyProgressReportDeliveryWire | null;
  /** The exact content an acknowledgement is a receipt for. */
  contentHash: string;
  viewedAt?: string | null;
  acknowledgedAt: string | null;
  goalCount: number;
}

export interface FamilyProgressReportDetailWire {
  id: string;
  periodLabel?: string;
  reportingPeriod?: string | { start: string; end: string; label: string } | null;
  releasedAt?: string | null;
  delivery?: FamilyProgressReportDeliveryWire | null;
  services?: Array<{ serviceType: string | null; deliveredMinutes: number | null }>;
  contentHash: string;
  deliveryState?: string;
  viewedAt?: string | null;
  acknowledgedAt?: string | null;
  summary?: string | null;
  goals?: { goalId?: string; id?: string; domain?: string | null; statement?: string | null; progress?: string; narrative?: string | null; snapshotAsOf?: string | null; snapshotStale?: boolean }[];
}

export function listFamilyProgressReports(learnerId: string): Promise<Result<{ reports: FamilyProgressReportSummaryWire[] }>> {
  return callCanonical(`/family/${encodeURIComponent(learnerId)}/progress-reports`);
}

/**
 * Opens the family copy of a released progress report and records the
 * separate server-side `viewed` receipt event (distinct from acknowledgement,
 * consent, or signature).
 */
export function getFamilyProgressReport(reportId: string): Promise<Result<FamilyProgressReportDetailWire>> {
  return callCanonical(`/family/progress-reports/${encodeURIComponent(reportId)}`);
}

export function acknowledgeFamilyProgressReport(
  reportId: string,
  input: { contentHash: string; clientRequestId?: string },
): Promise<Result<{ id: string; acknowledgedAt: string; contentHash: string; idempotent: boolean }>> {
  return callCanonical(`/progress-reports/${encodeURIComponent(reportId)}/acknowledge`, { method: "POST", body: input });
}

/** Same-origin path of the released report document (accessible HTML, served as a download). */
export function familyProgressReportDownloadPath(reportId: string): string {
  return apiUrl(`${PROXY}/progress-reports/${encodeURIComponent(reportId)}/download`);
}

/* ------------------------- Canonical draft authoring --------------------- */

export interface IepDraftWire {
  plan: { id: string; learnerId: string; lifecycleState: string };
  version: { id: string; versionNumber: number; state: string };
  /** Send back as `expectedVersion` on the next save / submit. */
  contentHash: string;
  content: Record<string, unknown[]>;
  created: boolean;
  adoptedFromVersionId?: string | null;
}

/** Create or resume the learner's canonical draft. */
export function resumeIepDraft(learnerId: string): Promise<Result<IepDraftWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/draft`, { method: "POST", body: {} });
}

export interface SaveIepDraftInput {
  expectedVersion: string;
  clientRequestId?: string;
  /** Items keyed by section; give each NEW item a client-generated uuid `id` so a retry is recognised. */
  sections?: Record<string, Record<string, unknown>[]>;
  remove?: Record<string, string[]>;
}

export function saveIepDraft(
  versionId: string,
  input: SaveIepDraftInput,
): Promise<Result<{ versionId: string; contentHash: string; idempotent: boolean }>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/draft`, { method: "PATCH", body: input });
}

/** Send the draft to team review. `409 draft_incomplete` carries `issues` in `error.details`. */
export function submitIepDraft(
  versionId: string,
  input: { expectedVersion: string },
): Promise<Result<{ planId: string; versionId: string; lifecycleState: string; contentHash: string }>> {
  return callCanonical(`/versions/${encodeURIComponent(versionId)}/submit`, { method: "POST", body: input });
}

export interface IepImportReviewItemWire {
  itemId: string;
  kind: string;
  decision: string;
  outcome: "imported" | "already_imported" | "duplicate" | "needs_structured_entry" | "not_imported";
}

/** Bring a fully reviewed document import (`documentRef` = ingestion id) into a canonical draft, exactly once. */
export function importIntoIepDraft(input: {
  documentRef: string;
  versionId: string;
  clientRequestId?: string;
}): Promise<Result<{ importId: string; state: string; contentHash: string; imported: number; idempotent: boolean; reviewItems: IepImportReviewItemWire[] }>> {
  return callCanonical(`/imports`, { method: "POST", body: input });
}

/* --------------------- Private plan-less family drafts ------------------- */

export type FamilyDraftKind = "strength" | "concern" | "question" | "meeting_note";

export interface FamilyDraftWire {
  id: string;
  learnerId: string;
  ownerRelationship: string;
  kind: FamilyDraftKind;
  topic: FamilyRequestTopic;
  title: string;
  body: string;
  version: number;
  visibility: "private_family";
  sharedRequestId: string | null;
  sharedAt: string | null;
  retentionUntil: string;
  createdAt: string;
  updatedAt: string;
}

export function listFamilyDrafts(learnerId: string): Promise<Result<{ drafts: FamilyDraftWire[] }>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/family-drafts`);
}

export function importPrivateFamilyDraft(learnerId: string, ingestionId: string): Promise<Result<{ draft: FamilyDraftWire; replayed: boolean }>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/family-drafts/import`, { method: "POST", body: { ingestionId } });
}

export function createFamilyDraft(
  learnerId: string,
  input: {
    clientDraftId: string;
    kind: FamilyDraftKind;
    topic?: FamilyRequestTopic;
    title?: string;
    body: string;
  },
): Promise<Result<{ draft: FamilyDraftWire; replayed: boolean }>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/family-drafts`, {
    method: "POST",
    body: input,
  });
}

export function updateFamilyDraft(
  draftId: string,
  input: {
    expectedVersion: number;
    kind?: FamilyDraftKind;
    topic?: FamilyRequestTopic;
    title?: string;
    body?: string;
  },
): Promise<Result<{ draft: FamilyDraftWire }>> {
  return callCanonical(`/family-drafts/${encodeURIComponent(draftId)}`, {
    method: "PATCH",
    body: input,
  });
}

export function deleteFamilyDraft(draftId: string): Promise<Result<{ deleted: boolean; id: string }>> {
  return callCanonical(`/family-drafts/${encodeURIComponent(draftId)}`, {
    method: "DELETE",
  });
}

export function shareFamilyDraft(
  draftId: string,
  input: {
    clientRequestId: string;
    topic?: FamilyRequestTopic;
    versionId?: string;
  },
): Promise<Result<{ sharedRequestId: string; reference: string; routed: boolean; state: string; replayed: boolean }>> {
  return callCanonical(`/family-drafts/${encodeURIComponent(draftId)}/share`, {
    method: "POST",
    body: input,
  });
}

/* ---------------- Suggestion-only "Help me write" assist ----------------- */

export type WritingAssistPurpose =
  | "family_strength"
  | "family_concern"
  | "family_question"
  | "meeting_note"
  | "change_request"
  | "family_reply"
  | "classroom_observation"
  | "progress_note"
  | "staff_response";

export type WritingAssistMode = "help_write" | "make_clearer";

export interface WritingAssistReferenceWire {
  id: string;
  kind: string;
  label: string;
  excerpt: string;
  date: string | null;
  visibility: "family" | "shared" | "staff";
  revision: string | null;
  href: string | null;
}

export interface WritingAssistResponseWire {
  scope: "family_private" | "school_pre_version" | "school_version_bound";
  audience: AgentAudience;
  purpose: WritingAssistPurpose;
  mode: WritingAssistMode;
  sourceKind: "model" | "evidence_grounded_starter" | "starter";
  personalized: boolean;
  proposedWording: string;
  references: WritingAssistReferenceWire[];
  missingEvidence: string[];
  disagreements: string[];
  disclaimer: string;
  generatedAt: string;
  requestId: string;
}

export function requestWritingAssist(
  learnerId: string,
  input: {
    purpose: WritingAssistPurpose;
    mode?: WritingAssistMode;
    currentText?: string;
    sectionKey?: string;
    threadRequestId?: string;
    baseVersionId?: string;
    language?: string;
    requestId: string;
  },
): Promise<Result<WritingAssistResponseWire>> {
  return callCanonical(`/learners/${encodeURIComponent(learnerId)}/writing-assist`, {
    method: "POST",
    body: input,
  });
}

/* --------------------- DV2-11: Serving lesson skill picker ----------------- */

export interface ServingLessonSkillWire {
  skillGraphId: string;
  skillId: string;
  title: string;
  subject: string;
  gradeBand: string;
  standardCodes: string[];
}

export interface ResolvedLessonSkillRefWire {
  skillGraphId: string;
  skillId: string;
  valid: boolean;
  title: string | null;
  subject: string | null;
  gradeBand: string | null;
  standardCodes: string[];
}

export interface ServingLessonSkillsPageWire {
  skills: ServingLessonSkillWire[];
  total: number;
  limit: number;
  offset: number;
  subjects: string[];
  gradeBands: string[];
  resolved?: ResolvedLessonSkillRefWire[];
}

export function listPlanServingSkills(
  planId: string,
  query?: {
    subject?: string;
    gradeBand?: string;
    q?: string;
    limit?: number;
    offset?: number;
    refs?: Array<{ skillGraphId: string; skillId: string }>;
  },
): Promise<Result<ServingLessonSkillsPageWire>> {
  const params = new URLSearchParams();
  if (query?.subject) params.set("subject", query.subject);
  if (query?.gradeBand) params.set("gradeBand", query.gradeBand);
  if (query?.q) params.set("q", query.q);
  if (query?.limit !== undefined) params.set("limit", String(query.limit));
  if (query?.offset !== undefined) params.set("offset", String(query.offset));
  if (query?.refs && query.refs.length > 0) params.set("refs", JSON.stringify(query.refs));
  const qs = params.toString();
  return callCanonical(`/plans/${encodeURIComponent(planId)}/skills${qs ? `?${qs}` : ""}`);
}

export function resolvePlanServingSkillRefs(
  planId: string,
  refs: Array<{ skillGraphId: string; skillId: string }>,
): Promise<Result<{ resolved: ResolvedLessonSkillRefWire[] }>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/skills/resolve`, {
    method: "POST",
    body: { refs },
  });
}

/* ---------------- DV2-12 (SE-03): Lesson practice context beside goal ------- */

export type GoalLessonContextStatus = "ready" | "not_applicable" | "no_lesson_data" | "unavailable";

export type GoalLessonContextReason =
  | "no_serving_skill_ref"
  | "already_measured_in_mastery_probability"
  | "consent_or_hold"
  | "service_unavailable";

export interface GoalLessonContextSkillWire {
  skillGraphId: string;
  skillId: string;
  title: string;
  /** BKT mastery probability in the closed interval [0, 1], or null when unpracticed. */
  estimate: number | null;
  computedAt: string | null;
  independentCompletions30d: number;
  lastPracticedAt: string | null;
}

export interface GoalLessonContextWire {
  status: GoalLessonContextStatus;
  reason?: GoalLessonContextReason;
  skills: GoalLessonContextSkillWire[];
}

/**
 * `GET /api/iep/goals/:goalId/lesson-context` — read-only lesson practice
 * estimate context beside an IEP goal measured in a non-probability unit.
 * Never enters measured progress or progress reports.
 */
export function getGoalLessonContext(goalId: string): Promise<Result<GoalLessonContextWire>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}/lesson-context`);
}
