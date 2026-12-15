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

export const D11_ACTIVITY_KINDS = ["instructional_exposure", "exploration", "participation", "guided_practice", "supported_practice", "independent_assessment", "confirmed_response"] as const;
export type D11ActivityKind = (typeof D11_ACTIVITY_KINDS)[number];
export const D11_EVIDENCE_MAP: Readonly<Record<D11ActivityKind, { evidenceKind: TeachingEvidenceKind | null; ledger: string; masteryEligible: boolean }>> = {
  instructional_exposure: { evidenceKind: "instructional_exposure", ledger: "exposure ledger + teaching events", masteryEligible: false },
  exploration:            { evidenceKind: null, ledger: "task drafts (draft receipts) + stage/support events; never the outcome ledger", masteryEligible: false },
  participation:          { evidenceKind: "participation", ledger: "outcome ledger (accepted/recorded)", masteryEligible: false },
  guided_practice:        { evidenceKind: "guided_practice", ledger: "outcome ledger, practice: guided", masteryEligible: false },
  supported_practice:     { evidenceKind: "supported", ledger: "outcome ledger (hint, retry, exposed answer)", masteryEligible: false },
  independent_assessment: { evidenceKind: "independent", ledger: "outcome ledger: correct, first try, unassisted. teaching-runtime/v1 grants it only to a clean independent_check; classic completion (progress-evidence.ts independentMasteryEstimate) also counts unguided first-try practice outcomes (Gate B proposal, report-devin-wave2.md)", masteryEligible: true },
  confirmed_response:     { evidenceKind: null, ledger: "precondition, not a kind: only a learner-confirmed response is scored (LJ-D6); it is then classified by the rows above", masteryEligible: false },
};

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
