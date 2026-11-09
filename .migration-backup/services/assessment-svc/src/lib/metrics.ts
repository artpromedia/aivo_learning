/**
 * assessment-svc Prometheus metrics (ADR 0014 phases 8/10).
 *
 * All series are registered against the process-wide @aivo/observability
 * registry, so they are exported by the existing GET /metrics endpoint that
 * `registerObservabilityPlugin(app, "assessment-svc")` already installs in
 * src/index.ts — no extra route is needed.
 *
 * Instrumented surfaces:
 *   - the canonical readiness resolver (evaluations, per-requirement status,
 *     expirations),
 *   - the start/finalize/legacy gates (blocked decisions by machine reason),
 *   - the canonical adult-submission routes (sync outcomes + lag to the
 *     canonical row),
 *   - requirement waivers,
 *   - the LLM item-presentation pipeline (serves by source mode/model,
 *     failures by gate, generation latency).
 */
import { createCounter, createHistogram } from "@aivo/observability";

/** One resolver evaluation (loadBaselineReadiness) completed. */
export const baselineReadinessEvaluationsTotal = createCounter(
  "baseline_readiness_evaluations_total",
);

/** A server gate refused start/finalize; one increment per blocker reason. */
export const baselineReadinessBlockedTotal = createCounter("baseline_readiness_blocked_total", [
  "reason",
]);

/** Requirement entries observed per evaluation, labeled role x status. */
export const baselineRequirementStatusTotal = createCounter("baseline_requirement_status_total", [
  "role",
  "status",
]);

/** Requirement entries whose anchoring invite/relationship is expired. */
export const requirementExpiredTotal = createCounter("requirement_expired_total", ["role"]);

/** Canonical adult-submission outcomes (parent/caregiver/teacher/therapist). */
export const assessmentSubmissionSyncTotal = createCounter("assessment_submission_sync_total", [
  "role",
  "status",
]);

/**
 * Seconds from the client-declared submission instant (clientSubmittedAt,
 * when the caller provides one) — else from request arrival — to the
 * committed canonical row.
 */
export const canonicalSubmissionLagSeconds = createHistogram(
  "canonical_submission_lag_seconds",
  [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 300, 900],
  ["role"],
);

/** Requirement waivers granted, by requirement source x actor role. */
export const policyWaiverTotal = createCounter("policy_waiver_total", ["source", "role"]);

/**
 * WS4 — the pool-personalization flag asked for AI generation but psychometric
 * governance refused (or generation failed), so the reviewed calibrated bank
 * served instead. Labeled by machine reason; the alerting surface for the
 * "AI personalization fallback rate" mission metric.
 */
export const baselinePersonalizationFallbackTotal = createCounter(
  "baseline_personalization_fallback_total",
  ["reason"],
);

/**
 * WS4 — uncalibrated generated items structurally excluded from a session's
 * theta-eligible bank at start (held for offline calibration instead).
 */
export const baselineUncalibratedExcludedTotal = createCounter(
  "baseline_uncalibrated_excluded_total",
  ["surface"],
);

/** Baseline item serves persisted to baseline_generated_items. */
export const assessmentGenerationTotal = createCounter("assessment_generation_total", [
  "source_mode",
  "model",
]);

/** Presentation-pipeline failures, by failed gate / typed failure reason. */
export const assessmentGenerationFailureTotal = createCounter(
  "assessment_generation_failure_total",
  ["gate"],
);

/** Wall-clock latency of one ai-svc present-item generation attempt. */
export const assessmentGenerationLatencySeconds = createHistogram(
  "assessment_generation_latency_seconds",
  [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 30],
);

/** Record the canonical-submission lag with a role label. */
export function recordCanonicalSubmissionLag(role: string, startedAtMs: number): void {
  const lag = (Date.now() - startedAtMs) / 1000;
  if (Number.isFinite(lag) && lag >= 0) {
    canonicalSubmissionLagSeconds.record(lag, { role });
  }
}

/**
 * Baseline finalization outcomes, by kind: finalized | already_finalized |
 * blocked | bank_integrity | grade_unresolvable | failed. The denominator
 * for the finalize-reliability SLO (red-team AIVO P0).
 */
export const baselineFinalizeOutcomeTotal = createCounter("baseline_finalize_outcome_total", [
  "outcome",
]);

/**
 * Finalization transaction failures by ACTIVE STAGE (readiness_recheck …
 * audit) — turns "finalize 500s" into "which write fails", without a log dive.
 */
export const baselineFinalizeFailureTotal = createCounter("baseline_finalize_failure_total", [
  "stage",
]);

/**
 * Reconciliation-worker sweeps over completed-but-unfinalized sessions,
 * by per-session outcome (same vocabulary as baseline_finalize_outcome_total).
 */
export const baselineFinalizeReconcileTotal = createCounter("baseline_finalize_reconcile_total", [
  "outcome",
]);
