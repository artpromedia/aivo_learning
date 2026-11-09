/**
 * teaching-program/v1 — what a teaching step's attempt IS as evidence.
 *
 * The scorer's credit ladder (score.ts) and the runtime's guided-practice
 * classification (practice-evidence.ts, the exposure ledger) stay the
 * authorities for credit; this module adds the one rule they could not know:
 * the PURPOSE the teaching program gave the step. A guided-phase task is
 * guided practice however it is answered; a rehearsal or reflection is
 * participation; viewing, replaying or acknowledging a model is exposure;
 * only a first-try, unhinted, unexposed answer on an `independent_check`
 * step is fresh independent evidence.
 */
import type { PracticeGuidedReason, Step, StepOutcome } from "../types.js";

export const TEACHING_EVIDENCE_KINDS = [
  /** Viewed / replayed / "Got it" on explanation or a worked model. Never mastery. */
  "instructional_exposure",
  /** Check-ins, rehearsal, reflection, self-attested speech. Never mastery. */
  "participation",
  /** Guided-phase or reteach work — supported by design. */
  "guided_practice",
  /** A practice/check attempt that needed hints, a retry, a reveal or a shown answer. */
  "supported",
  /** First-try, unhinted, unexposed answer on an independent check. */
  "independent",
] as const;
export type TeachingEvidenceKind = (typeof TEACHING_EVIDENCE_KINDS)[number];

/**
 * The guided-practice classification a teaching step forces, or null. The
 * runtime passes this to `applyAnswer` (as `practice`) when no stronger
 * classification already applies.
 */
export function teachingPracticeFor(step: Pick<Step, "teachingModel" | "purpose" | "stage" | "kind">): {
  mode: "guided";
  reason: PracticeGuidedReason;
} | null {
  if (!step.teachingModel) return null;
  if (step.stage === "guided" && step.purpose === "practice") return { mode: "guided", reason: "teaching_guided_phase" };
  return null;
}

/** Classify one recorded outcome of a teaching step. Pure. */
export function classifyTeachingOutcome(
  step: Pick<Step, "kind" | "purpose" | "stage">,
  outcome: Pick<StepOutcome, "result" | "attempts" | "hintsUsed" | "practice" | "masteryDelta">,
): { kind: TeachingEvidenceKind; masteryEligible: boolean } {
  if (step.kind === "teach" || step.kind === "welcome") return { kind: "instructional_exposure", masteryEligible: false };
  if (
    step.kind === "checkin" ||
    step.kind === "reflect" ||
    step.kind === "speak" ||
    step.purpose === "reflection" ||
    step.purpose === "entry_check" ||
    outcome.result === "accepted" ||
    outcome.result === "recorded"
  ) {
    return { kind: "participation", masteryEligible: false };
  }
  if (step.stage === "guided" || outcome.practice === "guided") return { kind: "guided_practice", masteryEligible: false };
  const clean = outcome.result === "correct" && outcome.attempts <= 1 && outcome.hintsUsed === 0;
  if (step.purpose === "independent_check" && clean) return { kind: "independent", masteryEligible: true };
  // Supported practice may still carry ladder credit, but it is never an
  // independent observation.
  return { kind: "supported", masteryEligible: false };
}
