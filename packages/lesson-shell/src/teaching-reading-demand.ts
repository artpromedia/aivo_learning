/**
 * A teaching studio must not lift a lesson above the learner's reading
 * demand.
 *
 * A lesson is served under an instruction contract whose `reading_demand`
 * check compares the served lesson's measured reading grade with the grade
 * this learner can read at. The measurement covers the whole composed
 * lesson, and composition attaches a teaching studio to the teach step. The
 * studio's captions and prompts are written once per kind, not per reader,
 * and some read well above the lesson they join: Chrono's timeline model
 * took "Life long ago and today" from grade 3.3 to 5.8. Under enforcement
 * that is a refused lesson for a third grader, who was served the same
 * lesson without a studio before the studio existed (coverage matrix,
 * enforce chrono×3, chrono×4 and cadence×2).
 *
 * The rule: when the studio is the difference between a lesson inside the
 * tolerance and one outside it, the studio is withheld and the outcome says
 * why. The lesson is the reviewed content; the studio is an addition, and an
 * addition this learner cannot read does not help them.
 *
 * It applies only to a studio that composition attached by itself (a
 * `segment` from a generator). An authored step model is part of the
 * reviewed lesson and is measured with it. A lesson that is over the line
 * with or without the studio is left alone: withholding would not bring it
 * inside, and that case is the reading-demand check's to report.
 */
import type { Lesson } from "./types.js";
import type { TeachingAttachmentOutcome } from "./teaching/domains/types.js";

export interface ReadingDemandStudioDecision {
  /** Whether the studio was withheld. */
  withheld: boolean;
  lesson: Lesson;
  outcome: TeachingAttachmentOutcome;
  /** Measured grade with the studio, and without it when that was measured. */
  measuredWithStudio: number | null;
  measuredWithoutStudio: number | null;
}

export function withholdStudioAboveReadingDemand(input: {
  lesson: Lesson;
  attachment: TeachingAttachmentOutcome;
  /** The learner's reading demand as a grade number; null when unknown. */
  demandGrade: number | null;
  /** Grades above the demand that still pass (the contract check's own tolerance). */
  toleranceGrades: number;
  /** Measures a lesson's reading grade (the same measurement the contract check reads). */
  measure: (lesson: Lesson) => number;
}): ReadingDemandStudioDecision {
  const { lesson, attachment, demandGrade, toleranceGrades, measure } = input;
  const unchanged: ReadingDemandStudioDecision = { withheld: false, lesson, outcome: attachment, measuredWithStudio: null, measuredWithoutStudio: null };
  if (attachment.status !== "attached" || attachment.path !== "segment" || attachment.modelSource === "authored") return unchanged;
  if (demandGrade === null || !Number.isFinite(demandGrade)) return unchanged;
  const stepId = attachment.stepId;
  if (!stepId || !lesson.steps.some((step) => step.id === stepId && step.teaching)) return unchanged;

  const limit = demandGrade + toleranceGrades;
  const measuredWithStudio = measure(lesson);
  if (!Number.isFinite(measuredWithStudio) || measuredWithStudio <= limit) return { ...unchanged, measuredWithStudio };

  const without: Lesson = {
    ...lesson,
    steps: lesson.steps.map((step) => (step.id === stepId ? (({ teaching: _studio, ...rest }) => rest)(step) : step)),
  };
  const measuredWithoutStudio = measure(without);
  if (!Number.isFinite(measuredWithoutStudio) || measuredWithoutStudio > limit) {
    return { ...unchanged, measuredWithStudio, measuredWithoutStudio };
  }
  return {
    withheld: true,
    lesson: without,
    outcome: {
      ...attachment,
      status: "not_attached",
      reason: "reading_demand_exceeded",
      path: null,
      stepId: null,
      domain: null,
      kind: null,
      modelSkillId: null,
      modelSource: null,
    },
    measuredWithStudio,
    measuredWithoutStudio,
  };
}
