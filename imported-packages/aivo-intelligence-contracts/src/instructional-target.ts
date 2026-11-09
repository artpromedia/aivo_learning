/**
 * ResolvedInstructionalTarget — the ONE canonical answer to "what should this
 * learner be taught right now, and on whose authority?".
 *
 * Every instructional runtime (the primary Adaptive Lesson Shell, general
 * sessions, tutor sessions, homework companion, assessment generation where
 * class alignment applies, and parent explainability) consumes THIS shape —
 * assembled server-side from the brain-svc curriculum resolver, the
 * integration-svc approved external instructional focus, and the holiday
 * learning domain — instead of re-deriving curriculum independently.
 *
 * Invariants encoded here (syllabus-sync program charter):
 *  - Parsed is not published; imported is not approved.
 *  - Only a human-reviewed PUBLISHED curriculum version may become an
 *    authoritative target (sourceStatus === "published").
 *  - Revoked or disputed sources cannot teach (they never appear here as an
 *    authoritative curriculum; they surface as a typed degradation instead).
 *  - Supplemental classwork never replaces the published curriculum
 *    (externalFocus.focusMode === "supplemental" is an overlay by explicit
 *    request only).
 *  - Failures are typed and observable: an infrastructure error is an
 *    `unavailable` resolution with a retryable degradation — never a silent
 *    grade-level fallback.
 *
 * Zero-dependency module (plain types + `as const` vocabularies) so React
 * Native and other platform-neutral consumers can import it freely. Runtime
 * validation lives in `./schema`.
 */

/* ------------------------- Resolution states --------------------------- */

/**
 * How the resolution ended:
 *  - `resolved`    — an authoritative target was found (curriculum.sourceType
 *                    is stronger than the grade-level fallback).
 *  - `degraded`    — the resolver answered but only a clearly-marked fallback
 *                    (or partial answer) was possible; `degradation` says why.
 *  - `unavailable` — the resolver (or its stores) could not be consulted;
 *                    `degradation` carries a retryable, typed reason. Callers
 *                    must surface this state, never dress it as a resolution.
 */
export const TARGET_RESOLUTION_STATES = ["resolved", "degraded", "unavailable"] as const;
export type TargetResolutionState = (typeof TARGET_RESOLUTION_STATES)[number];

/* ------------------------ Schooling / delivery ------------------------- */

/** Mirrors `learners.schooling_mode` (packages/db) and brain-svc CANONICAL_MODES. */
export const SCHOOLING_MODES = ["in_school", "homeschool", "hybrid", "not_in_school"] as const;
export type SchoolingMode = (typeof SCHOOLING_MODES)[number];

/** Mirrors brain-svc curriculum_resolver DELIVERY_MODES exactly. */
export const TARGET_DELIVERY_MODES = [
  "school_sync",
  "holiday_prep",
  "summer_bridge",
  "homeschool_adaptive",
  "independent_adaptive",
  "hybrid_school",
  "hybrid_home",
  "degraded_fallback",
] as const;
export type TargetDeliveryMode = (typeof TARGET_DELIVERY_MODES)[number];

/* --------------------------- Curriculum leg ---------------------------- */

/** Mirrors brain-svc curriculum_resolver SRC_* precedence vocabulary. */
export const CURRICULUM_TARGET_SOURCES = [
  "teacher_uploaded_plan",
  "school_curriculum",
  "district_curriculum",
  "homeschool_framework",
  "jurisdictional_curriculum",
  "grade_level_fallback",
] as const;
export type CurriculumTargetSource = (typeof CURRICULUM_TARGET_SOURCES)[number];

/**
 * How the winning source is backed. Only `published` may ever render a
 * "connected to your school's curriculum" claim (state-matrix
 * READY_PUBLISHED_CURRICULUM feeds READY_SCHOOL_SYNC).
 * `legacy_active_upload` is the bounded curriculum_uploads compatibility
 * window — it is supplemental-grade authority and must never be presented as
 * a published/connected claim.
 */
export const CURRICULUM_SOURCE_STATUSES = [
  "published",
  "legacy_active_upload",
  "standards_catalogue",
  "parent_selected",
  "fallback",
] as const;
export type CurriculumSourceStatus = (typeof CURRICULUM_SOURCE_STATUSES)[number];

/** Mirrors `curriculum_sources.authority_type` (packages/db, ADR 0043). */
export const CURRICULUM_AUTHORITY_TYPES = [
  "jurisdiction",
  "district",
  "school",
  "classroom_teacher",
  "parent_homeschool",
  "platform",
] as const;
export type CurriculumAuthorityType = (typeof CURRICULUM_AUTHORITY_TYPES)[number];

/** Mirrors `curriculum_sources.verification_status` (dated human decision). */
export const SOURCE_VERIFICATION_STATUSES = [
  "unverified",
  "verified",
  "disputed",
  "revoked",
] as const;
export type SourceVerificationStatus = (typeof SOURCE_VERIFICATION_STATUSES)[number];

/** Mirrors `curriculum_unit_objectives.requirement`. */
export const OBJECTIVE_REQUIREMENTS = ["required", "optional"] as const;
export type ObjectiveRequirement = (typeof OBJECTIVE_REQUIREMENTS)[number];

export interface ResolvedObjective {
  /** `curriculum_unit_objectives.id` — stable, persisted on every lesson. */
  id: string;
  text: string;
  requirement: ObjectiveRequirement;
  cognitiveLevel: string | null;
  /** Internal skill-graph refs this objective maps onto (enrichment, never replacement). */
  skillRefs: readonly string[];
  /** VALIDATED standard codes only — unvalidated codes never reach a lesson. */
  standardCodes: readonly string[];
}

export interface ResolvedCurriculum {
  sourceType: CurriculumTargetSource;
  /** Assignment id / upload id / framework id per sourceType; null for fallback. */
  sourceId: string | null;
  sourceStatus: CurriculumSourceStatus;
  authorityType: CurriculumAuthorityType | null;
  authorityName: string | null;
  verificationStatus: SourceVerificationStatus | null;
  /** Exact PUBLISHED `curriculum_versions.id` pin (null unless assignment-backed). */
  curriculumVersionId: string | null;
  assignmentId: string | null;
  academicYear: string | null;
  termNumber: number | null;
  /** The class grade target — NEVER lowered by learner-profile adaptation. */
  gradeTarget: string | null;
  courseCode: string | null;
  courseName: string | null;
  unitId: string | null;
  unitTitle: string | null;
  /** Objective ids active for the effective date (subset of `objectives`). */
  activeObjectiveIds: readonly string[];
  objectives: readonly ResolvedObjective[];
  /** Catalogue-validated standard codes for the active unit/objectives. */
  validatedStandards: readonly string[];
  effectiveFrom: string | null;
  effectiveTo: string | null;
}

/* ----------------------------- Pacing leg ------------------------------ */

/** Calendar scope hierarchy (Workstream 8): learner override wins downward. */
export const CALENDAR_SCOPES = ["DISTRICT", "SCHOOL", "CLASSROOM", "LEARNER"] as const;
export type CalendarScope = (typeof CALENDAR_SCOPES)[number];

/** Mirrors brain-svc calendar_state classification. */
export const CALENDAR_STATES = ["instruction", "holiday", "summer", "none"] as const;
export type CalendarState = (typeof CALENDAR_STATES)[number];

/** Mirrors `school_calendar_breaks.kind`. */
export const CALENDAR_BREAK_KINDS = ["holiday", "break", "summer"] as const;
export type CalendarBreakKind = (typeof CALENDAR_BREAK_KINDS)[number];

export interface ResolvedPacing {
  calendarId: string | null;
  calendarScope: CalendarScope | null;
  pacingPlanId: string | null;
  pacingWeekId: string | null;
  calendarState: CalendarState;
  weekStart: string | null;
  weekEnd: string | null;
  /** Set when the effective date falls inside a calendar break. */
  breakId: string | null;
  breakKind: CalendarBreakKind | null;
}

/* -------------------------- External focus leg ------------------------- */

/**
 * Approved Classroom Sync classwork may prioritize (never replace) the
 * published objective; supplemental items appear ONLY through an explicit
 * supplemental-practice launch.
 */
export const EXTERNAL_FOCUS_MODES = ["priority", "supplemental"] as const;
export type ExternalFocusMode = (typeof EXTERNAL_FOCUS_MODES)[number];

/** Review states that may reach a learner runtime (of the alignment gate). */
export const RUNTIME_ALIGNMENT_STATUSES = ["APPROVED", "EDITED", "SUPPLEMENTAL"] as const;
export type RuntimeAlignmentStatus = (typeof RUNTIME_ALIGNMENT_STATUSES)[number];

/** Mirrors `external_courses.provider`. */
export const EXTERNAL_PROVIDERS = ["google_classroom", "canvas_lms", "schoology"] as const;
export type ExternalProvider = (typeof EXTERNAL_PROVIDERS)[number];

export interface ResolvedExternalFocus {
  /** `external_classwork_items.id`. */
  sourceItemId: string;
  provider: ExternalProvider;
  courseId: string;
  title: string;
  dueAt: string | null;
  reviewStatus: RuntimeAlignmentStatus;
  focusMode: ExternalFocusMode;
  /** Queue priority reason, verbatim: TEACHER_PINNED | DUE_SOON | NEW_MATERIAL | CURRICULUM_ACTIVE | FALLBACK. */
  rationale: string;
  /** Canonical objective ids this item's alignment maps to (may be empty). */
  objectiveIds: readonly string[];
  standardIds: readonly string[];
}

/* ----------------------------- Holiday leg ----------------------------- */

export const HOLIDAY_TARGET_MODES = ["plan_item", "holiday_prep", "summer_bridge"] as const;
export type HolidayTargetMode = (typeof HOLIDAY_TARGET_MODES)[number];

export interface ResolvedHolidayContext {
  /** Approved+active `holiday_learning_plans.id`; null for prep/bridge modes. */
  holidayPlanId: string | null;
  /** The exact `holiday_learning_plan_items.id` being served; null unless plan_item. */
  holidayPlanItemId: string | null;
  mode: HolidayTargetMode;
  /** Prior-unit review is the holiday_prep default. */
  priorUnitReview: boolean;
  upcomingUnitPreview: boolean;
  /** Next-grade work REQUIRES this opt-in — never inferred. */
  summerBridgeOptIn: boolean;
}

/* ---------------------------- Degradation ------------------------------ */

/**
 * Closed vocabulary of typed degradation codes with a retryability
 * classification. UI maps each code to plain language; codes are never
 * invented downstream and never shown raw to learners/parents.
 */
export const TARGET_DEGRADATION_CODES = [
  // Not retryable — the data itself is missing or the state is intentional.
  "learner_not_found",
  "no_authoritative_curriculum_source",
  "no_catalogue_units_for_grade",
  "no_next_grade_catalogue_units",
  "no_school_calendar",
  "no_school_pacing_plan",
  "schooling_mode_unclassified",
  "source_not_eligible",
  "tenant_isolation_rejected",
  "feature_disabled",
  // Retryable — infrastructure or freshness problems.
  "resolver_unavailable",
  "resolver_error",
  "standard_validation_unavailable",
  "catalogue_unavailable_standards_dropped",
  "external_focus_unavailable",
  "sync_stale",
] as const;
export type TargetDegradationCode = (typeof TARGET_DEGRADATION_CODES)[number];

export const RETRYABLE_DEGRADATION_CODES: ReadonlySet<TargetDegradationCode> = new Set([
  "resolver_unavailable",
  "resolver_error",
  "standard_validation_unavailable",
  "catalogue_unavailable_standards_dropped",
  "external_focus_unavailable",
  "sync_stale",
]);

export const isRetryableDegradation = (code: TargetDegradationCode): boolean =>
  RETRYABLE_DEGRADATION_CODES.has(code);

export interface TargetDegradation {
  code: TargetDegradationCode;
  retryable: boolean;
  /** Translation key (states.* namespace) the UI renders — never raw codes. */
  messageKey: string;
}

/* ---------------------------- Provenance ------------------------------- */

export interface TargetProvenance {
  /** Version of the resolver composition that produced this target. */
  resolverVersion: string;
  /** `curriculum_sources` row version/updated marker when assignment-backed. */
  sourceVersion: string | null;
  /** `curriculum_assignments` row identity (id) when assignment-backed. */
  assignmentVersion: string | null;
  /** Classroom Sync run that produced the external focus, when present. */
  externalSyncRunId: string | null;
  /**
   * Stable hash of the canonical identity (see
   * `canonicalTargetIdentity`) so the exact decision can be reconciled later.
   * Format: `sha256:<hex>`; computed server-side.
   */
  resolutionHash: string;
}

/* ------------------------------ The target ----------------------------- */

/** Additive-versioned wire schema for the resolved target. */
export const RESOLVED_TARGET_SCHEMA_VERSION = 1 as const;

export interface ResolvedInstructionalTarget {
  schemaVersion: typeof RESOLVED_TARGET_SCHEMA_VERSION;
  tenantId: string;
  learnerId: string;
  subject: string;
  /** ISO-8601 instant the resolution was computed. */
  resolvedAt: string;
  /** The school-calendar-timezone date the target is effective FOR. */
  effectiveDate: string;
  /** IANA timezone of the effective academic calendar (decides date math). */
  timezone: string;
  resolutionState: TargetResolutionState;
  deliveryMode: TargetDeliveryMode;
  schoolingMode: SchoolingMode | null;
  curriculum: ResolvedCurriculum;
  pacing: ResolvedPacing;
  externalFocus: ResolvedExternalFocus | null;
  holiday: ResolvedHolidayContext | null;
  degradation: TargetDegradation | null;
  provenance: TargetProvenance;
}

/* ------------------------------ Helpers -------------------------------- */

/**
 * Canonical identity string for a resolved target — the exact inputs of the
 * instructional decision, in a stable field order. Services hash this
 * (sha256) into `provenance.resolutionHash`; the contract keeps the encoding
 * pure so web/mobile/python reproduce it byte-for-byte.
 */
export function canonicalTargetIdentity(t: ResolvedInstructionalTarget): string {
  const parts: Array<string | number | null> = [
    t.schemaVersion,
    t.tenantId,
    t.learnerId,
    t.subject,
    t.effectiveDate,
    t.timezone,
    t.resolutionState,
    t.deliveryMode,
    t.schoolingMode,
    t.curriculum.sourceType,
    t.curriculum.sourceId,
    t.curriculum.sourceStatus,
    t.curriculum.curriculumVersionId,
    t.curriculum.assignmentId,
    t.curriculum.unitId,
    [...t.curriculum.activeObjectiveIds].sort().join(","),
    t.pacing.calendarId,
    t.pacing.pacingPlanId,
    t.pacing.pacingWeekId,
    t.externalFocus ? `${t.externalFocus.sourceItemId}:${t.externalFocus.focusMode}` : null,
    t.holiday ? `${t.holiday.mode}:${t.holiday.holidayPlanItemId ?? ""}` : null,
    t.degradation?.code ?? null,
  ];
  return parts.map((p) => (p === null || p === undefined ? "" : String(p))).join("|");
}

/** True when the target is backed by a human-published curriculum version. */
export function isPublishedTarget(t: ResolvedInstructionalTarget): boolean {
  return (
    t.curriculum.sourceStatus === "published" &&
    t.curriculum.curriculumVersionId !== null &&
    t.curriculum.assignmentId !== null
  );
}

/**
 * True when this target may render a school-sync "connected" claim.
 * NEVER derivable from school affiliation alone (charter invariant 3).
 */
export function mayClaimSchoolSync(t: ResolvedInstructionalTarget): boolean {
  return (
    t.resolutionState === "resolved" &&
    isPublishedTarget(t) &&
    (t.curriculum.sourceType === "teacher_uploaded_plan" ||
      t.curriculum.sourceType === "school_curriculum" ||
      t.curriculum.sourceType === "district_curriculum")
  );
}
