/**
 * Client for the kindergarten facilitator observations (K6) and the PreK
 * observation summary (B07) — assessment-svc, through the BFF assessment
 * proxy; shared by web and mobile. Contract:
 * docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md (K6).
 *
 *   POST /api/assessment/k/observations              one or more facilitator observations
 *   GET  /api/assessment/k/observations?learnerId=   the K summary (statuses derived over K rows only)
 *   GET  /api/assessment/prek/observations?learnerId= the PreK summary (shown as history once a
 *                                                    learner came up from PreK; never converted to K)
 *
 * Every observation is ADULT-REPORTED on the shared four-state ladder
 * (`independent | prompted | partner_assisted | not_observed`): it is what an
 * adult saw, never the learner's own score, and recording one never moves a
 * placement, a band or a mastery estimate. The server validates `skillId`
 * against the K catalogue (`observations_invalid` with `unknown_skill`
 * otherwise); a LEARNER token is refused (`adult_observer_required`).
 *
 * Idempotency: pass `idempotencyKey` to make a retry safe — the server
 * answers the replay with `deduped: true` and records nothing twice.
 */
import type { ID, Result } from "../contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export const OBSERVATION_LADDER = ["independent", "prompted", "partner_assisted", "not_observed"] as const;
export type ObservationLadderLevel = (typeof OBSERVATION_LADDER)[number];

/** Honest per-subject status: never a theta, a percentile or a grade equivalent. */
export type ObservationSubjectStatus = "not_measured" | "emerging" | "observed_independent";

export type KObservationSource = "facilitator_observation" | "adult_observation" | "play_discovery";

export interface KObservationInput {
  skillId: string;
  level: ObservationLadderLevel;
  /** The cue or prompt used (≤ 200 chars); empty for an independent response. */
  cue?: string;
  /** The only free text; ≤ 280 chars. */
  note?: string;
  /** Lesson step id (the K stage passes `stepId`). */
  activityRef?: string;
  /** Lesson session id (the K stage passes `sessionId`). */
  sessionRef?: string;
  /** ISO timestamp; defaults to now on the server. */
  observedAt?: string;
}

export interface RecordObservationsResult {
  learnerId: string;
  gradeBand: "PRE_K" | "K";
  source: string;
  recorded: number;
  /** True when the whole batch was a replay (nothing inserted). */
  deduped: boolean;
  dedupedCount: number;
  /** The touched subjects' statuses after the write. */
  statuses: Record<string, ObservationSubjectStatus>;
  /** Always false for K rows: facilitator observations never write the alignment. */
  alignmentUpdated: boolean;
  /** Protocol revision stamped server-side on new observations (migration 0415). */
  protocolRevision?: string;
  /** Consent basis reference stamped server-side when active consent is on file. */
  consentBasisRef?: string;
}

export interface ObservationSkillSummary {
  skillId: string;
  title: string;
  counts: Record<ObservationLadderLevel, number>;
  latest: {
    level: ObservationLadderLevel;
    observedAt: string;
    source: string;
    observerRole: string;
    cue: string | null;
  } | null;
}

export interface ObservationSubjectSummary {
  subject: string;
  status: ObservationSubjectStatus;
  independentSkillCount: number;
  independentOccasions: number;
  observedSkillCount: number;
  unobservedSkillCount: number;
  protocolCount: number;
  skills: ObservationSkillSummary[];
}

export interface ObservationNextStep {
  subject: string;
  skillId: string;
  title: string;
  evidenceStatement: string | null;
  entryPoint: boolean;
}

export interface ObservationsSummaryResult {
  learnerId: string;
  gradeBand: "PRE_K" | "K";
  evidenceCount: number;
  /** Every subject of the band, `not_measured` where no evidence exists. */
  statuses: Record<string, ObservationSubjectStatus>;
  /** Only subjects with rows. */
  subjects: ObservationSubjectSummary[];
  nextSteps: ObservationNextStep[];
  unobservedCount: Record<string, number>;
  ladder: ObservationLadderLevel[];
  thresholds: { minSkills: number; minOccasions: number } | null;
}

/** 400: one or more observations were refused — `details` names each fault by index. */
export const OBSERVATIONS_INVALID = "observations_invalid";
/** 403: a learner token (a child never reports their own ladder level). */
export const ADULT_OBSERVER_REQUIRED = "adult_observer_required";
/** 409: the idempotency key was reused with a different learner / skill / level. */
export const IDEMPOTENCY_KEY_CONFLICT = "idempotency_key_conflict";
/** 409: no active guardian data-collection consent is on file for this learner. */
export const GUARDIAN_CONSENT_REQUIRED = "guardian_consent_required";
/** 409: BFF consent-gate equivalent of GUARDIAN_CONSENT_REQUIRED. */
export const COPPA_CONSENT_REQUIRED = "COPPA_CONSENT_REQUIRED";

function unavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: { code: "ASSESSMENT_UNAVAILABLE", message: "The assessment service is not available.", ref: "AIVO-KOBS-503" },
  } as Result<T>);
}

function candidateErrorCodes(error: { code?: string; message?: string; details?: Record<string, unknown> }): string[] {
  const details = error.details;
  const nestedError =
    details && typeof details.error === "object" && details.error
      ? (details.error as { code?: unknown }).code
      : undefined;
  return [
    error.code,
    error.message,
    details?.code,
    typeof details?.error === "string" ? details.error : undefined,
    nestedError,
  ].filter((v): v is string => typeof v === "string" && v.length > 0);
}

/** Re-label the generic SVC_<status> with the service's own stable code so callers can branch. */
function relabel<T>(res: Result<T>): Result<T> {
  if (res.status !== "error" || !res.error) return res;
  const candidates = candidateErrorCodes(res.error);
  if (
    candidates.some(
      (c) =>
        c.toLowerCase() === GUARDIAN_CONSENT_REQUIRED ||
        c.toUpperCase() === COPPA_CONSENT_REQUIRED,
    )
  ) {
    return { status: "error", error: { ...res.error, code: GUARDIAN_CONSENT_REQUIRED } };
  }
  const matched = candidates.find(
    (c) =>
      c === OBSERVATIONS_INVALID ||
      c === ADULT_OBSERVER_REQUIRED ||
      c === IDEMPOTENCY_KEY_CONFLICT,
  );
  if (matched) {
    return { status: "error", error: { ...res.error, code: matched } };
  }
  return res;
}

function adaptSummary(gradeBand: "PRE_K" | "K", learnerId: string) {
  return (w: Partial<ObservationsSummaryResult> | null): ObservationsSummaryResult => ({
    learnerId: w?.learnerId ?? learnerId,
    gradeBand: w?.gradeBand ?? gradeBand,
    evidenceCount: typeof w?.evidenceCount === "number" ? w.evidenceCount : 0,
    statuses: w?.statuses && typeof w.statuses === "object" ? w.statuses : {},
    subjects: Array.isArray(w?.subjects) ? w.subjects : [],
    nextSteps: Array.isArray(w?.nextSteps) ? w.nextSteps : [],
    unobservedCount: w?.unobservedCount && typeof w.unobservedCount === "object" ? w.unobservedCount : {},
    ladder: Array.isArray(w?.ladder) ? w.ladder : [...OBSERVATION_LADDER],
    thresholds: w?.thresholds ?? null,
  });
}

/**
 * Record one or more kindergarten facilitator observations. The K stage
 * wires `KFacilitatorObservation.onSave(level)` to one observation
 * `{ skillId, level, activityRef: stepId, sessionRef: sessionId }`.
 */
export async function recordKObservation(
  learnerId: ID,
  observations: KObservationInput | KObservationInput[],
  options: { source?: KObservationSource; sessionRef?: string; idempotencyKey?: string } = {},
): Promise<Result<RecordObservationsResult>> {
  const batch = Array.isArray(observations) ? observations : [observations];
  const res = await viaServiceWrite<RecordObservationsResult, RecordObservationsResult>(
    "assessment",
    "/api/assessment/k/observations",
    {
      method: "POST",
      body: {
        learnerId,
        ...(options.source ? { source: options.source } : {}),
        ...(options.sessionRef ? { sessionRef: options.sessionRef } : {}),
        observations: batch,
      },
      headers: options.idempotencyKey ? { "idempotency-key": options.idempotencyKey } : undefined,
    },
    (w) => w,
    () => unavailable<RecordObservationsResult>(),
  );
  return relabel(res);
}

/**
 * Record one or more PreK adult observations (`prek-observation/1`).
 * Requires active guardian consent server-side; maps 409 consent refusals to `guardian_consent_required`.
 */
export async function recordPrekObservation(
  learnerId: ID,
  observations: KObservationInput | KObservationInput[],
  options: { source?: KObservationSource; sessionRef?: string; idempotencyKey?: string } = {},
): Promise<Result<RecordObservationsResult>> {
  const batch = Array.isArray(observations) ? observations : [observations];
  const res = await viaServiceWrite<RecordObservationsResult, RecordObservationsResult>(
    "assessment",
    "/api/assessment/prek/observations",
    {
      method: "POST",
      body: {
        learnerId,
        ...(options.source ? { source: options.source } : {}),
        ...(options.sessionRef ? { sessionRef: options.sessionRef } : {}),
        observations: batch,
      },
      headers: options.idempotencyKey ? { "idempotency-key": options.idempotencyKey } : undefined,
    },
    (w) => w,
    () => unavailable<RecordObservationsResult>(),
  );
  return relabel(res);
}

/** The learner's kindergarten observation summary — K rows only. */
export async function getKObservations(learnerId: ID): Promise<Result<ObservationsSummaryResult>> {
  return viaService<Partial<ObservationsSummaryResult> | null, ObservationsSummaryResult>(
    "assessment",
    `/api/assessment/k/observations?learnerId=${encodeURIComponent(learnerId)}`,
    adaptSummary("K", learnerId),
    () => unavailable<ObservationsSummaryResult>(),
  );
}

/** The learner's PreK observation summary — PreK rows only (history for a learner who came up from PreK). */
export async function getPrekObservations(learnerId: ID): Promise<Result<ObservationsSummaryResult>> {
  return viaService<Partial<ObservationsSummaryResult> | null, ObservationsSummaryResult>(
    "assessment",
    `/api/assessment/prek/observations?learnerId=${encodeURIComponent(learnerId)}`,
    adaptSummary("PRE_K", learnerId),
    () => unavailable<ObservationsSummaryResult>(),
  );
}
