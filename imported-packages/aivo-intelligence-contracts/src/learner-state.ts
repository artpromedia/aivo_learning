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

/**
 * Trend vocabulary grounded in what ships: mastery-svc emits
 * `rising | stable | declining` over its rolling posterior window
 * (TREND_WINDOW=5) and packages/db's MasteryTrend adds `volatile`;
 * `unknown` covers cold start where no window exists yet.
 */
export const MASTERY_TRENDS = [
  "rising",
  "stable",
  "declining",
  "volatile",
  "unknown",
] as const;
export type MasteryTrend = (typeof MASTERY_TRENDS)[number];

/**
 * Canonical wire shape of per-(learner, skill) observed state, modeled on the
 * persisted `learner_skill_mastery` row (mastery-svc BKT/DKT store) rather
 * than invented: pMastery/theta are the same estimates the tracer serves,
 * theta on the logit scale shared with the adaptive-baseline engine.
 *
 * Charter invariants carried by the shape:
 * - `pMastery` moves only on scored observations; access barriers increment
 *   `accessBarrierCount` and never move the posterior, theta, or `nObs`.
 * - Independent and supported observation tallies stay separate, as do the
 *   dual mastery flags — supported success never masquerades as independent
 *   mastery.
 */
export interface LearnerSkillState {
  /** Nullable in main (`learner_skill_mastery.tenant_id`). */
  tenantId?: string;
  learnerId: string;
  subjectId: SubjectId;
  /** Curriculum skill node id (free-form slug today; see CurriculumNodeRef). */
  skillId: string;
  /** Posterior mastery estimate in [0, 1]. */
  pMastery: number;
  /** logit(pMastery) — the shared ability scale with adaptive-baseline. */
  theta: number;
  /** Cold-start prior the tracer started from. */
  pInit?: number;
  /** Scored observations applied to the posterior (excludes barriers). */
  nObs: number;
  independentObs: number;
  supportedObs: number;
  /** Barrier observations recorded WITHOUT moving the posterior. */
  accessBarrierCount: number;
  lastIndependentAt?: string;
  lastSupportedAt?: string;
  /** Binomial credible width: 2·sqrt(p(1−p)/(nObs+1)), 4 dp; absent = n/a. */
  uncertainty?: number;
  masteredIndependently: boolean;
  masteredWithSupport: boolean;
  trend: MasteryTrend;
  /** Rolling posterior window (newest last) backing the trend. */
  recentP?: number[];
  /** Estimator version, e.g. "bkt-v1" or "dkt-v1". */
  modelVersion: string;
  calibrationVersion?: string;
  /** Monotonic checkpoint version when snapshotted; absent on live reads. */
  observedStateVersion?: number;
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
  /** Monotonic checkpoint version when snapshotted; absent on live reads. */
  observedStateVersion?: number;
  /** RFC3339 timestamp of this state computation. */
  computedAt: string;
}

/* --------------------------- Rubric state ----------------------------- */

/**
 * Multidimensional rubric state (GL-A6-3). A rubric scores work across
 * several INDEPENDENT dimensions (e.g. a writing rubric: ideas, organization,
 * conventions, voice) — collapsing them to one number destroys the signal a
 * teacher acts on. Each dimension carries its own ordinal level against a
 * named scale; the state is the vector, never a mean.
 */
export const RUBRIC_EVIDENCE_CHANNELS = ["independent", "supported"] as const;
export type RubricEvidenceChannel = (typeof RUBRIC_EVIDENCE_CHANNELS)[number];

export interface RubricDimensionState {
  /** Stable dimension key within the rubric, e.g. "organization". */
  dimensionId: string;
  /** Achieved ordinal level (0-based index into the scale). */
  level: number;
  /** Highest level the scale defines — `level` is always ≤ this. */
  levelMax: number;
  /** Ordered level labels for this dimension's scale (length levelMax+1). */
  scaleLabels: string[];
}

export interface LearnerRubricState {
  tenantId: string;
  learnerId: string;
  /** Rubric identifier (authored rubric in the curriculum/assessment plane). */
  rubricId: string;
  /** The work this assessment scored (submission/artifact id). */
  artifactId: string;
  /** Per-dimension levels — the vector IS the state; no scalar collapse. */
  dimensions: RubricDimensionState[];
  /** Supported vs independent, kept separate like all other evidence. */
  evidenceChannel: RubricEvidenceChannel;
  /** Who scored it (teacher/therapist user id), when known. */
  scoredBy?: string;
  /** RFC3339 timestamp of this state computation. */
  computedAt: string;
}
