// Type-only import: this module is loaded from inside the tutor modules that
// `types.ts` itself depends on, so a runtime import of it would be a cycle.
import type { Lesson } from "./types.js";

/**
 * The raw values a learner is scored on, in authored form: correct choice
 * text, the labels of an ordering task in their correct order, and every
 * leaf of a scene's answer. This is the definition of "a scored answer" for
 * tutors whose guard compares the model with the lesson's scored work. It
 * deliberately excludes everything else on a scored step: its stage and
 * kind names, mastery weights, prompts and hints are not answers, and
 * treating them as such refused models over words like "guided" or a
 * mastery delta of 10.
 */
export function scoredAnswerValues(lesson: Lesson): (string | number)[] {
  const values: (string | number)[] = [];
  const leaves = (value: unknown): void => {
    if (typeof value === "string" || typeof value === "number") values.push(value);
    else if (Array.isArray(value)) value.forEach(leaves);
    else if (value && typeof value === "object") Object.values(value).forEach(leaves);
  };
  for (const step of lesson.steps) {
    // Only scored work carries these fields: an unscored check-in has
    // choices but no correct one, and a teach step has neither.
    if (step.stage === "learn" || step.stage === "ready" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
    for (const choice of step.choices ?? []) if (choice.correct) values.push(choice.t);
    if ((step.kind === "order" || step.kind === "pads") && step.answer) {
      for (const entry of step.answer) {
        const item = typeof entry === "number" ? step.items?.[entry] : undefined;
        if (item) values.push(item.t);
        else if (typeof entry === "string") values.push(entry);
      }
    }
    if (step.scene?.answer) leaves(step.scene.answer);
  }
  return values;
}
