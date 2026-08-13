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
import { apiUrl, authHeaders } from "./wire/base";
import type {
  AgentAudience,
  AgentMode,
  AgentTurnResponse,
  ConsentKind,
  ConsentState,
  DeliveryState,
  GoalProgressStatus,
  IepLifecycleState,
  IepVersionState,
  ObservationChannel,
} from "@aivo/iep-contracts";

const PROXY = "/api/iep-canonical";

/* --------------------------------- transport ---------------------------- */

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

async function callCanonical<T>(
  path: string,
  init?: { method?: Method; body?: unknown },
): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(`${PROXY}${path}`), {
      method: init?.method ?? "GET",
      headers: {
        accept: "application/json",
        ...(init?.body !== undefined ? { "content-type": "application/json" } : {}),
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
    return {
      status: "error",
      error: {
        code: e.code ?? `SVC_${res.status}`,
        message: e.message ?? "Request failed",
        ref: e.ref ?? `AIVO-IEP-CANONICAL-${res.status}`,
      },
    };
  }

  // iep-svc's own raw error shape: { error: "Forbidden", code?: "..." }.
  const message = typeof errField === "string" ? errField : "Request failed";
  const code = typeof raw?.code === "string" ? raw.code : `SVC_${res.status}`;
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

/* -------------------------------- Plan & versions ------------------------ */

export interface CanonicalPlanWire {
  id: string;
  learnerId: string;
  lifecycleState: IepLifecycleState;
  activeVersionId: string | null;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  annualReviewDue: string | null;
  reevaluationDue: string | null;
  rightsTransferredAt: string | null;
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

export interface CanonicalVersionDetailWire extends CanonicalVersionSummaryWire {
  content: {
    goals: CanonicalGoalWire[];
    servicePrescriptions: CanonicalServicePrescriptionWire[];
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

/* -------------------------------- Progress -------------------------------- */

export interface GoalProgressSnapshotWire {
  goalId: string;
  status: GoalProgressStatus;
  currentLevel: Partial<Record<ObservationChannel, { value: number; asOf: string }>>;
  trend: Partial<Record<ObservationChannel, { slopePerWeek: number; observationCount: number } | null>>;
  sufficiency: string;
  observationCount: number;
  dataFreshAsOf: string;
}

export function getGoalProgress(goalId: string): Promise<Result<GoalProgressSnapshotWire>> {
  return callCanonical(`/goals/${encodeURIComponent(goalId)}/progress`);
}

/* -------------------------------- Consents -------------------------------- */

export interface ConsentWire {
  id: string;
  learnerId: string;
  planId: string | null;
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

/** Grant and decline are the SAME call — equal weight, no default, no extra friction on decline. */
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
}

export function listPlanMeetings(planId: string): Promise<Result<MeetingSummaryWire[]>> {
  return callCanonical(`/plans/${encodeURIComponent(planId)}/meetings`);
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

  const [versionsResult, consentsResult, meetingsResult] = await Promise.all([
    listPlanVersions(plan.id),
    listConsents(learnerId),
    listPlanMeetings(plan.id),
  ]);
  const versions = versionsResult.status === "success" ? (versionsResult.data ?? []) : [];
  const consents = consentsResult.status === "success" ? (consentsResult.data ?? []) : [];
  const meetings = meetingsResult.status === "success" ? (meetingsResult.data ?? []) : [];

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
      assembledAt: new Date().toISOString(),
    },
  };
}

/* -------------------------- Family (parent) overview ----------------------- */

export interface FamilyOverviewVersionWire {
  id: string;
  versionNumber: number;
  effectiveStart: string | null;
  effectiveEnd: string | null;
}

export interface FamilyOverviewGoalWire {
  id: string;
  statement: string;
  domain: string;
  /** Already worded server-side — never a bare number. */
  progress: string;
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
}

export interface CanonicalFamilyOverview {
  version: FamilyOverviewVersionWire | null;
  goals: FamilyOverviewGoalWire[];
  consentsPending: FamilyOverviewConsentWire[];
  notices: FamilyOverviewNoticeWire[];
  meetings: MeetingSummaryWire[];
}

export function getCanonicalFamilyOverview(learnerId: string): Promise<Result<CanonicalFamilyOverview>> {
  return callCanonical(`/family/${encodeURIComponent(learnerId)}/overview`);
}
