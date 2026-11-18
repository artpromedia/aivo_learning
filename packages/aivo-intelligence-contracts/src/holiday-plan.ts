/**
 * Holiday-learning plan contract — the parent-approved break-learning domain
 * (family-svc owns persistence; brain-svc recommends; learning-svc serves
 * items through the canonical Lesson Shell).
 *
 * Lifecycle (state-matrix.md §C):
 *   DRAFT → APPROVED → ACTIVE ⇄ PAUSED → ENDED
 * Replanning bumps `version` and creates a superseding plan snapshot;
 * completed items and history are preserved byte-identical.
 *
 * Policy invariants carried by this contract:
 *  - No plan becomes active without explicit parent approval.
 *  - Summer next-grade work requires `summerBridgeOptIn` (never inferred).
 *  - Rest days are preserved; a missed day never silently overloads the next.
 *  - Provider-due assignments stay provider-sourced and read-only; AIVO
 *    practice completion is distinct from provider submission state.
 *
 * Zero-dependency module; Zod validation lives in `./schema`.
 */

/* ------------------------------ Lifecycle ------------------------------ */

export const HOLIDAY_PLAN_STATUSES = ["DRAFT", "APPROVED", "ACTIVE", "PAUSED", "ENDED"] as const;
export type HolidayPlanStatus = (typeof HOLIDAY_PLAN_STATUSES)[number];

/** Server-persisted activity states. `offline_queued` is a CLIENT queue
 * presentation state (mobile durable writes) and never a server status. */
export const HOLIDAY_ACTIVITY_STATUSES = [
  "planned",
  "completed",
  "skipped",
  "moved",
  "missed",
] as const;
export type HolidayActivityStatus = (typeof HOLIDAY_ACTIVITY_STATUSES)[number];

export const HOLIDAY_DAY_KINDS = ["activity", "rest", "offline"] as const;
export type HolidayDayKind = (typeof HOLIDAY_DAY_KINDS)[number];

export const HOLIDAY_ACTIVITY_TYPES = ["review", "practice", "preview", "game"] as const;
export type HolidayActivityType = (typeof HOLIDAY_ACTIVITY_TYPES)[number];

export const HOLIDAY_FOCUS_MODES = ["review", "maintain", "prepare", "balanced"] as const;
export type HolidayFocusMode = (typeof HOLIDAY_FOCUS_MODES)[number];

export const HOLIDAY_TIME_WINDOWS = ["morning", "midday", "afternoon", "evening"] as const;
export type HolidayTimeWindow = (typeof HOLIDAY_TIME_WINDOWS)[number];

export const HOLIDAY_REMINDER_PREFERENCES = ["daily", "day_before", "none"] as const;
export type HolidayReminderPreference = (typeof HOLIDAY_REMINDER_PREFERENCES)[number];

/** Where an activity came from — deterministic policy classes, never vibes. */
export const HOLIDAY_SOURCE_KINDS = [
  "unmastered_objective",
  "upcoming_unit",
  "lms_due",
  "maintenance",
] as const;
export type HolidaySourceKind = (typeof HOLIDAY_SOURCE_KINDS)[number];

/** FX08 / FAM-HOL (§19): deterministic per-activity selection basis. */
export const HOLIDAY_SELECTION_BASES = [
  "teacher_syllabus",
  "skill_graph",
  "unmastered_review",
  "lms_due",
  "maintenance",
] as const;
export type HolidaySelectionBasis = (typeof HOLIDAY_SELECTION_BASES)[number];

export const HOLIDAY_ACTIVATION_ACTORS = ["system", "parent"] as const;
export type HolidayActivationActor = (typeof HOLIDAY_ACTIVATION_ACTORS)[number];

export const HOLIDAY_ACTIVATION_BASES = [
  "automatic",
  "parent_approved",
  "parent_started",
  "replanned",
] as const;
export type HolidayActivationBasis = (typeof HOLIDAY_ACTIVATION_BASES)[number];

export const HOLIDAY_PLAN_END_REASONS = [
  "break_over",
  "declined",
  "replanned",
  "archived",
] as const;
export type HolidayPlanEndReason = (typeof HOLIDAY_PLAN_END_REASONS)[number];

/** Class-neutral masking copy when a LEARNER token reads a holiday plan (§19 C8). */
export const HOLIDAY_PLAN_LEARNER_WHY_SELECTED = "Getting ready for what comes next." as const;

/** FX08 / LS-A (§20): learner mission breakMode closed vocabulary. */
export const BREAK_MODE_KINDS = ["break", "summer"] as const;
export type BreakModeKind = (typeof BREAK_MODE_KINDS)[number];

export const BREAK_MODE_UPCOMING = ["next_term", "next_year"] as const;
export type BreakModeUpcoming = (typeof BREAK_MODE_UPCOMING)[number];

export const LEARNER_BREAK_MODE_KEYS = ["onBreak", "breakKind", "upcoming"] as const;

export interface LearnerBreakMode {
  onBreak: boolean;
  breakKind: BreakModeKind | null;
  upcoming: BreakModeUpcoming | null;
}

/** FX08 / FAM-HOL (§21): teacher roster one-line holiday summary keys. */
export const TEACHER_HOLIDAY_SUMMARY_KEYS = ["focus", "subjects"] as const;

export interface TeacherHolidaySummary {
  focus: HolidayFocusMode;
  subjects: readonly string[];
}

export interface HolidayPlanLifecycle {
  activation: {
    at: string;
    by: HolidayActivationActor;
    basis: HolidayActivationBasis;
  } | null;
  pausedAt: string | null;
  endedAt: string | null;
  endReason: HolidayPlanEndReason | null;
}

/** Progress-event vocabulary (holiday_learning_progress_events.event_type). */
export const HOLIDAY_PROGRESS_EVENT_TYPES = [
  "item_started",
  "item_completed",
  "item_skipped",
  "item_moved",
  "plan_drafted",
  "plan_edited",
  "plan_approved",
  "plan_activated",
  "plan_paused",
  "plan_resumed",
  "plan_replanned",
  "plan_ended",
] as const;
export type HolidayProgressEventType = (typeof HOLIDAY_PROGRESS_EVENT_TYPES)[number];

/* ------------------------------- Shapes -------------------------------- */

export interface HolidayBreakRef {
  calendarId: string;
  breakId: string;
  name: string;
  startDate: string;
  endDate: string;
  /** IANA timezone of the effective academic calendar. */
  timezone: string;
}

export interface HolidayPlanPreferences {
  /** ISO weekday names or dates the family is available. */
  availableDays: readonly string[];
  preferredTimes: readonly HolidayTimeWindow[];
  /** Server-clamped to the age-appropriate policy cap. */
  maxMinutesPerDay: number;
  restDays: readonly string[];
  offlineDays: readonly string[];
  emphasizeSubjects: readonly string[];
  excludeSubjects: readonly string[];
  focus: HolidayFocusMode;
}

export interface HolidayPlanActivity {
  id: string;
  subject: string;
  tutor: string;
  objectiveId: string | null;
  objectiveText: string;
  activityType: HolidayActivityType;
  minutes: number;
  /** Plain language, server-authored — no diagnostic claims. */
  whySelected: string;
  adaptationExpected: string;
  optional: boolean;
  status: HolidayActivityStatus;
  sourceRef: { kind: HolidaySourceKind; label: string };
  selectionBasis?: HolidaySelectionBasis | null;
}

export interface HolidayPlanDay {
  date: string;
  kind: HolidayDayKind;
  activities: readonly HolidayPlanActivity[];
}

export interface HolidayPlanTotals {
  plannedMinutes: number;
  activeDays: number;
  restDays: number;
}

export interface HolidayPlanApproval {
  approvedBy: string;
  approvedAt: string;
  reminderPreference: HolidayReminderPreference;
}

export interface HolidayPlan {
  id: string;
  learnerId: string;
  breakRef: HolidayBreakRef;
  status: HolidayPlanStatus;
  /** Bumps on replan; approval pins a version. */
  version: number;
  preferences: HolidayPlanPreferences;
  days: readonly HolidayPlanDay[];
  totals: HolidayPlanTotals;
  lifecycle?: HolidayPlanLifecycle;
  /** Age-appropriate workload policy breach — server computed, never client. */
  workloadWarning?: { reason: string };
  approval?: HolidayPlanApproval;
  /** Names of recommendation inputs, never raw data. */
  provenance: { recommendationInputs: readonly string[]; generatedAt: string };
}

/* ------------------------------ Helpers -------------------------------- */

const HOLIDAY_STATUS_TRANSITIONS: Readonly<Record<HolidayPlanStatus, readonly HolidayPlanStatus[]>> = {
  DRAFT: ["APPROVED"],
  APPROVED: ["ACTIVE", "DRAFT"],
  ACTIVE: ["PAUSED", "ENDED"],
  PAUSED: ["ACTIVE", "ENDED"],
  ENDED: [],
};

/** Legal lifecycle transitions; replan is a version bump, not a transition. */
export function canTransitionHolidayPlan(
  from: HolidayPlanStatus,
  to: HolidayPlanStatus,
): boolean {
  return HOLIDAY_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * The break-summary vocabulary rule: growth is described as "stronger",
 * never "mastered" (S5 spec; summary copy lints against the word).
 */
export const HOLIDAY_SUMMARY_FORBIDDEN_WORDS = ["mastered", "mastery"] as const;

export function isHolidaySummarySafe(text: string): boolean {
  const lower = text.toLowerCase();
  return HOLIDAY_SUMMARY_FORBIDDEN_WORDS.every((w) => !lower.includes(w));
}
