/**
 * Read-model projection helpers (pure core).
 *
 * `wordedProgressStatus` renders a goal-progress status as a family-facing
 * sentence fragment — the family overview projection NEVER surfaces a bare
 * number or an internal status code. `suppressSmallCohort` is the district
 * summary's small-cohort privacy rule: any aggregate count in the open
 * interval (0, 10) is replaced with a null count and a stated reason rather
 * than potentially re-identifying a single learner.
 */
import type { GoalProgressStatus } from "@aivo/iep-contracts";

const FAMILY_STATUS_WORDING: Record<GoalProgressStatus, string> = {
  insufficient_data: "not enough data has been collected yet to say",
  on_track: "on track",
  accelerating: "progressing faster than expected",
  monitor: "showing mixed results and being watched closely",
  below_expected: "below where the team expected at this point",
  regressing: "showing some regression",
  mastered: "met",
  maintaining: "being maintained since it was met",
  access_barrier: "not able to be judged right now because of an access barrier",
  measurement_plan_invalid: "not able to be computed right now (the measurement plan needs review)",
};

/** Worded-only progress phrasing for the family/guardian projection — never a bare status code or number. */
export function wordedProgressStatus(status: GoalProgressStatus): string {
  return FAMILY_STATUS_WORDING[status];
}

export interface CohortCount {
  count: number | null;
  unavailableReason?: "suppressed_small_cohort";
}

/** District-aggregate cohort-suppression rule: 1..9 is suppressed; 0 and >=10 pass through. */
export function suppressSmallCohort(n: number): CohortCount {
  if (n > 0 && n < 10) return { count: null, unavailableReason: "suppressed_small_cohort" };
  return { count: n };
}

/**
 * Nominal calendar-day length of a measurement plan's cadence period — used
 * ONLY to judge observation freshness for the evidence-readiness read model
 * (a rough "is data going stale" signal, never a substitute for the
 * measurement plan's own decision rule).
 */
export function cadencePeriodDays(period: "daily" | "weekly" | "biweekly" | "monthly" | "quarterly"): number {
  switch (period) {
    case "daily":
      return 1;
    case "weekly":
      return 7;
    case "biweekly":
      return 14;
    case "monthly":
      return 30;
    case "quarterly":
      return 90;
  }
}
