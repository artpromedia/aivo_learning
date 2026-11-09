/**
 * Learner-specific misconception intelligence (V1.4 additive — Day-One
 * Workstream 4).
 *
 * A `LearnerMisconceptionHypothesis` is an evidence-bound HYPOTHESIS about one
 * learner holding one canonical curriculum misconception — never a diagnosis,
 * never a topic-level "risk" label. The catalogue of misconception ids stays
 * with the curriculum authority (`CURRICULUM_NODE_KINDS` includes
 * `misconception`); this record is the per-learner lifecycle around one of
 * those ids.
 *
 * Invariants enforced by shape:
 * - Evidence-backed statuses require evidence: `supported-by-evidence` /
 *   `recurring` without supporting evidence ids, `refuted` without
 *   contradicting ids, and `resolved` without resolution evidence + timestamp
 *   are all invalid. Topic match alone can only ever produce `considered`.
 * - Access barriers are excluded upstream: barrier events are not evidence of
 *   a misconception and must not appear in the evidence id lists.
 * - Remediation is versioned: `remediation-active` must pin the exact recipe
 *   and version it runs.
 * - `MisconceptionRemediationRecipe.forbiddenAnswerLeakage` is literally
 *   `true` — a recipe that leaks answers is unrepresentable.
 * - Learner-facing recipe copy obeys the learner-safe rules from
 *   `explanation.ts` (no scores, no clinical words, no internal ids).
 */

import type { ResponseMode, SubjectId } from "./vocabulary.js";
import type { StandardRef } from "./refs.js";

/* --------------------------- Hypothesis status -------------------------- */

/**
 * Lifecycle vocabulary:
 * - `considered`: topic/skill adjacency only — no learner evidence yet.
 * - `suspected`: some evidence, below the confirmation bar.
 * - `supported-by-evidence`: multiple independent evidence points or one
 *   high-specificity deterministic proof (detector-enforced; the shape
 *   requires at least the evidence ids).
 * - `refuted`: contradicting evidence retired the hypothesis.
 * - `remediation-active`: a versioned remediation recipe is running.
 * - `resolved`: delayed verification passed; resolution evidence recorded.
 * - `recurring`: resolved before, but the pattern re-appeared with evidence.
 */
export const MISCONCEPTION_HYPOTHESIS_STATUSES = [
  "considered",
  "suspected",
  "supported-by-evidence",
  "refuted",
  "remediation-active",
  "resolved",
  "recurring",
] as const;
export type MisconceptionHypothesisStatus =
  (typeof MISCONCEPTION_HYPOTHESIS_STATUSES)[number];

/* ----------------------------- The hypothesis --------------------------- */

export interface LearnerMisconceptionHypothesis {
  hypothesisId: string;
  tenantId: string;
  learnerId: string;
  subjectId: SubjectId;
  /** Curriculum skill node id the misconception manifests on. */
  skillId: string;
  standardRefs: StandardRef[];
  /** Canonical misconception id from the curriculum vocabulary — never invented. */
  misconceptionId: string;
  status: MisconceptionHypothesisStatus;
  /** Calibrated P(the learner actually holds this misconception), in [0, 1]. */
  confidence: number;
  calibrationVersion: string | null;
  /** Evidence record ids FOR the hypothesis (barrier events never qualify). */
  supportingEvidenceIds: string[];
  /** Evidence record ids AGAINST the hypothesis. */
  contradictingEvidenceIds: string[];
  /** RFC3339 timestamps of the first/most recent supporting observation. */
  firstObservedAt: string;
  lastObservedAt: string;
  /** Exact detector versions that contributed, e.g. "distractor-pattern/1". */
  detectorVersions: string[];
  /** Stable machine reason codes from the detectors; human copy is derived. */
  reasonCodes: string[];
  /** Recipe pinned for (or running as) remediation; null before selection. */
  remediationRecipeId: string | null;
  remediationVersion: string | null;
  /** RFC3339 due date of the delayed verification check, when scheduled. */
  verificationDueAt: string | null;
  /** Evidence ids of the delayed verification that resolved the hypothesis. */
  resolutionEvidenceIds: string[];
  resolvedAt: string | null;
  /** Monotonic observed-state checkpoint version this record was computed at. */
  observedStateVersion: number;
}

/* --------------------------- Remediation recipe ------------------------- */

/**
 * Versioned recipe for repairing one canonical misconception. Recipes change
 * representation, contrast and examples — they never lower the curriculum
 * target — and every run schedules delayed verification.
 */
export interface MisconceptionRemediationRecipe {
  recipeId: string;
  /** Canonical misconception id this recipe repairs. */
  misconceptionId: string;
  /** Immutable recipe version; the hypothesis pins (recipeId, recipeVersion). */
  recipeVersion: string;
  /** Contrast-example content ids (at least one) that oppose the misconception. */
  contrastExampleIds: string[];
  /** Skill the repair targets — the curriculum target, never lowered. */
  targetSkillId: string;
  /** Prerequisite skill to bridge through first, when the recipe needs one. */
  prerequisiteSkillId: string | null;
  /** Presentation/response modality the recipe is authored for. */
  modality: ResponseMode;
  /** Maximum support rung the recipe may apply (fading starts here). */
  supportCeiling: number;
  /** Structural guarantee: a recipe may never leak assessed answers. */
  forbiddenAnswerLeakage: true;
  /** Check-for-understanding item type run after the contrast work. */
  checkItemType: string;
  /** Days until the delayed verification probe (independent retrieval). */
  delayedVerificationDays: number;
  /** Learner-safe copy (validateLearnerSafeExplanation rules apply). */
  learnerExplanation: string;
  parentExplanation: string;
  teacherExplanation: string;
}
