/**
 * learning-svc Prometheus metrics (ADR 0014 Decision 6 — Phase 12
 * observability for the lesson-source domain).
 *
 * All series register against the process-wide @aivo/observability registry,
 * so they are exported by the existing GET /metrics endpoint that
 * `registerObservabilityPlugin(app, "learning-svc")` installs in
 * src/index.ts — no extra route is needed.
 *
 * Instrumented surfaces (counting at serve-decision points that already
 * exist — the metrics NEVER change serving behavior):
 *   - every committed lesson serve, labeled by the honest source mode that
 *     was persisted on the lesson_sessions row (generated / authored /
 *     authored_fallback), the model that wrote the script (or "none"), and
 *     the tutor;
 *   - every typed generation failure from resolveLeveledTemplate, by gate
 *     (flag_off / quality_gate_failed / invalid_json / schema_invalid /
 *     ai_unreachable / cached_invalid);
 *   - every authored_fallback serve, by its typed reason;
 *   - every start refused with a typed 503 (paused / generation unavailable);
 *   - wall-clock latency of one ai-svc generation attempt (cache hits are
 *     not generation attempts and record nothing).
 *
 * Label cardinality is bounded by construction: source modes and failure
 * reasons are closed unions, model names come from the ai-svc model policy,
 * and tutor slugs are the fixed tutor catalogue.
 */
import { createCounter, createGauge, createHistogram } from "@aivo/observability";
import type { LessonGenerationFailureReason } from "../services/lesson-script-generator.js";

/** One lesson serve committed (session row + lesson.source_served event). */
export const lessonGenerationTotal = createCounter("lesson_generation_total", [
  "source_mode",
  "model",
  "tutor",
]);

/** One typed generation failure from the leveled-script resolver, by gate. */
export const lessonGenerationFailureTotal = createCounter("lesson_generation_failure_total", [
  "gate",
]);

/** One authored_fallback serve (llm_preferred degradation), by typed reason. */
export const lessonAuthoredFallbackTotal = createCounter("lesson_authored_fallback_total", [
  "reason",
]);

/** A legacy authored serve that passed the participation gate only on the advisory ratio rule, by tutor and source. */
const lessonParticipationAdvisoryTotal = createCounter("lesson_participation_advisory_total", [
  "tutor",
  "content_source",
]);

/** Wall-clock latency of one ai-svc lesson-script generation attempt. */
export const lessonGenerationLatencySeconds = createHistogram(
  "lesson_generation_latency_seconds",
  [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 30, 60],
);

/**
 * The closed source-mode union persisted on lesson_sessions.contentSource.
 * Anything outside it is a producer bug — counted as "unknown" so the
 * UnknownLessonSourceModeServed alert fires instead of the series silently
 * fragmenting.
 */
const KNOWN_SOURCE_MODES: ReadonlySet<string> = new Set([
  "generated",
  "authored",
  "authored_variant",
  "authored_fallback",
]);

/** Count one committed lesson serve at the session-insert decision point. */
export function recordLessonServe(args: {
  contentSource: string;
  contentModel: string | null;
  tutorSlug: string;
}): void {
  lessonGenerationTotal.increment(1, {
    source_mode: KNOWN_SOURCE_MODES.has(args.contentSource) ? args.contentSource : "unknown",
    model: args.contentModel ?? "none",
    tutor: args.tutorSlug,
  });
}

/**
 * WS7 — a typed content_variant_unavailable refusal: no certified authored
 * variant matched the learner's reading demand and the default passage
 * measurably breached it, so nothing was served and one open
 * content_variant_requests row exists. The "missing authored content
 * variant" alert reads this series.
 */
const contentVariantRefusalsTotal = createCounter("content_variant_refusals_total", ["tutor"]);

export function recordContentVariantRefusal(tutorSlug: string): void {
  contentVariantRefusalsTotal.increment(1, { tutor: tutorSlug });
}

/**
 * C10 — a lesson start that was refused with a typed 503 instead of being
 * served: `lesson_generation_paused` (a configured llm mode held by the kill
 * switch) or `lesson_generation_unavailable` (llm_required and generation
 * failed). Neither ever serves an authored substitute, so both are
 * learner-visible unavailability and are counted separately from serves.
 * `reason` is a closed code (generation_paused, or the typed generation
 * failure reason).
 */
const lessonServingRefusalTotal = createCounter("lesson_serving_refusal_total", [
  "code",
  "reason",
  "tutor",
]);

export function recordLessonServingRefusal(args: { code: string; reason: string; tutorSlug: string }): void {
  lessonServingRefusalTotal.increment(1, { code: args.code, reason: args.reason, tutor: args.tutorSlug });
}

/** Count one typed generation failure (gate = the typed failure reason). */
export function recordLessonGenerationFailure(gate: LessonGenerationFailureReason): void {
  lessonGenerationFailureTotal.increment(1, { gate });
}

/** Count one authored_fallback serve with its mandatory typed reason. */
export function recordAuthoredFallback(reason: LessonGenerationFailureReason): void {
  lessonAuthoredFallbackTotal.increment(1, { reason });
}

/** Record one legacy authored serve that passed participation only on the advisory ratio rule. */
export function recordParticipationAdvisory(tutor: string, contentSource: string): void {
  lessonParticipationAdvisoryTotal.increment(1, { tutor, content_source: contentSource });
}

/** Record one generation attempt's wall-clock latency (seconds). */
export function recordLessonGenerationLatency(startedAtMs: number): void {
  const seconds = (Date.now() - startedAtMs) / 1000;
  if (Number.isFinite(seconds) && seconds >= 0) {
    lessonGenerationLatencySeconds.record(seconds);
  }
}

// ---------------------------------------------------------------------------
// Personalized Lesson Explainer (ADR 0017). Privacy-safe by construction:
// labels are closed unions (outcome, typed reason, event type, surface) and
// the fixed tutor catalogue — never learner/session/tenant identity.
// ---------------------------------------------------------------------------

/** One explainer serve decision at prepare (ready / retired_cell). */
export const lessonExplainerServesTotal = createCounter("lesson_explainer_serves_total", [
  "outcome",
  "tutor",
  "cache",
]);

/** One typed composition failure (descriptor absent; lesson unaffected). */
export const lessonExplainerComposeFailuresTotal = createCounter(
  "lesson_explainer_compose_failures_total",
  ["reason"],
);

/** One accepted engagement event, by type and surface. */
export const lessonExplainerPlaybackTotal = createCounter("lesson_explainer_playback_total", [
  "event",
  "surface",
]);

export function recordExplainerServe(args: {
  outcome: "ready" | "retired_cell";
  tutorSlug: string;
  cacheHit: boolean;
}): void {
  lessonExplainerServesTotal.increment(1, {
    outcome: args.outcome,
    tutor: args.tutorSlug,
    cache: args.cacheHit ? "hit" : "miss",
  });
}

export function recordExplainerComposeFailure(reason: string): void {
  lessonExplainerComposeFailuresTotal.increment(1, { reason });
}

const KNOWN_EXPLAINER_SURFACES: ReadonlySet<string> = new Set(["web", "phone", "tablet", "pad"]);

export function recordExplainerPlayback(args: { eventType: string; surface: string }): void {
  lessonExplainerPlaybackTotal.increment(1, {
    event: args.eventType,
    surface: KNOWN_EXPLAINER_SURFACES.has(args.surface) ? args.surface : "web",
  });
}

// ---------------------------------------------------------------------------
// Generated-lesson reserve (services/lesson-reserve.ts). Labels are closed
// unions (format, typed reason, trigger) and the fixed tutor / subject
// catalogues: never a learner, session, tenant or generation id.
// ---------------------------------------------------------------------------

/** One reserve lesson served because a fresh generation failed or ran past its deadline. */
const lessonReserveClaimedTotal = createCounter("lesson_reserve_claimed_total", ["tutor", "format", "cause"]);
/** A fresh generation failed and no matching reserve lesson was ready (the 503 "preparing" state). */
const lessonReserveEmptyTotal = createCounter("lesson_reserve_empty_total", ["tutor", "format"]);
/** Reserve lessons invalidated (never served), by typed reason. */
const lessonReserveInvalidatedTotal = createCounter("lesson_reserve_invalidated_total", ["reason"]);
/** Reserve lessons generated (stored) or refused by a gate (not stored), by trigger. */
const lessonReserveFilledTotal = createCounter("lesson_reserve_filled_total", ["outcome", "trigger", "format"]);
/** Outcomes of generated and reserve candidates in the prepare gate. */
const lessonPrepareGateAttemptsTotal = createCounter("lesson_prepare_gate_attempts_total", ["tutor", "candidate", "outcome"]);

export function recordPrepareGateAttempt(args: {
  tutorSlug: string;
  candidate: "generated" | "reserve";
  outcome: "passed" | "content_rejected" | "refused" | "unavailable";
}): void {
  lessonPrepareGateAttemptsTotal.increment(1, { tutor: args.tutorSlug, candidate: args.candidate, outcome: args.outcome });
}

/** Reserve candidates withheld by the served-lesson gate before stocking. */
const lessonReserveReviewRefusedTotal = createCounter("lesson_reserve_review_refused_total", ["trigger", "format"]);
/**
 * Reserve depth per subject (platform health view; no learner ids in any label).
 * Rendered WITHOUT a service prefix as `lesson_reserve_depth{subject,measure}`:
 *  - ready_lessons (and its legacy alias ready_days): ready lessons summed over pairs;
 *  - pairs_below_floor: learner/tutor pairs below RESERVE_MIN_LESSONS
 *    (the LessonReserveDepthLow alert);
 *  - min_ready_lessons: the lowest ready depth of any one learner/tutor pair.
 * Updated by every reserve sweep (15 min) and by the platform health route.
 */
export const lessonReserveDepth = createGauge("lesson_reserve_depth", ["subject", "measure"]);

export function recordReserveClaimed(args: { tutorSlug: string; format: string; cause: "fresh_failed" | "fresh_deadline" | "stored_first" }): void {
  lessonReserveClaimedTotal.increment(1, { tutor: args.tutorSlug, format: args.format, cause: args.cause });
}

export function recordReserveEmpty(args: { tutorSlug: string; format: string }): void {
  lessonReserveEmptyTotal.increment(1, { tutor: args.tutorSlug, format: args.format });
}

export function recordReserveInvalidated(reason: string, count = 1): void {
  if (count > 0) lessonReserveInvalidatedTotal.increment(count, { reason });
}

export function recordReserveFill(args: { outcome: "stored" | "gate_refused"; trigger: string; format: string }): void {
  lessonReserveFilledTotal.increment(1, args);
}

export function recordReserveReviewRefused(args: { trigger: string; format: string }): void {
  lessonReserveReviewRefusedTotal.increment(1, args);
}

/**
 * Audit V3: outcomes of the envelope gate run measure-only (unified gates off,
 * a measure flag on). Never a refusal. A failure counts once per failed gate;
 * every other outcome counts once with gate="none". Gate ids are the runner's
 * closed set; anything else is counted as "other".
 */
const lessonEnvelopeGateMeasuredTotal = createCounter("aivo_lesson_envelope_gate_measured_total", ["path", "outcome", "gate"]);
const MEASURED_GATE_ID_RE = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;

export type EnvelopeGateMeasuredPath = "lesson_shell" | "studio_reserve";
export type EnvelopeGateMeasuredOutcome = "passed" | "failed" | "error" | "skipped_busy";

export function recordEnvelopeGateMeasured(args: {
  path: EnvelopeGateMeasuredPath;
  outcome: EnvelopeGateMeasuredOutcome;
  failedGates?: readonly string[];
}): void {
  const gates = args.outcome === "failed" ? [...new Set(args.failedGates ?? [])].slice(0, 8) : [];
  if (gates.length === 0) {
    lessonEnvelopeGateMeasuredTotal.increment(1, { path: args.path, outcome: args.outcome, gate: "none" });
    return;
  }
  for (const gate of gates) {
    lessonEnvelopeGateMeasuredTotal.increment(1, { path: args.path, outcome: args.outcome, gate: MEASURED_GATE_ID_RE.test(gate) ? gate : "other" });
  }
}
