/**
 * Learner skill memory and retention state (V1.4 additive — Day-One
 * Workstream 3).
 *
 * `LearnerSkillMemoryState` is a SEPARATE contract from `LearnerSkillState`
 * on purpose: immediate correctness, mastery, next-correctness prediction and
 * durable memory are different constructs, and keeping them in distinct types
 * makes conflation a compile error. In particular `pCorrectNext` (a DKT-style
 * next-observation prediction) has its own field and may never be written
 * into a mastery field.
 *
 * Invariants enforced by shape:
 * - `retained` requires delayed independent retrieval: the status is invalid
 *   without both a delayed probe and an independent retrieval on record.
 *   Immediate success and supported retrieval can never verify retention.
 * - Honest nulls: `pRetention`, `pCorrectNext`, stability and forgetting are
 *   null when no defensible estimate exists — `insufficient-evidence` state
 *   cannot carry a retention probability.
 * - Independent/supported observation tallies stay separate, and barriers are
 *   counted without ever moving an estimate (same rule as LearnerSkillState).
 */

import type { SubjectId } from "./vocabulary.js";

/* --------------------------- Retention status --------------------------- */

/**
 * Retention lifecycle vocabulary:
 * - `unverified`: learned recently; no delayed retrieval attempted yet.
 * - `fragile`: evidence suggests the memory is at risk (low predicted
 *   retention or a shaky delayed attempt).
 * - `scheduled`: a delayed review/probe is on the calendar (`nextReviewAt`).
 * - `retained`: a DELAYED INDEPENDENT retrieval succeeded — the only path in.
 * - `lapsed`: a delayed retrieval failed; reteach/review is due.
 * - `insufficient-evidence`: no defensible retention estimate; estimates are
 *   null, never guessed.
 */
export const RETENTION_STATUSES = [
  "unverified",
  "fragile",
  "scheduled",
  "retained",
  "lapsed",
  "insufficient-evidence",
] as const;
export type RetentionStatus = (typeof RETENTION_STATUSES)[number];

/* --------------------------- Retention estimate ------------------------- */

/** Probability the skill survives to a stated horizon — the horizon travels with the number. */
export interface RetentionEstimate {
  /** Horizon the probability refers to, in whole days from `computedAt`. */
  horizonDays: number;
  /** P(successful independent retrieval at the horizon), in [0, 1]. */
  probability: number;
}

/* ------------------------------ The state ------------------------------- */

export interface LearnerSkillMemoryState {
  tenantId: string;
  learnerId: string;
  subjectId: SubjectId;
  /** Curriculum skill node id (same identity as LearnerSkillState.skillId). */
  skillId: string;
  /** Posterior mastery estimate in [0, 1] — mirrors LearnerSkillState.pMastery. */
  pMastery: number;
  /** Predicted P(next scored observation correct); NEVER a mastery value. */
  pCorrectNext: number | null;
  pRetention: RetentionEstimate | null;
  /** Estimate uncertainty (same convention as LearnerSkillState.uncertainty). */
  uncertainty: number | null;
  /** Modeled memory stability in days; null when the model carries none. */
  memoryStabilityDays: number | null;
  /** Modeled per-day forgetting rate; null when the model carries none. */
  forgettingRate: number | null;
  retentionStatus: RetentionStatus;
  /** RFC3339 timestamps; null = that retrieval kind has never been observed. */
  lastIndependentRetrievalAt: string | null;
  lastSupportedRetrievalAt: string | null;
  lastDelayedProbeAt: string | null;
  /** Next scheduled review/probe (deterministic scheduler output), or null. */
  nextReviewAt: string | null;
  /** Scheduler priority in [0, 1] — higher reviews sooner; null when unranked. */
  reviewPriority: number | null;
  independentObs: number;
  supportedObs: number;
  /** Barrier observations recorded WITHOUT moving any estimate. */
  barrierCount: number;
  /** Memory-model version, e.g. "bkt-v1" or a scheduler-backed estimator id. */
  modelVersion: string;
  calibrationVersion: string | null;
  /** Review-scheduling policy version that produced `nextReviewAt`/priority. */
  policyVersion: string;
  /** Monotonic observed-state checkpoint version this state was computed at. */
  observedStateVersion: number;
  /** RFC3339 timestamp of this state computation. */
  computedAt: string;
}
