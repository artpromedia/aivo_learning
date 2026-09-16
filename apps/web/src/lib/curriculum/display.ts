/**
 * The display boundary for GEN-ED curriculum backend vocabulary (audit
 * UI-STR-03).
 *
 * The parent Curriculum hub used to render persisted enum values straight into
 * the page — `row.source.status`, `row.request.status`, `v.status` — and ran
 * degradation reasons and affiliation change types through a `humanizeReason()`
 * that replaced underscores with spaces and capitalised the result. Swapping
 * punctuation in a machine code is not translation and it is not product
 * copywriting: "No school pacing plan" is still the resolver's vocabulary, and
 * it is English on every screen in every language.
 *
 * This module maps each stable domain code to a MESSAGE KEY. Three rules hold
 * throughout:
 *
 *  1. The stored value is never changed. These helpers are for display only;
 *     routing, persistence, comparisons and API contracts keep the raw code.
 *  2. An unrecognised value stays honestly unknown. It never becomes
 *     "Connected", "Published" or "Complete" — inferring health from a value we
 *     do not recognise is exactly the lie the hub is built to avoid.
 *  3. The code sets below are the values the services actually write, listed so
 *     a new backend state shows up as a review item (the exhaustiveness tests
 *     in __tests__/curriculum-display.test.ts fail on an unmapped known code)
 *     rather than silently reaching a parent as a raw enum.
 */

/* ------------------------------- source status ------------------------------ */

/** `CURRICULUM_SOURCE_STATUSES` (packages/aivo-intelligence-contracts). */
export const CURRICULUM_SOURCE_STATUSES = [
  "published",
  "legacy_active_upload",
  "standards_catalogue",
  "parent_selected",
  "fallback",
] as const;
export type CurriculumSourceStatus = (typeof CURRICULUM_SOURCE_STATUSES)[number];

/* ------------------------------ request status ------------------------------ */

/** Statuses family-svc's curriculum-requests route persists. */
export const CURRICULUM_REQUEST_STATUSES = [
  "SENT",
  "DELIVERED",
  "ACCEPTED",
  "DECLINED",
  "IN_PROGRESS",
  "NEEDS_REVIEW",
  "PUBLISHED",
  "CANCELLED",
  "EXPIRED",
] as const;
export type CurriculumRequestStatus = (typeof CURRICULUM_REQUEST_STATUSES)[number];

/* ------------------------------ version status ------------------------------ */

/** Statuses the curriculum-workspace lifecycle writes onto a version row. */
export const CURRICULUM_VERSION_STATUSES = [
  "DRAFT",
  "PARSING",
  "NEEDS_REVIEW",
  "APPROVED",
  "PUBLISHED",
  "ARCHIVED",
] as const;
export type CurriculumVersionStatus = (typeof CURRICULUM_VERSION_STATUSES)[number];

/* --------------------------- degradation reasons ---------------------------- */

/** Reasons brain-svc's curriculum resolver attaches to a degraded resolution. */
export const CURRICULUM_DEGRADATION_REASONS = [
  "schooling_mode_unclassified",
  "no_school_pacing_plan",
  "no_school_calendar",
  "no_authoritative_curriculum_source",
  "no_catalogue_units_for_grade",
  "no_next_grade_catalogue_units",
  "degraded",
  "degraded_fallback",
  "grade_level_fallback",
  "resolver_unavailable",
  "resolver_error",
  "standard_validation_unavailable",
  "catalogue_unavailable_standards_dropped",
] as const;
export type CurriculumDegradationReason = (typeof CURRICULUM_DEGRADATION_REASONS)[number];

/**
 * Reasons a retry can actually change, mirroring identity/brain-svc's
 * `RETRYABLE_DEGRADATION_REASONS`. Everything else is a data or state fact, so
 * offering "try again" for it would promise an action that cannot help.
 */
export const RETRYABLE_DEGRADATION_REASONS: ReadonlySet<string> = new Set([
  "resolver_unavailable",
  "resolver_error",
  "standard_validation_unavailable",
  "catalogue_unavailable_standards_dropped",
]);

/* ------------------------------- change types ------------------------------- */

/** Affiliation history change types identity-svc records. */
export const AFFILIATION_CHANGE_TYPES = [
  "confirmed",
  "disputed",
  "mode_changed",
  "school_changed",
  "district_changed",
] as const;
export type AffiliationChangeType = (typeof AFFILIATION_CHANGE_TYPES)[number];

/* -------------------------------- source types ------------------------------ */

/** Source types the hub resolves, each with reviewed copy under `sources.*`. */
export const CURRICULUM_SOURCE_TYPES = [
  "teacher_uploaded_plan",
  "school_curriculum",
  "district_curriculum",
  "jurisdictional_curriculum",
  "homeschool_framework",
  "grade_level_fallback",
] as const;
export type CurriculumSourceType = (typeof CURRICULUM_SOURCE_TYPES)[number];

/* ----------------------------- education context ---------------------------- */

/** Setup facts the resolved education context can report as missing. */
export const EDUCATION_CONTEXT_FACTS = [
  "schooling_mode",
  "affiliation",
  "subject_sources",
  "academic_year",
  "curriculum_framework",
  "schedule_rhythm",
] as const;
export type EducationContextFact = (typeof EDUCATION_CONTEXT_FACTS)[number];

/* --------------------------------- resolution ------------------------------- */

/**
 * A display decision for one backend value.
 *
 * `known: false` is a first-class outcome, not an error: the caller renders the
 * unknown state's own copy and — where it matters — reports the unrecognised
 * code so a new backend state is noticed. The raw `code` travels with it so
 * diagnostics and test IDs keep the truth.
 */
export interface CodeDisplay<T extends string> {
  known: boolean;
  /** The message key under the caller's namespace, when `known`. */
  messageKey: string | null;
  /** The original persisted value, unchanged. */
  code: string;
  value: T | null;
}

function display<T extends string>(
  codes: readonly T[],
  namespace: string,
  code: string | null | undefined,
): CodeDisplay<T> {
  const raw = (code ?? "").trim();
  const known = (codes as readonly string[]).includes(raw);
  return {
    known,
    messageKey: known ? `${namespace}.${raw}` : null,
    code: raw,
    value: known ? (raw as T) : null,
  };
}

export const sourceStatusDisplay = (code: string | null | undefined) =>
  display(CURRICULUM_SOURCE_STATUSES, "sourceStatus", code);

export const requestStatusDisplay = (code: string | null | undefined) =>
  display(CURRICULUM_REQUEST_STATUSES, "requestStatus", code);

export const versionStatusDisplay = (code: string | null | undefined) =>
  display(CURRICULUM_VERSION_STATUSES, "versionStatus", code);

export const degradationReasonDisplay = (code: string | null | undefined) =>
  display(CURRICULUM_DEGRADATION_REASONS, "degradationReason", code);

export const changeTypeDisplay = (code: string | null | undefined) =>
  display(AFFILIATION_CHANGE_TYPES, "changeType", code);

export const sourceTypeDisplay = (code: string | null | undefined) =>
  display(CURRICULUM_SOURCE_TYPES, "sources", code);

export const contextFactDisplay = (code: string | null | undefined) =>
  display(EDUCATION_CONTEXT_FACTS, "facts", code);

/* ----------------------------------- tones ---------------------------------- */

export type CurriculumTone = "success" | "warning" | "error" | "neutral" | "info";

/**
 * Badge tone per version status. A status we do not recognise is NEUTRAL — a
 * green badge for an unknown value would claim a publish that may not have
 * happened. (The page previously compared against a lowercase `"published"`
 * while the service writes `"PUBLISHED"`, so the success tone never applied.)
 */
export const VERSION_STATUS_TONE: Record<CurriculumVersionStatus, CurriculumTone> = {
  DRAFT: "neutral",
  PARSING: "info",
  NEEDS_REVIEW: "warning",
  APPROVED: "info",
  PUBLISHED: "success",
  ARCHIVED: "neutral",
};

/** Badge tone per request status; an open request is never shown as finished. */
export const REQUEST_STATUS_TONE: Record<CurriculumRequestStatus, CurriculumTone> = {
  SENT: "info",
  DELIVERED: "info",
  ACCEPTED: "info",
  DECLINED: "error",
  IN_PROGRESS: "warning",
  NEEDS_REVIEW: "warning",
  PUBLISHED: "success",
  CANCELLED: "neutral",
  EXPIRED: "error",
};

/** True when a degradation reason is worth offering a retry for. */
export const isRetryableDegradation = (code: string | null | undefined): boolean =>
  RETRYABLE_DEGRADATION_REASONS.has((code ?? "").trim());
