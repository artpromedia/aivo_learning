/**
 * Canonical SPED roll-up definitions (WS-E reconciliation).
 *
 * The district IEP KPI, the district SPED roll-up, and the school-level
 * SPED workspace must count the SAME things with the SAME predicates, or
 * the dashboard drifts against itself (a district total that isn't the sum
 * of its schools is indistinguishable from a data outage to a customer).
 * Every consumer imports these constants instead of re-declaring windows
 * and status literals; the reconciliation tests assert the aggregates
 * agree with direct SQL controls built from the same values.
 */

/**
 * Early-warning window for "IEP reviews due soon" — identical for the
 * school SPED workspace and the district roll-up (~4 months).
 */
export const SPED_REVIEW_WINDOW_DAYS = 120;

/**
 * How far back an overdue review is still counted as "upcoming/overdue"
 * rather than historical noise.
 */
export const SPED_REVIEW_LOOKBACK_DAYS = 365;

/** Status literal that makes an IEP goal count as active. */
export const SPED_ACTIVE_GOAL_STATUS = "active";

/** Status literal that makes a caseload assignment count as active. */
export const SPED_ACTIVE_CASELOAD_STATUS = "active";

/** Status literal that makes an intervention count as active. */
export const SPED_ACTIVE_INTERVENTION_STATUS = "active";

/**
 * Lifecycle state an IEP profile must hold for its review date to count —
 * drafts and archived profiles never enter the review roll-up.
 */
export const SPED_COUNTABLE_IEP_LIFECYCLE = "finalised";

/**
 * Deterministic per-school preview shipped inside the district overview:
 * the top N schools ordered by (activeIepGoals DESC, activeCaseload DESC,
 * schoolId ASC). District TOTALS are always computed over every school —
 * the preview never truncates a total; `bySchoolTotal` reports how many
 * schools carry any SPED activity so the console can label the preview
 * honestly ("top 12 of 480 schools").
 */
export const SPED_BY_SCHOOL_PREVIEW_LIMIT = 12;
