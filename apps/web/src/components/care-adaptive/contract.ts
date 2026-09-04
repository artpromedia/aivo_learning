/**
 * Care-team adaptive wire contract (design_handoff_aivo_day_one_intelligence
 * CARE-OVERVIEW-01 / CARE-EVIDENCE-02; data contract "## Care team").
 *
 * Pure types only — no server imports, no runtime code beyond constants — so
 * both the server projection (server/services/adaptive-care) and the client
 * components in this directory can share one shape. This module plays the
 * role `@aivo/adaptive-states` plays for the learner surfaces; it lives here
 * because the care-team slice owns no package surface.
 *
 * The overview is AGGREGATE, LEARNER-SAFE facts only: counts, dates and
 * subject labels derived from the real web-local plan/retention/lesson
 * stores. It never carries prompts, choices, step content, correctness
 * detail, or raw learner responses — adults read the shape of the learning
 * work, not the work itself.
 */

export type CareRelationship = "caregiver" | "therapist";

/** The learner's active review (Keep-It-Fresh) schedule, as counts + dates. */
export interface CareReviewScheduleVM {
  /** Checks due now (scheduled, unanswered, past their scheduled time). */
  dueNow: number;
  /** Checks scheduled for a future date (unanswered). */
  scheduledAhead: number;
  /** Earliest upcoming scheduled/next-review time, ISO — null when none. */
  nextReviewAt: string | null;
}

/**
 * Recent retention outcomes in the window, as counts per learner-safe
 * outcome (never pass/fail; "restored" means support was restored — that is
 * the system working, not a deficit).
 */
export interface CareReviewOutcomesVM {
  windowDays: number;
  remembered: number;
  almost: number;
  restored: number;
  total: number;
  lastRespondedAt: string | null;
}

/** Today-Plan presence — a fact about composition, never invented progress. */
export interface CarePlanPresenceVM {
  /** True when a real plan row exists for the learner's current server day. */
  present: boolean;
  /** Item count of that plan — null when no plan exists (never 0-for-unknown). */
  itemCount: number | null;
  /** The plan's server-local calendar date (YYYY-MM-DD), when present. */
  planDate: string | null;
}

/** Recent completed-lesson practice, aggregate only. */
export interface CarePracticeVM {
  windowDays: number;
  completedLessons: number;
  /** Distinct subject labels practiced in the window (learner-safe). */
  subjects: string[];
  lastCompletedAt: string | null;
}

export interface CareAdaptiveOverviewVM {
  /** First name only — the display convention care surfaces already use. */
  learnerFirstName: string | null;
  relationship: CareRelationship;
  review: CareReviewScheduleVM;
  outcomes: CareReviewOutcomesVM;
  plan: CarePlanPresenceVM;
  practice: CarePracticeVM;
  asOf: string;
}

/** CARE-EVIDENCE-02 structured contribution (data contract: contribution
 *  {setting, observed, supportUsed, outcome, confidence, attribution}).
 *  Informs supports/access context only — NEVER writes academic mastery. */
export const CARE_EVIDENCE_SETTINGS = ["home", "school", "clinic", "community"] as const;
export type CareEvidenceSetting = (typeof CARE_EVIDENCE_SETTINGS)[number];

export const CARE_EVIDENCE_OUTCOMES = ["worked-well", "mixed", "did-not-help", "not-sure"] as const;
export type CareEvidenceOutcome = (typeof CARE_EVIDENCE_OUTCOMES)[number];

export const CARE_EVIDENCE_CONFIDENCE = ["high", "medium", "low"] as const;
export type CareEvidenceConfidence = (typeof CARE_EVIDENCE_CONFIDENCE)[number];

export interface CareEvidenceContribution {
  setting: CareEvidenceSetting;
  observed: string;
  supportUsed: string;
  outcome: CareEvidenceOutcome;
  confidence: CareEvidenceConfidence;
}
