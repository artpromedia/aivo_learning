/**
 * recommendation-svc Prometheus metrics.
 *
 * All series are registered against the process-wide @aivo/observability
 * registry, so they are exported by the existing GET /metrics endpoint that
 * `registerObservabilityPlugin(app, "recommendation-svc")` already installs
 * in server.ts — no extra route is needed.
 *
 * Instrumented seams:
 *   - decision outcomes (accept/amend/decline, by verified actor role),
 *   - durable-apply failures (typed saga reasons; the FAILED-with-receipt
 *     path),
 *   - stale-base-version conflicts (the 409 that leaves the row PENDING),
 *   - non-decision care-team engagements (acknowledge/comment/observation/
 *     suggest_review, by verified relationship).
 */
import { createCounter } from "@aivo/observability";

/** One finalized decision (approved | amended | declined), by verified role. */
export const recommendationDecisionsTotal = createCounter("recommendation_decisions_total", [
  "action",
  "role",
]);

/** Durable apply ended FAILED, by machine reason (bounded — see below). */
export const recommendationApplyFailuresTotal = createCounter(
  "recommendation_apply_failures_total",
  ["reason"],
);

/** A decision hit a stale base profile version → 409, row left PENDING. */
export const recommendationStaleConflictsTotal = createCounter(
  "recommendation_stale_conflicts_total",
);

/** Non-decision engagements persisted, by kind × verified relationship. */
export const recommendationEngagementsTotal = createCounter(
  "recommendation_engagements_total",
  ["kind", "role"],
);

const REASON_TOKEN = /^[a-z0-9_:.]{1,80}$/;

/**
 * Label-cardinality guard: the saga's typed reasons ("tenant_mismatch",
 * "stale_base_profile_version", …) pass through; arbitrary exception
 * messages collapse to "exception" so a crash cannot mint unbounded series.
 */
export function boundedFailureReason(reason: string): string {
  return REASON_TOKEN.test(reason) ? reason : "exception";
}
