/**
 * scored-lesson/v1: a lesson as its reviewers read it.
 *
 * This is the content-review payload (kind `scored_lesson_forms`): the goal,
 * every word a learner meets, every key, every reply to a wrong answer, the
 * reteach, the reserve forms, how each form is scored, and the aids. It is
 * produced from the definition itself, so it cannot drift from what is
 * served, and its digest changes when any prompt, key, reply, picture or
 * scoring rule changes.
 */
import type { Step } from "../types.js";
import type { ScoredLessonDefinition } from "./forms.js";

/** One step as a reviewer reads it: the stored step, keys included, without runtime-only fields. */
function reviewStep(step: Step): Record<string, unknown> {
  const { misconceptionReteach, masteryDelta, ...rest } = step;
  return {
    ...rest,
    ...(masteryDelta !== undefined ? { masteryDelta } : {}),
    ...(misconceptionReteach
      ? { misconceptionReteach: { misconceptionId: misconceptionReteach.misconceptionId, steps: (misconceptionReteach.steps as Step[]).map(reviewStep) } }
      : {}),
  };
}

export function scoredLessonReviewCopy(def: ScoredLessonDefinition) {
  const lesson = def.template.lesson;
  return {
    schema: def.schema,
    key: def.key,
    version: def.version,
    tutor: def.tutorSlug,
    subject: def.subjectName,
    targetSkillId: def.targetSkillId,
    standardCode: def.standardCode,
    gradeBand: def.gradeBand,
    locale: def.locale,
    goal: def.goal,
    representations: def.representations,
    lesson: {
      templateId: def.template.id,
      title: lesson.title,
      objective: lesson.objective,
      why: lesson.why,
      byEnd: lesson.byEnd,
      nextUp: lesson.nextUp,
      steps: lesson.steps.map(reviewStep),
    },
    reserve: { recheck: def.reserve.recheck.map(reviewStep), delayed: def.reserve.delayed.map(reviewStep) },
    forms: def.forms,
    misconceptions: def.misconceptions,
    aids: def.aids,
    responseMethods: def.responseMethods,
    replacesStudioPractice: def.replacesStudioPractice,
  };
}
