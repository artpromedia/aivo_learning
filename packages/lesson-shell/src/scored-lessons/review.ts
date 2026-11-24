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
import { constructedResponseRegistry, criterionFieldIds, type ConstructedResponseDefinition } from "../constructed-response-scoring.js";
import { evidenceFormTag } from "../constructed-response.js";
import type { Step } from "../types.js";
import type { ScoredLessonDefinition } from "./forms.js";

/**
 * A constructed-response definition as its reviewers read it: the fields,
 * every criterion's statement, check kind, the fields it reads, its cues,
 * the accepted and rejected values of a closed check, and the review route.
 * A `custom` check's rule is code; its statement says what it credits.
 */
function reviewDefinition(definition: ConstructedResponseDefinition): Record<string, unknown> {
  return {
    tag: evidenceFormTag(definition),
    title: definition.title,
    fields: definition.fields,
    criteria: definition.criteria.map((criterion) => {
      const { check } = criterion;
      const closed = check.kind === "custom" ? {} : Object.fromEntries(Object.entries(check).filter(([key]) => key !== "kind" && key !== "fieldId"));
      return { id: criterion.id, statement: criterion.statement, check: check.kind, fieldIds: criterionFieldIds(check), ...closed, cue: criterion.cue, ...(criterion.cues ? { cues: criterion.cues } : {}) };
    }),
    review: definition.review,
  };
}

/** The registered definitions a lesson's steps serve, in step order. A form whose definition is not registered is listed by its tag alone. */
function servedDefinitions(steps: Step[]): Array<Record<string, unknown>> {
  const seen = new Set<string>();
  const out: Array<Record<string, unknown>> = [];
  for (const step of steps) {
    if (!step.evidenceForm) continue;
    const tag = evidenceFormTag(step.evidenceForm);
    if (seen.has(tag)) continue;
    seen.add(tag);
    const definition = constructedResponseRegistry().get(step.evidenceForm.formId, step.evidenceForm.version);
    out.push(definition ? reviewDefinition(definition) : { tag, registered: false });
  }
  return out;
}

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
  const allSteps = [...lesson.steps, ...lesson.steps.flatMap((s) => (s.misconceptionReteach?.steps ?? []) as Step[]), ...def.reserve.recheck, ...def.reserve.delayed];
  // Present only on a lesson that serves an evidence form, so the digest of every other lesson is unchanged.
  const constructedResponses = servedDefinitions(allSteps);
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
    ...(constructedResponses.length > 0 ? { constructedResponses } : {}),
  };
}
