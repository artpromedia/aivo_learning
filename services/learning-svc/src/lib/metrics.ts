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
 *   - wall-clock latency of one ai-svc generation attempt (cache hits are
 *     not generation attempts and record nothing).
 *
 * Label cardinality is bounded by construction: source modes and failure
 * reasons are closed unions, model names come from the ai-svc model policy,
 * and tutor slugs are the fixed tutor catalogue.
 */
import { createCounter, createHistogram } from "@aivo/observability";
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

/** Count one typed generation failure (gate = the typed failure reason). */
export function recordLessonGenerationFailure(gate: LessonGenerationFailureReason): void {
  lessonGenerationFailureTotal.increment(1, { gate });
}

/** Count one authored_fallback serve with its mandatory typed reason. */
export function recordAuthoredFallback(reason: LessonGenerationFailureReason): void {
  lessonAuthoredFallbackTotal.increment(1, { reason });
}

/** Record one generation attempt's wall-clock latency (seconds). */
export function recordLessonGenerationLatency(startedAtMs: number): void {
  const seconds = (Date.now() - startedAtMs) / 1000;
  if (Number.isFinite(seconds) && seconds >= 0) {
    lessonGenerationLatencySeconds.record(seconds);
  }
}
