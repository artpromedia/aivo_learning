/**
 * Learner state contracts (Workstream A6): academic skill state and
 * goal-progress state for non-scored domains.
 *
 * Invariants enforced by shape:
 * - Curriculum target, presentation/access level, and mastery are separate:
 *   skill state carries mastery only; targets live in curriculum overlays and
 *   presentation in the access plan.
 * - Supported/independent separation survives into state: per-channel evidence
 *   counts are kept apart and mastery derives from independent evidence.
 * - Compliance, masking, eye contact, stillness, reduced AAC, fewer breaks,
 *   reduced accommodation, or caregiver convenience may never represent
 *   learning success: goal measures are drawn from a closed vocabulary that
 *   contains no compliance proxies, and the schema rejects unknown measures.
 */

import type { SubjectId } from "./vocabulary.js";

/* ----------------------------- Skill state ---------------------------- */

export const MASTERY_TRENDS = [
  "improving",
  "stable",
  "declining",
  "unknown",
] as const;
export type MasteryTrend = (typeof MASTERY_TRENDS)[number];

/** Per-channel evidence tallies, kept separate end to end. */
export interface ChannelEvidenceSummary {
  evidenceCount: number;
  /** RFC3339 timestamp of the newest contributing evidence, if any. */
  lastEvidenceAt?: string;
}

export interface LearnerSkillState {
  tenantId: string;
  learnerId: string;
  subjectId: SubjectId;
  /** Curriculum skill node id. */
  skillId: string;
  curriculumVersion: string;
  /**
   * Mastery estimate in [0, 1], derived from independent evidence only.
   * Supported evidence informs instruction, never this number.
   */
  mastery: number;
  /** Estimate uncertainty in [0, 1]; 1 = no information. */
  uncertainty: number;
  trend: MasteryTrend;
  /** True when forgetting/decay has been applied since the last evidence. */
  decayApplied: boolean;
  independent: ChannelEvidenceSummary;
  supported: ChannelEvidenceSummary;
  /** Model that produced the estimate (e.g. "aivo-kt-bkt", version pinned). */
  estimatorModelId: string;
  estimatorModelVersion: string;
  observedStateVersion: string;
  /** RFC3339 timestamp of this state computation. */
  computedAt: string;
}

/* ------------------------- Goal-progress state ------------------------ */

/** Domains measured by goal progress rather than item-scored mastery. */
export const GOAL_DOMAINS = [
  "speech",
  "social",
  "executive-function",
  "life",
  "physical-education",
] as const;
export type GoalDomain = (typeof GOAL_DOMAINS)[number];

/**
 * Closed measure vocabulary. Deliberately excludes compliance proxies
 * (eye contact, stillness, masking, reduced AAC use, fewer breaks): those may
 * never represent learning success, so they cannot be expressed here.
 */
export const GOAL_MEASURE_KINDS = [
  "frequency",
  "duration",
  "accuracy",
  "independence-level",
  "rubric-level",
  "latency",
  "generalization-contexts",
] as const;
export type GoalMeasureKind = (typeof GOAL_MEASURE_KINDS)[number];

export const GOAL_PROGRESS_STATUSES = [
  "not-started",
  "emerging",
  "progressing",
  "met",
  "maintained",
  "regressing",
] as const;
export type GoalProgressStatus = (typeof GOAL_PROGRESS_STATUSES)[number];

export interface GoalMeasurement {
  kind: GoalMeasureKind;
  value: number;
  /** Unit for value, e.g. "per-session", "seconds", "percent", "level". */
  unit: string;
}

export interface LearnerGoalProgressState {
  tenantId: string;
  learnerId: string;
  /** Goal node id in the curriculum/goal graph. */
  goalId: string;
  domain: GoalDomain;
  current: GoalMeasurement;
  baseline?: GoalMeasurement;
  target?: GoalMeasurement;
  status: GoalProgressStatus;
  /**
   * Channel the current measurement came from; supported and independent
   * goal evidence stay separate exactly like academic evidence.
   */
  evidenceChannel: "independent" | "supported";
  observedStateVersion: string;
  /** RFC3339 timestamp of this state computation. */
  computedAt: string;
}
