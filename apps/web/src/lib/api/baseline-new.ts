/**
 * Client API for the server-authoritative adaptive baseline
 * (assessment-svc `/api/baseline/:learnerId/{start,respond,finalize}`), reached
 * through the BFF proxy `/api/bff/assessment/...` which mints the learner/parent
 * JWT. The client sends ONLY a raw choice — never the item bank, item
 * parameters, or a correctness flag.
 *
 * Gating (server-resolved, surfaced by GET /api/onboarding/baseline-config):
 * this flow is offered only when the `adaptiveBaselineV2` enterprise flag
 * (AIVO_FEATURE_ADAPTIVE_BASELINE_V2, resolved via @aivo/feature-flags on the
 * server) is ON **and** ASSESSMENT_SVC_URL is configured
 * (lib/services/registry.ts). Otherwise onboarding routes to the legacy
 * local baseline and these calls answer with the unavailable() envelope.
 */
import type { ID, Result } from "../contracts/types";
import { viaServiceWrite } from "./wire/transport";

function unavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "ADAPTIVE_BASELINE_UNAVAILABLE",
      message: "The adaptive baseline service is not available.",
      ref: "AIVO-AB-503",
    },
  } as Result<T>);
}

export interface RenderChoice {
  id: string;
  label: string;
}
/** Exactly what the server allows the client to render — no key/params. */
export interface RenderItem {
  servedActivityId: string;
  prompt: string;
  choices: RenderChoice[];
  surface: string;
  modalities: string[];
  lightReading: boolean;
  /**
   * Frozen generated-item instance id (ADR 0014). Present on every item the
   * server serves through the presentation pipeline; /respond REQUIRES it to
   * be echoed back for those sessions (stale/modified items are rejected).
   */
  servedItemId?: string;
  /** Honest serving label: llm_generated | reviewed_bank | reviewed_bank_fallback | observational. */
  sourceMode?: string;
}
export interface StartBaselineResult {
  sessionId: string;
  bank: { bankId: string; bankVersion: string };
  item: RenderItem | null;
  done: boolean;
  /** True when an in-progress session was resumed instead of opened fresh. */
  resumed?: boolean;
  itemsAnswered?: number;
  phase?: BaselinePhase;
}
/** Dynamic-assessment phase of the run (server-owned). After a respond flips
 * this to "supported_retest", every later respond MUST carry supported:true —
 * the server rejects a mismatched marker with 409 response_rejected/wrong_phase. */
export type BaselinePhase = "independent" | "supported_retest" | "done";
export interface RespondBaselineResult {
  item: RenderItem | null;
  done: boolean;
  itemsAnswered: number;
  /** True when this serving was recorded as an explicit skip. */
  skipped?: boolean;
  /** Phase AFTER this answer — the next item is served under it. */
  phase?: BaselinePhase;
}
export interface FinalizeBaselineResult {
  learnerId: string;
  thetaPlacement: number;
  subjectThetas: Record<string, number> | null;
  itemsAdministered: number;
}
/** Learner exit ticket (self-report) + break telemetry — never scored. */
export interface BaselineExitTicket {
  feeling?: "great" | "okay" | "tough";
  workedBest?: string[];
  breaksTaken?: number;
}

/**
 * The learner's access-check answers. Presentation only — the server records
 * them as run provenance and lets them steer read-aloud / response surface,
 * never the ability estimate (ADR 0009 Rule A).
 */
export interface AccessPreferences {
  responseMode?: "touch" | "keyboard" | "speech" | "partner";
  readAloud?: "always" | "onRequest" | "off";
}

/** The 409 gate code assessment-svc returns when required baseline evidence is missing (ADR 0014). */
export const BASELINE_PREREQUISITES_INCOMPLETE = "baseline_prerequisites_incomplete";

/**
 * Extract the readiness projection carried by a `baseline_prerequisites_incomplete`
 * start/finalize error, if present. Mobile + web both branch on this envelope.
 */
export function readinessFromBaselineError(
  error: { code: string; details?: Record<string, unknown> } | undefined,
): Record<string, unknown> | null {
  if (!error || error.code !== BASELINE_PREREQUISITES_INCOMPLETE) return null;
  const readiness = error.details?.readiness;
  return readiness && typeof readiness === "object" ? (readiness as Record<string, unknown>) : null;
}

export const startAdaptiveBaseline = async (
  learnerId: ID,
  input?: { gradeBand?: string; readingDifficulty?: boolean; accessPreferences?: AccessPreferences },
): Promise<Result<StartBaselineResult>> => {
  const res = await viaServiceWrite<StartBaselineResult, StartBaselineResult>(
    "assessment",
    `/api/baseline/${encodeURIComponent(learnerId)}/start`,
    { method: "POST", body: input ?? {} },
    (w) => w,
    () => unavailable<StartBaselineResult>(),
  );
  // Surface the readiness gate as a FIRST-CLASS code (ADR 0014): the 409 body
  // is { error, code: "baseline_prerequisites_incomplete", readiness } and the
  // transport preserves it in error.details but labels it generically as
  // SVC_409. Re-label so callers (mobile included) can branch on the real code
  // and read error.details.readiness. Everything else — message, ref, the full
  // details body — is passed through unchanged for backward compatibility.
  if (res.status === "error" && res.error && res.error.details?.code === BASELINE_PREREQUISITES_INCOMPLETE) {
    return {
      status: "error",
      error: { ...res.error, code: BASELINE_PREREQUISITES_INCOMPLETE },
    };
  }
  return res;
};

export const respondAdaptiveBaseline = (
  learnerId: ID,
  sessionId: string,
  servedActivityId: string,
  response: unknown,
  responseTimeMs?: number,
  /** MUST be true when answering an item served in the supported_retest phase. */
  supported?: boolean,
  /** Echo of RenderItem.servedItemId — REQUIRED for instance-tracked sessions (ADR 0014). */
  servedItemId?: string,
) =>
  viaServiceWrite<RespondBaselineResult, RespondBaselineResult>(
    "assessment",
    `/api/baseline/${encodeURIComponent(learnerId)}/respond`,
    {
      method: "POST",
      body: {
        sessionId,
        servedActivityId,
        response,
        responseTimeMs,
        ...(supported ? { supported: true } : {}),
        ...(servedItemId ? { servedItemId } : {}),
      },
    },
    (w) => w,
    () => unavailable<RespondBaselineResult>(),
  );

/** "Skip this one" (ADR 0009 §4): served-but-skipped, ZERO measurement effect. */
export const skipAdaptiveBaselineItem = (
  learnerId: ID,
  sessionId: string,
  servedActivityId: string,
  responseTimeMs?: number,
  /** MUST be true when skipping an item served in the supported_retest phase. */
  supported?: boolean,
  /** Echo of RenderItem.servedItemId — REQUIRED for instance-tracked sessions (ADR 0014). */
  servedItemId?: string,
) =>
  viaServiceWrite<RespondBaselineResult, RespondBaselineResult>(
    "assessment",
    `/api/baseline/${encodeURIComponent(learnerId)}/respond`,
    {
      method: "POST",
      body: {
        sessionId,
        servedActivityId,
        skipped: true,
        responseTimeMs,
        ...(supported ? { supported: true } : {}),
        ...(servedItemId ? { servedItemId } : {}),
      },
    },
    (w) => w,
    () => unavailable<RespondBaselineResult>(),
  );

export const finalizeAdaptiveBaseline = (learnerId: ID, sessionId: string, exitTicket?: BaselineExitTicket) =>
  viaServiceWrite<FinalizeBaselineResult, FinalizeBaselineResult>(
    "assessment",
    `/api/baseline/${encodeURIComponent(learnerId)}/finalize`,
    { method: "POST", body: { sessionId, ...(exitTicket ? { exitTicket } : {}) } },
    (w) => w,
    () => unavailable<FinalizeBaselineResult>(),
  );
