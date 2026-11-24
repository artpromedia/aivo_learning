/**
 * Independent vs guided PROGRESS evidence (C03; remediation ledger A06 slice 2).
 *
 * `StepOutcome.practice === "guided"` marks a pass on the item whose key the
 * served explainer narrated. The summary already keeps it out of `solo`;
 * this module is the ONE rule every completion-time rollup applies so both
 * runtimes (learning-svc completion route + reconciler, web-local fold)
 * derive identical progress from identical evidence:
 *
 *   - a guided outcome is excluded from the independent set on BOTH sides
 *     (it neither credits nor penalises: the learner was told the answer,
 *     so the pass proves nothing about the skill and a miss proves little);
 *   - `correct` counts INDEPENDENT correct outcomes only;
 *   - a session whose graded work is all guided makes no mastery claim
 *     (`independent.length === 0` → the caller skips the fold);
 *   - the guided count travels beside the support count so consumers
 *     (brain fold, scaffold-fading evidence, recommendation movements,
 *     IEP progress) can tell scaffolded work from independent evidence;
 *   - a movement-counter outcome (`move`) is self-reported participation
 *     (C7): never graded, and its delta never reaches the durable estimate,
 *     including one a session recorded before the scorer stopped crediting
 *     movement.
 */
import { clampPct, masteryScale } from "./machine.js";
import { isMovementParticipationStep } from "./score.js";
import type { Lesson, LessonShellState, StepOutcome } from "./types.js";

export const isGradedOutcome = (o: StepOutcome): boolean =>
  o.result === "correct" || o.result === "incorrect" || o.result === "support";

export const isGuidedOutcome = (o: StepOutcome): boolean => o.practice === "guided";

/**
 * C7: an outcome of a learner-paced movement counter. Self-reported
 * participation whatever it was credited when it was recorded — an older
 * session's stored outcome may still carry the half-weight delta and star
 * the scorer used to give. The stored outcome and its receipt are left as
 * they are; this only keeps the delta out of durable progress evidence.
 */
export const isMovementParticipationOutcome = (o: Pick<StepOutcome, "kind">): boolean =>
  isMovementParticipationStep(o);

export interface IndependentEvidence {
  /** Every graded outcome (correct / incorrect / support). */
  graded: StepOutcome[];
  /** Graded outcomes that are NOT guided practice. */
  independent: StepOutcome[];
  /** Graded outcomes tagged guided (worked-example item). */
  guided: number;
  /** Independent correct outcomes. */
  correct: number;
  /** Independent solve-together outcomes (support). */
  supports: number;
  /** `correct / independent.length`, or null when nothing independent happened. */
  ratio: number | null;
}

/** Split a session's outcomes into the evidence a mastery fold may use. */
export function splitIndependentEvidence(outcomes: readonly StepOutcome[]): IndependentEvidence {
  const graded = outcomes.filter(isGradedOutcome);
  const independent = graded.filter((o) => !isGuidedOutcome(o));
  const correct = independent.filter((o) => o.result === "correct").length;
  const supports = independent.filter((o) => o.result === "support").length;
  return {
    graded,
    independent,
    guided: graded.length - independent.length,
    correct,
    supports,
    ratio: independent.length > 0 ? correct / independent.length : null,
  };
}

/**
 * The session's mastery estimate replayed over INDEPENDENT outcomes only —
 * the same fold `applyAnswer` runs (`masteryStart` + Σ delta × lesson
 * scale, clamped per step), minus the deltas the guided passes earned and
 * minus any delta a movement counter was credited (C7: tapping a counter is
 * participation, never motor mastery). This is what completion writes as the
 * durable `masteryAfter` progress evidence; the learner-facing
 * `state.masteryEst` (which the verdicts credited live) is unchanged.
 */
export function independentMasteryEstimate(
  lesson: Pick<Lesson, "steps">,
  state: Pick<LessonShellState, "masteryStart" | "outcomes">,
): number {
  const scale = masteryScale(lesson as Lesson);
  let estimate = clampPct(state.masteryStart);
  for (const o of state.outcomes) {
    if (isGuidedOutcome(o) || isMovementParticipationOutcome(o)) continue;
    estimate = clampPct(estimate + o.masteryDelta * scale);
  }
  return estimate;
}
