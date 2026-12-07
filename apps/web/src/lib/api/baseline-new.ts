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
import type { DiscoveryAreaKey, DiscoveryBundleCoverage } from "@aivo/aivo-intelligence-contracts";
import { viaService, viaServiceWrite } from "./wire/transport";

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
/** ADR 0014 `AIVO_BASELINE_ITEM_MODE` — the configured delivery policy. */
export type BaselineItemMode = "reviewed_bank" | "llm_preferred" | "llm_required";
/** What a serving ACTUALLY was, as recorded on its frozen provenance row. */
export type BaselineSourceMode =
  | "llm_generated"
  | "reviewed_bank"
  | "reviewed_bank_fallback"
  | "observational";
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
  sourceMode?: BaselineSourceMode | string;
  /** Configured item mode for this serve (ADR 0014 Decision 5). */
  itemMode?: BaselineItemMode | string;
  /** 0-based index of the frozen serving in this session ("frozen item N" = +1). */
  servedSequence?: number;
  /**
   * Coarse curriculum area key for the item's topic chip ("counting",
   * "letter_sounds", …). Server-derived from the item's real curriculum
   * metadata — the client only translates it.
   */
  area?: string;
  /**
   * Four-area Discovery: the coverage AREA this serving belongs to
   * (`math` | `ela` | `speech` | `sel`), so the learner's per-area progress
   * knows which area advanced. Area key only — no psychometrics. Absent on a
   * legacy serving.
   */
  section?: DiscoveryAreaKey;
  /**
   * Dynamic-assessment support scaffold (present ONLY on items served during
   * the `supported_retest` phase). When rendered, the client sets
   * `supportRendered: true` on `/respond` so the server can distinguish a
   * genuinely scaffolded retest from an unsupported re-exposure.
   */
  support?: {
    promptType: "hint" | "visual_model" | "worked_example";
    hint: string | null;
  };
  /**
   * B14: present when the run reads items aloud but THIS item's construct
   * refuses it (a decoding item read aloud no longer measures decoding).
   * The client must not read the prompt aloud and should say so; the
   * server recorded the suppression on the frozen provenance row.
   */
  readAloudSuppressed?: "construct_restricted";
  /** B14: the construct (bank area key) that refused read-aloud. */
  readAloudConstruct?: string;
}

export interface ProcessTelemetryPayload {
  shownAtMs?: number;
  firstMeaningfulActionMs?: number | null;
  committedAtMs?: number;
  foregroundExposureMs?: number;
  explicitPauseMs?: number;
  backgroundMs?: number;
  readAloudDurationMs?: number;
  retryWaitMs?: number;
  readAloudUsed?: boolean;
  readAloudBlockedForConstruct?: boolean;
  hintOpened?: boolean;
  supportRendered?: boolean;
  supportUsed?: boolean;
  selectionRevisionCount?: number;
  skipUsed?: boolean;
  breakTaken?: boolean;
  selectedResponseMode?: string;
  actualResponseMode?: string;
  partnerAssisted?: boolean;
}

export interface RespondBaselineOptions {
  telemetry?: ProcessTelemetryPayload;
  supportRendered?: boolean;
  supportUsed?: boolean;
  actualResponseMode?: string;
  consumedModality?: "text" | "audio" | "visual" | "interactive";
  /**
   * One id per SERVING, reused on every retry of that serving. When an answer
   * committed but its response was lost, the retry with the same id gets the
   * stored outcome back (`replayed: true`) instead of `stale_served_item`.
   */
  operationId?: string;
  /**
   * LJ WS3 / C-A5: send this serving as an access barrier ("Can't access this
   * item") instead of the learner's own skip. Only `skipAdaptiveBaselineItem`
   * reads it. The kind is one of the shared ACCESS_BARRIER_KINDS.
   */
  accessBarrier?: { kind: "input-method-unavailable"; responseMode?: string };
}

/**
 * The item card's monospace provenance chip (design `Baseline
 * Warm-up.dc.html`, ADR 0014 Decision 5).
 *
 * Built from what the SERVER said about this serving, never from a client
 * assumption — and it leads with `sourceMode` (what the serving actually was)
 * rather than the configured mode, so an `llm_preferred` run that fell back to
 * the reviewed bank says "reviewed_bank fallback" instead of claiming the
 * presentation was individualized. Returns null when the server sent no
 * provenance (legacy pre-instance sessions): a missing chip is honest, an
 * invented one is not.
 */
export function provenanceChip(item: RenderItem | null | undefined): string | null {
  if (!item?.sourceMode) return null;
  const frozen =
    typeof item.servedSequence === "number" && Number.isFinite(item.servedSequence)
      ? ` · frozen item ${item.servedSequence + 1}`
      : "";
  switch (item.sourceMode) {
    case "llm_generated":
      return item.itemMode === "llm_required"
        ? "llm_required · certification-gated"
        : "llm_preferred · presentation individualized · verified vs blueprint";
    case "reviewed_bank_fallback":
      return `llm_preferred · reviewed_bank fallback${frozen}`;
    case "observational":
      return `observational · no generated presentation${frozen}`;
    case "reviewed_bank":
      return `reviewed_bank${frozen}`;
    default:
      return `${item.sourceMode}${frozen}`;
  }
}
export interface BaselineAccessContextAvailability {
  state: "current" | "known_empty" | "last_authorized_snapshot" | "unavailable" | string;
  snapshotSessionId?: string | null;
  snapshotAt?: string | null;
  expiresAt?: string | null;
}

export interface BaselineAccessContextWire {
  availability?: BaselineAccessContextAvailability | null;
  sensory?: {
    reducedMotion?: boolean;
    reducedAudio?: boolean;
  } | null;
  readAloud?: string | null;
  breaksPreferred?: boolean;
  sources?: Record<string, unknown> | null;
  [key: string]: unknown;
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
  /** Server-resolved adult/official access context (presentation only). */
  accessContext?: BaselineAccessContextWire;
  /**
   * Every answer is saved and the run waits for its finalize: `item` is null,
   * `done` is true, and the only valid next call is POST /finalize for this
   * `sessionId`. A new run is never offered while this is true.
   */
  awaitingFinalization?: boolean;
  /** The capability this session acts under and how its answers are recorded. */
  authority?: { capability: string; performance: "learner_session" | "adult_mediated" };
  /**
   * Four-area Discovery: the bundle's four-area coverage (contracts
   * `DiscoveryBundleCoverage`) — exactly four areas, no levels. Absent on a
   * legacy session.
   */
  discovery?: DiscoveryBundleCoverage;
}
/** Dynamic-assessment phase of the run (server-owned). After a respond flips
 * this to "supported_retest", every later respond MUST carry supported:true —
 * the server rejects a mismatched marker with 409 response_rejected/wrong_phase. */
export type BaselinePhase = "independent" | "supported_retest" | "done";
export interface RespondBaselineResult {
  item: RenderItem | null;
  done: boolean;
  itemsAnswered: number;
  /** The run this answer belongs to and its state version after it. */
  sessionId?: string;
  stateVersion?: number;
  /** True on the last answer: POST /finalize for this session is next. */
  awaitingFinalization?: boolean;
  /** True when this is the stored outcome of an answer that had already committed. */
  replayed?: boolean;
  /** True when this serving was recorded as an explicit skip. */
  skipped?: boolean;
  /** Phase AFTER this answer — the next item is served under it. */
  phase?: BaselinePhase;
  /**
   * The run ended on the engine's early-done signal — two "not sure yet"s in
   * a row, "we have what we need at this level". The completion screen owes
   * this a DISTINCT state ("That's plenty — thank you!"): saying "all done,
   * we adapted N activities" here would read as if the skips had been scored.
   * Absent/false for every other ending, bank exhaustion included.
   */
  earlyDone?: boolean;
  /**
   * LJ WS3 / C-A5: set when one more skip would end the run (the learner's
   * own skips in a row; access barriers never count). Null or absent otherwise.
   */
  skipWarning?: { skipsInARow: number; endsRunAfter: number } | null;
  /** Four-area Discovery: a section boundary was crossed on this answer. */
  sectionCompleted?: boolean;
  /** Four-area Discovery: offer a calm break at the section boundary. */
  offerBreak?: boolean;
  /** Four-area Discovery: the bundle's four-area coverage after this answer. */
  discovery?: DiscoveryBundleCoverage;
}
export interface FinalizeBaselineResult {
  learnerId: string;
  thetaPlacement: number;
  subjectThetas: Record<string, number> | null;
  itemsAdministered: number;
  /**
   * The committed canonical profile revision (red-team AIVO P0 §G). The
   * server refuses to answer 200 without a positive adaptiveProfileVersion
   * that survived an in-transaction read-after-write; a replayed
   * already-finalized legacy session may still carry nulls here.
   */
  adaptiveProfileId?: string | null;
  adaptiveProfileVersion?: number | null;
  /** When the session's finalizedAt was set (ISO). */
  finalizedAt?: string | null;
  /** True when this response replayed an already-finalized session. */
  alreadyFinalized?: boolean;
  /** The session this receipt is for. */
  sessionId?: string;
  /**
   * True when `adaptiveProfileId` was finalized from THIS session. False only
   * for a session finalized before revisions recorded their source run: that
   * revision must not be presented as this run's result.
   */
  revisionMatchesSession?: boolean;
  /** The revision that governed before this run's (a rebaseline's old profile). */
  priorGoverningRevision?: { id: string; profileVersion: number } | null;
  /** Four-area Discovery: the bundle's finalized four-area coverage. */
  discovery?: DiscoveryBundleCoverage;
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
  responseMode?: "touch" | "keyboard" | "speech" | "partner" | "aac" | "switch";
  readAloud?: "always" | "onRequest" | "off";
  /**
   * B14: the device's microphone permission as the client observed it when
   * `responseMode` is speech. The server admits speech only when its own
   * state is `requires_permission` AND this says "granted"; it records the
   * attestation as provenance.
   */
  microphonePermission?: "granted" | "denied" | "undetermined";
}

/**
 * 409 (B14): the requested primary response mode's server state is not
 * available — `details.state` (pending_review | unavailable |
 * requires_permission) and `details.reason` say why; `details.retryable`
 * says whether asking again can change it. No session was opened.
 */
export const BASELINE_MODE_NOT_AVAILABLE = "mode_not_available";

/** The 409 gate code assessment-svc returns when required baseline evidence is missing (ADR 0014). */
export const BASELINE_PREREQUISITES_INCOMPLETE = "baseline_prerequisites_incomplete";

/** 409: the frozen item-bank/session snapshot no longer verifies — support
 *  escalation, never a silent restart (the answers are still saved). */
export const BASELINE_BANK_INTEGRITY_ERROR = "bank_integrity_error";

/** 500: the finalize transaction rolled back — the SAME session is safely
 *  retryable (answers preserved; θ replays deterministically, no re-scoring). */
export const BASELINE_FINALIZE_FAILED = "finalize_failed";

/** 409 from the BFF consent gate: the guardian has not consented yet (COPPA). */
export const COPPA_CONSENT_REQUIRED = "COPPA_CONSENT_REQUIRED";

/** 409 from assessment-svc /start itself when no guardian consent is on file (BD-1). */
export const GUARDIAN_CONSENT_REQUIRED = "guardian_consent_required";

/** 409: the learner's enrolled grade cannot anchor a canonical profile —
 *  recoverable by setting the grade, then retrying the same session. */
export const BASELINE_GRADE_UNRESOLVABLE = "baseline_grade_unresolvable";

/**
 * The 503 refusal assessment-svc returns when the frozen bank cannot measure
 * this learner's grade band (AIVO-P0-06 adequacy gate: fewer than the floor
 * of items within ±3 grades). NOT retryable and NOT an outage: it clears
 * only when an adequate bank version is imported and review-approved, so the
 * client owes it an honest "not available for this grade yet" state — never
 * the "try again in a moment" card (retrying can never succeed) and never
 * the legacy quiz (which cannot measure ability at all).
 */
export const BASELINE_BANK_INSUFFICIENT = "bank_insufficient";

/**
 * The 503 refusal from POST /api/baseline/:id/start when the environment has
 * NO servable bank at all (no frozen, review-approved version imported —
 * K12-7; before it this was an untyped 500). The same family as
 * bank_insufficient: NOT retryable and NOT an outage — it clears only when an
 * operator imports an approved bank — so the client owes it the honest "not
 * available yet" state, never the retry card and never the legacy quiz.
 */
export const BASELINE_BANK_UNAVAILABLE = "bank_unavailable";

/**
 * The 409 refusal for adult/post-secondary learners while no qualified adult
 * instrument exists in the bank (GL-A5-4): same "content not available yet"
 * family as bank_insufficient — a capability gap, not an error or an outage.
 */
export const ADULT_BASELINE_UNSUPPORTED = "adult_baseline_unsupported";

/**
 * ADR 0014 Decision 5, `llm_required`: the question maker could not produce a
 * presentation, so the server answered a TYPED, RESUMABLE 503 and committed
 * NOTHING — no session row on start, no state change on respond. There is no
 * silent reviewed-bank substitution behind this code, which is exactly why the
 * client must render it as its own resumable pause state ("Your warm-up is
 * taking a little pause… Nothing is lost — your spot is saved") and retry the
 * identical request, rather than folding it into the generic error card.
 */
export const BASELINE_ITEM_UNAVAILABLE = "baseline_item_generation_unavailable";

/**
 * 503 refusal from POST /api/baseline/:id/start when the learner's required
 * access sources cannot be read and no unexpired authorized snapshot is
 * available. Retryable: the runner shows a recoverable server-supplied state
 * and creates nothing — never an incorrect answer or finished run.
 */
export const BASELINE_ACCESS_CONTEXT_UNAVAILABLE = "access_context_unavailable";

/** Typed reasons carried by a `baseline_item_generation_unavailable` 503. */
export type BaselineItemUnavailableReason =
  | "ai_unreachable"
  | "presentation_rejected"
  | "budget_exhausted"
  | "timeout";

/**
 * Re-label the transport's generic `SVC_503` when the body is the typed
 * item-unavailable envelope, so callers branch on a first-class code (same
 * pattern as the readiness gate below). Everything else passes through
 * untouched — an ordinary 503 stays an ordinary 503.
 */
function labelItemUnavailable<T>(res: Result<T>): Result<T> {
  if (res.status !== "error" || !res.error) return res;
  if (res.error.details?.code !== BASELINE_ITEM_UNAVAILABLE) return res;
  return { status: "error", error: { ...res.error, code: BASELINE_ITEM_UNAVAILABLE } };
}

/** True when a failed start/respond/skip is the typed, resumable pause state. */
export function isBaselineItemUnavailable(error: { code?: string } | undefined): boolean {
  return error?.code === BASELINE_ITEM_UNAVAILABLE;
}

/** The typed reason behind a pause, when the server supplied one. */
export function baselineItemUnavailableReason(
  error: { code?: string; details?: Record<string, unknown> } | undefined,
): BaselineItemUnavailableReason | null {
  if (!isBaselineItemUnavailable(error)) return null;
  const reason = error?.details?.reason;
  return typeof reason === "string" ? (reason as BaselineItemUnavailableReason) : null;
}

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

/** 409 on a run write: every answer is saved; POST /finalize for that session is the only next step. */
export const BASELINE_AWAITING_FINALIZATION = "baseline_awaiting_finalization";
/** 409 on a run write: another write changed the run; re-read it through /start. */
export const BASELINE_SESSION_STATE_CONFLICT = "baseline_session_state_conflict";
/**
 * 403: the caller has a relationship to the learner but no authority over the
 * run. A contributor may only submit their instrument; a linked teacher or
 * campus staff member may run the Discovery only while the district permits
 * school proctoring.
 */
export const ASSESSMENT_CAPABILITY_DENIED = "assessment_capability_denied";

/**
 * Every code a refused run write carries: the one already on the error, and
 * the ones in the server's body. The transport labels every upstream refusal
 * generically (SVC_409) and keeps the body in `details`; the BFF's own gate
 * nests its code one level down.
 */
function servedRunCodes(error: { code?: string; details?: unknown } | undefined): string[] {
  const d = error?.details as { code?: unknown; error?: unknown } | undefined;
  const nested = d?.error && typeof d.error === "object" ? (d.error as { code?: unknown }).code : undefined;
  return [error?.code, d?.code, d?.error, nested].filter((v): v is string => typeof v === "string");
}

/**
 * Give the typed refusals of a run write (start, respond, skip, pause,
 * finalize) their own first-class code, so a runner can branch on what the
 * server said. Only /start did this, and only for a missing consent: a
 * withdrawal mid-run reached the runners as a generic error.
 *
 * Both consent refusals (the BFF's `COPPA_CONSENT_REQUIRED` and the service's
 * `guardian_consent_required`, in either letter case) become
 * `COPPA_CONSENT_REQUIRED`: they are the same missing step. A required input
 * that went missing mid-run keeps `baseline_prerequisites_incomplete`, and a
 * school proctor whose permission was withdrawn gets
 * `assessment_capability_denied`. Everything else on the error is passed
 * through.
 */
export function relabelRunWriteError<T>(res: Result<T>): Result<T> {
  if (res.status !== "error" || !res.error) return res;
  const served = servedRunCodes(res.error);
  const has = (code: string) => served.includes(code);
  const code = has(BASELINE_PREREQUISITES_INCOMPLETE)
    ? BASELINE_PREREQUISITES_INCOMPLETE
    : served.some((c) => c.toUpperCase() === COPPA_CONSENT_REQUIRED || c.toLowerCase() === GUARDIAN_CONSENT_REQUIRED)
      ? COPPA_CONSENT_REQUIRED
      : ([BASELINE_AWAITING_FINALIZATION, BASELINE_SESSION_STATE_CONFLICT, ASSESSMENT_CAPABILITY_DENIED].find(has) ?? null);
  return code ? { status: "error", error: { ...res.error, code } } : res;
}

/** What a refused run write means for a runner; null when it is an ordinary error. */
export type BaselineRunWriteFailure = "consent_required" | "awaiting_finalization" | "state_conflict" | "capability_denied";

export function classifyRunWriteFailure(error: { code?: string } | undefined): BaselineRunWriteFailure | null {
  switch (error?.code) {
    case COPPA_CONSENT_REQUIRED:
    case GUARDIAN_CONSENT_REQUIRED:
      // A guardian has something to do. Every answer already sent is kept and
      // the run resumes at the same item once consent is on file.
      return "consent_required";
    case BASELINE_AWAITING_FINALIZATION:
      // Nothing is left to answer: finalize THIS session, never start another.
      return "awaiting_finalization";
    case BASELINE_SESSION_STATE_CONFLICT:
      // Another write won. Re-read the run through /start and continue from it.
      return "state_conflict";
    case ASSESSMENT_CAPABILITY_DENIED:
      return "capability_denied";
    default:
      return null;
  }
}

export const startAdaptiveBaseline = async (
  learnerId: ID,
  input?: { gradeBand?: string; readingDifficulty?: boolean; accessPreferences?: AccessPreferences; preparation?: { source: "family" | "district"; cycleId: string } },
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
  // Same treatment for the two content-capability refusals — the bank cannot
  // measure this grade band (503 bank_insufficient) or no qualified adult
  // instrument exists (409 adult_baseline_unsupported). Both are typed,
  // NON-RETRYABLE "not available for this grade yet" states the runner must
  // distinguish from a transient failure. `details.error` is checked beside
  // `details.code` so the relabel also works against an already-deployed
  // assessment-svc that predates the body's `code` field.
  if (res.status === "error" && res.error) {
    const d = res.error.details;
    const served = d?.code ?? d?.error;
    if (
      served === BASELINE_BANK_INSUFFICIENT ||
      served === BASELINE_BANK_UNAVAILABLE ||
      served === ADULT_BASELINE_UNSUPPORTED ||
      served === BASELINE_MODE_NOT_AVAILABLE ||
      served === BASELINE_ACCESS_CONTEXT_UNAVAILABLE
    ) {
      return { status: "error", error: { ...res.error, code: served } };
    }
  }
  // The BFF's guardian-consent gate (409) — nested `{ error: { code } }` or a
  // flat `{ code }`. Typed so the runner opens the consent step: retrying can
  // never clear a missing consent.
  if (res.status === "error" && res.error) {
    const d = res.error.details as { code?: unknown; error?: { code?: unknown } | unknown } | undefined;
    const nested = d && typeof d.error === "object" && d.error ? (d.error as { code?: unknown }).code : undefined;
    // assessment-svc's own defence-in-depth refusal (BD-1) is the same
    // missing consent: 409 `guardian_consent_required` / action record_consent.
    const svc = d?.code ?? (typeof d?.error === "string" ? d.error : undefined);
    if (
      d?.code === COPPA_CONSENT_REQUIRED ||
      nested === COPPA_CONSENT_REQUIRED ||
      svc === GUARDIAN_CONSENT_REQUIRED
    ) {
      return { status: "error", error: { ...res.error, code: COPPA_CONSENT_REQUIRED } };
    }
  }
  // Same treatment for the llm_required pause: a typed, resumable state that
  // must NOT be mistaken for the service being down (which would hand the
  // flow to the legacy local quiz and quietly abandon the certified path).
  return labelItemUnavailable(relabelRunWriteError(res));
};

export const respondAdaptiveBaseline = async (
  learnerId: ID,
  sessionId: string,
  servedActivityId: string,
  response: unknown,
  responseTimeMs?: number,
  /** MUST be true when answering an item served in the supported_retest phase. */
  supported?: boolean,
  /** Echo of RenderItem.servedItemId — REQUIRED for instance-tracked sessions (ADR 0014). */
  servedItemId?: string,
  options?: RespondBaselineOptions,
) =>
  labelItemUnavailable(relabelRunWriteError(
    await viaServiceWrite<RespondBaselineResult, RespondBaselineResult>(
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
          ...(options?.operationId ? { operationId: options.operationId } : {}),
          ...(options?.supportRendered !== undefined ? { supportRendered: options.supportRendered } : {}),
          ...(options?.supportUsed !== undefined ? { supportUsed: options.supportUsed } : {}),
          ...(options?.actualResponseMode ? { actualResponseMode: options.actualResponseMode } : {}),
          ...(options?.consumedModality ? { consumedModality: options.consumedModality } : {}),
          ...(options?.telemetry ? { telemetry: options.telemetry } : {}),
        },
      },
      (w) => w,
      () => unavailable<RespondBaselineResult>(),
    ),
  ));

/** "Skip this one" (ADR 0009 §4): served-but-skipped, ZERO measurement effect. */
export const skipAdaptiveBaselineItem = async (
  learnerId: ID,
  sessionId: string,
  servedActivityId: string,
  responseTimeMs?: number,
  /** MUST be true when skipping an item served in the supported_retest phase. */
  supported?: boolean,
  /** Echo of RenderItem.servedItemId — REQUIRED for instance-tracked sessions (ADR 0014). */
  servedItemId?: string,
  options?: RespondBaselineOptions,
) =>
  labelItemUnavailable(relabelRunWriteError(
    await viaServiceWrite<RespondBaselineResult, RespondBaselineResult>(
      "assessment",
      `/api/baseline/${encodeURIComponent(learnerId)}/respond`,
      {
        method: "POST",
        body: {
          sessionId,
          servedActivityId,
          // An access barrier is not a skip: the server records it with zero
          // measurement effect and never counts it toward the skip stop rule.
          ...(options?.accessBarrier ? { accessBarrier: options.accessBarrier } : { skipped: true }),
          responseTimeMs,
          ...(supported ? { supported: true } : {}),
          ...(servedItemId ? { servedItemId } : {}),
          ...(options?.operationId ? { operationId: options.operationId } : {}),
          ...(options?.supportRendered !== undefined ? { supportRendered: options.supportRendered } : {}),
          ...(options?.supportUsed !== undefined ? { supportUsed: options.supportUsed } : {}),
          ...(options?.actualResponseMode ? { actualResponseMode: options.actualResponseMode } : {}),
          ...(options?.consumedModality ? { consumedModality: options.consumedModality } : {}),
          ...(options?.telemetry ? { telemetry: options.telemetry } : {}),
        },
      },
      (w) => w,
      () => unavailable<RespondBaselineResult>(),
    ),
  ));

export const finalizeAdaptiveBaseline = async (
  learnerId: ID,
  sessionId: string,
  exitTicket?: BaselineExitTicket,
): Promise<Result<FinalizeBaselineResult>> => {
  const res = await viaServiceWrite<FinalizeBaselineResult, FinalizeBaselineResult>(
    "assessment",
    `/api/baseline/${encodeURIComponent(learnerId)}/finalize`,
    { method: "POST", body: { sessionId, ...(exitTicket ? { exitTicket } : {}) } },
    (w) => w,
    () => unavailable<FinalizeBaselineResult>(),
  );
  // Preserve the server's TYPED failure classes as first-class codes (same
  // re-label pattern as start): the transport labels every non-2xx
  // generically as SVC_<status> and buries the body in error.details, which
  // is exactly how every finalize failure used to collapse into one
  // "finalizeError" boolean. `details.error` is checked beside
  // `details.code` so the relabel also works against an already-deployed
  // assessment-svc that predates the body's `code` field.
  if (res.status === "error" && res.error) {
    const d = res.error.details;
    const served = d?.code ?? d?.error;
    if (
      served === BASELINE_PREREQUISITES_INCOMPLETE ||
      served === BASELINE_BANK_INTEGRITY_ERROR ||
      served === BASELINE_GRADE_UNRESOLVABLE ||
      served === BASELINE_FINALIZE_FAILED
    ) {
      return { status: "error", error: { ...res.error, code: served as string } };
    }
  }
  return relabelRunWriteError(res);
};

/** Four-area Discovery pause result (contracts DiscoveryBundleCoverage). */
export interface PauseBaselineResult {
  sessionId: string;
  /** False when the bundle was already paused (idempotent no-op). */
  paused: boolean;
  breaksTaken: number;
  discovery?: DiscoveryBundleCoverage;
}

/**
 * Pause a four-area Discovery bundle: a calm break, or "finish later". Idempotent
 * and NEVER scored — the server records the pause, bumps the break count, and
 * re-persists coverage. `deferSection` (the current section key) skips that
 * section for later. Learner-self is allowed, like the other run writes.
 */
export const pauseAdaptiveBaseline = async (
  learnerId: ID,
  sessionId: string,
  reason: "break" | "finish_later",
  deferSection?: string,
): Promise<Result<PauseBaselineResult>> =>
  relabelRunWriteError(
    await viaServiceWrite<PauseBaselineResult, PauseBaselineResult>(
      "assessment",
      `/api/baseline/${encodeURIComponent(learnerId)}/pause`,
      {
        method: "POST",
        body: { sessionId, reason, ...(deferSection ? { deferSection } : {}) },
      },
      (w) => w,
      () => unavailable<PauseBaselineResult>(),
    ),
  );

/** GET /api/baseline/:learnerId/state: the run as one canonical state (contract ledger 6.4). */
export type DiscoveryRunState =
  | "waiting"
  | "startable"
  | "in_progress"
  | "paused"
  | "ready_to_finalize"
  | "finalize_blocked"
  | "finalized"
  | "reviewed"
  | "superseded";

export interface DiscoveryStateResult {
  projectionVersion: string;
  learnerId: string;
  state: DiscoveryRunState;
  sessionId: string | null;
  /** The revision finalized from THAT session; null until it exists. */
  profileVersion: number | null;
  profileRevisionId: string | null;
  /** Null for a learner session: a learner is never told why a run waits. */
  blockedReason: string | null;
  blockerCodes: string[];
  runState: string | null;
  /** Set when `state` is `superseded`: the run to use instead. */
  currentSessionId: string | null;
  evaluatedAt: string;
}

export const getDiscoveryState = async (
  learnerId: ID,
  sessionId?: string,
): Promise<Result<DiscoveryStateResult>> =>
  relabelRunWriteError(
    await viaService<DiscoveryStateResult, DiscoveryStateResult>(
      "assessment",
      `/api/baseline/${encodeURIComponent(learnerId)}/state${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ""}`,
      (w) => w,
      () => unavailable<DiscoveryStateResult>(),
    ),
  );

/** The learner's four-area Discovery coverage (contracts DiscoveryBundleCoverage). */
export interface DiscoveryProgressResult {
  discovery: DiscoveryBundleCoverage;
}

/** BX02 / C5 per-subject placement status. SEL/Speech are never banded. */
export type BaselinePlacementStatus =
  | "sufficient"
  | "provisional"
  | "insufficient_items"
  | "not_measured"
  | "deferred"
  | "observation"
  | "placed";

export interface BaselinePlacement {
  subjectKey: string;
  tutorSlug: string | null;
  status: BaselinePlacementStatus;
  reason?: string | null;
  deliveryBand: string | null;
  confidence: number | null;
  itemsSeen: number;
  measuredInLanguage?: string | null;
}

/** K1: recorded when a school-grade baseline replaced the PreK observational interim. */
export interface BaselinePrekTransition {
  at: string;
  /** The PreK observation statuses at the moment of transition (shown as history, never a band). */
  prekObservationStatuses: Record<string, string>;
}

export interface BaselinePlacementsResult {
  learnerId: string;
  gradeBand: string | null;
  baselineCompletedAt: string | null;
  placements: BaselinePlacement[];
  /**
   * K1: the band the learner was MEASURED at ("PRE_K" while the PreK
   * interim serves K; the grade band afterwards). The K parent progress
   * surface mounts when this reads "K".
   */
  measuredBand: string | null;
  /** K1: per-subject placement status map as stored. */
  deliveryLevelsStatus: Record<string, string>;
  /** K1: set once the learner came up from PreK; the parent surface then also shows the PreK picture. */
  transitionedFromPreK: BaselinePrekTransition | null;
  /** K1: "baseline_theta" | "prek_observational_interim" | …; null before any placement. */
  placementSource: string | null;
}

/** BX02 "here is where you start": one row per tutor subject (K1 additive provenance fields). */
export const getBaselinePlacements = async (
  learnerId: ID,
): Promise<Result<BaselinePlacementsResult>> =>
  viaService<BaselinePlacementsResult, BaselinePlacementsResult>(
    "assessment",
    `/api/baseline/${encodeURIComponent(learnerId)}/placements`,
    (w) => ({
      learnerId: w?.learnerId ?? learnerId,
      gradeBand: w?.gradeBand ?? null,
      baselineCompletedAt: w?.baselineCompletedAt ?? null,
      placements: Array.isArray(w?.placements) ? w.placements : [],
      measuredBand: w?.measuredBand ?? w?.gradeBand ?? null,
      deliveryLevelsStatus:
        w?.deliveryLevelsStatus && typeof w.deliveryLevelsStatus === "object" ? w.deliveryLevelsStatus : {},
      transitionedFromPreK:
        w?.transitionedFromPreK && typeof w.transitionedFromPreK.at === "string"
          ? {
              at: w.transitionedFromPreK.at,
              prekObservationStatuses: w.transitionedFromPreK.prekObservationStatuses ?? {},
            }
          : null,
      placementSource: w?.placementSource ?? null,
    }),
    () => unavailable<BaselinePlacementsResult>(),
  );

/** Read the learner's four-area Discovery coverage (NO levels; learner-safe). */
export const getDiscoveryProgress = async (
  learnerId: ID,
): Promise<Result<DiscoveryProgressResult>> =>
  viaService<DiscoveryProgressResult, DiscoveryProgressResult>(
    "assessment",
    `/api/baseline/${encodeURIComponent(learnerId)}/discovery`,
    (w) => w,
    () => unavailable<DiscoveryProgressResult>(),
  );

/**
 * Typed finalize-failure classification (red-team AIVO P0 §E) — the ONE
 * mapping both runners use so no failure class ever collapses back into a
 * generic retry card. `ref` is the sanitized support reference: the server's
 * AIVO-BL-… when it sent one, else the transport's AIVO-SVC-<status>.
 */
export type FinalizeFailure =
  | { kind: "prerequisites"; readiness: Record<string, unknown> | null; ref: string | null }
  | { kind: "sessionExpired"; ref: string | null }
  | { kind: "notAuthorized"; ref: string | null }
  | { kind: "sessionMissing"; ref: string | null }
  | { kind: "bankIntegrity"; ref: string | null }
  | { kind: "gradeUnresolvable"; ref: string | null }
  | { kind: "transaction"; retryable: true; ref: string | null }
  | { kind: "unavailable"; ref: string | null };

export function finalizeFailureFrom(
  error: { code?: string; ref?: string; details?: Record<string, unknown> } | undefined | null,
): FinalizeFailure {
  const serverRef = typeof error?.details?.ref === "string" ? (error.details.ref as string) : null;
  const ref = serverRef ?? error?.ref ?? null;
  switch (error?.code) {
    case BASELINE_PREREQUISITES_INCOMPLETE:
      return {
        kind: "prerequisites",
        readiness: readinessFromBaselineError(error as { code: string; details?: Record<string, unknown> }),
        ref,
      };
    case BASELINE_BANK_INTEGRITY_ERROR:
      return { kind: "bankIntegrity", ref };
    case BASELINE_GRADE_UNRESOLVABLE:
      return { kind: "gradeUnresolvable", ref };
    case "SVC_401":
      return { kind: "sessionExpired", ref };
    case "SVC_403":
      return { kind: "notAuthorized", ref };
    case "SVC_404":
      return { kind: "sessionMissing", ref };
    case "SVC_502":
    case "SVC_503":
    case "SERVICE_UNREACHABLE":
    case "SERVICE_UNCONFIGURED":
    case "ADAPTIVE_BASELINE_UNAVAILABLE":
      return { kind: "unavailable", ref };
    case BASELINE_FINALIZE_FAILED:
    case "SVC_500":
    default:
      // A rolled-back transaction (and anything unclassified) is safely
      // retryable against the SAME session — finalize is idempotent.
      return { kind: "transaction", retryable: true, ref };
  }
}
