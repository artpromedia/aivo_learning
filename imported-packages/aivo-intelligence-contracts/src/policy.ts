/**
 * Next-best-learning-action policy contracts (Workstream A7).
 *
 * Invariants enforced by shape:
 * - The complete candidate set, constraints, scores, selected action, reason
 *   codes, versions, and propensity are persisted with every decision.
 * - Required accommodations are hard constraints: a candidate failing a hard
 *   constraint is ineligible, full stop; no score can resurrect it.
 * - Explainer engagement never affects mastery, policy rewards, placement,
 *   grading, or curriculum selection: the reward-signal vocabulary is closed
 *   and `EXCLUDED_REWARD_PROXIES` names the banned proxies so tests can prove
 *   the two sets never intersect.
 * - Every externally visible success corresponds to confirmed durable state:
 *   `AppliedDecisionReceipt` requires a confirmed durable-state reference.
 */

import type { SubjectId, TutorKey } from "./vocabulary.js";
import type {
  ContentArtifactRef,
  CurriculumNodeRef,
  VersionPins,
} from "./refs.js";

/* ---------------------------- Action kinds ---------------------------- */

export const ACTION_KINDS = [
  "lesson",
  "activity",
  "assessment-probe",
  "review",
  "break",
  "regulation-support",
  "choice-menu",
  "homework-step",
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

/* --------------------------- Hard constraints -------------------------- */

export const HARD_CONSTRAINT_KINDS = [
  "prerequisite",
  "access-plan",
  "entitlement",
  "content-approval",
  "session-limit",
  "learner-regulation",
  "tenant-policy",
] as const;
export type HardConstraintKind = (typeof HARD_CONSTRAINT_KINDS)[number];

export interface HardConstraintResult {
  constraintId: string;
  kind: HardConstraintKind;
  passed: boolean;
  /** Stable machine reason code when failed. */
  reasonCode?: string;
}

/* --------------------------- Action candidate -------------------------- */

export interface ActionCandidate {
  candidateId: string;
  actionKind: ActionKind;
  tutorKey: TutorKey;
  subjectId: SubjectId;
  curriculumNodeRef?: CurriculumNodeRef;
  contentArtifactRef?: ContentArtifactRef;
  hardConstraintResults: HardConstraintResult[];
  /** True iff every hard constraint passed. */
  eligible: boolean;
  /** Deterministic-scorer output for eligible candidates. */
  score?: number;
  /** Named score components so the selection is explainable. */
  scoreComponents?: Record<string, number>;
}

/* ------------------------------ Decision ------------------------------ */

export const SELECTION_METHODS = [
  "deterministic-scorer",
  "learned-ranker-shadow",
  "learned-ranker-active",
  "learner-choice",
  "adult-override",
] as const;
export type SelectionMethod = (typeof SELECTION_METHODS)[number];

export interface NextBestLearningActionDecision {
  decisionId: string;
  tenantId: string;
  learnerId: string;
  sessionId?: string;
  /** RFC3339 timestamp. */
  decidedAt: string;
  /** The complete candidate set considered — persisted, not summarized. */
  candidates: ActionCandidate[];
  /** Must identify a member of `candidates` with eligible = true. */
  selectedCandidateId: string;
  selectionMethod: SelectionMethod;
  /**
   * Probability the active policy assigned to the selected action; required
   * whenever a learned ranker is active so off-policy evaluation stays sound.
   */
  propensity?: number;
  reasonCodes: string[];
  /** Full pin set — decisions may never rest on ambiguous state. */
  pins: VersionPins;
}

/* --------------------------- Policy outcome --------------------------- */

/**
 * Reward-signal vocabulary the policy may learn from. Closed by design.
 */
export const REWARD_SIGNAL_KINDS = [
  "mastery-gain",
  "goal-progress",
  "retention",
  "productive-engagement",
  "learner-agency",
  "regulation-recovery",
] as const;
export type RewardSignalKind = (typeof REWARD_SIGNAL_KINDS)[number];

/**
 * Proxies that may NEVER appear as reward signals, per shared invariants 15
 * and 16. Kept adjacent to REWARD_SIGNAL_KINDS so the compatibility test can
 * assert the sets are disjoint and that no banned proxy is ever added.
 */
export const EXCLUDED_REWARD_PROXIES = [
  "explainer-engagement",
  "compliance",
  "masking",
  "eye-contact",
  "stillness",
  "reduced-aac-use",
  "fewer-breaks",
  "reduced-accommodation",
  "caregiver-convenience",
  "seat-time",
] as const;
export type ExcludedRewardProxy = (typeof EXCLUDED_REWARD_PROXIES)[number];

export const OUTCOME_KINDS = [
  "completed",
  "partially-completed",
  "abandoned",
  "barrier-interrupted",
  "declined-by-learner",
  "superseded",
] as const;
export type OutcomeKind = (typeof OUTCOME_KINDS)[number];

export interface RewardSignal {
  kind: RewardSignalKind;
  /** Normalized signal value in [-1, 1]. */
  value: number;
}

export interface AdaptivePolicyOutcome {
  outcomeId: string;
  decisionId: string;
  tenantId: string;
  learnerId: string;
  /** RFC3339 timestamp. */
  observedAt: string;
  outcomeKind: OutcomeKind;
  rewardSignals: RewardSignal[];
  /** Evidence ids substantiating the reward signals. */
  evidenceIds: string[];
  policyVersion: string;
}

/* ----------------------------- Receipts ------------------------------- */

/**
 * Proof that a decision (or any externally visible mutation) reached durable
 * state. Success without a confirmed receipt is not success.
 */
export interface DurableStateRef {
  /** Owning store, e.g. "learning-svc.postgres". */
  store: string;
  /** Primary key or idempotency key of the durable row/object. */
  key: string;
  /** Row/object version or transaction marker proving the write landed. */
  version: string;
}

export interface AppliedDecisionReceipt {
  receiptId: string;
  decisionId: string;
  tenantId: string;
  /** Service that performed the apply, e.g. "learning-svc". */
  appliedBy: string;
  /** RFC3339 timestamp of the confirmed durable write. */
  appliedAt: string;
  durableState: DurableStateRef;
  /** Literal true — a receipt for an unconfirmed write must not exist. */
  confirmed: true;
}
