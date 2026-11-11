/**
 * Answer isolation for teaching material that no generator can rebuild.
 *
 * An automatically attached studio is re-generated against the final scored
 * work (`revalidateTeachingAttachment`). An AUTHORED step model, or the
 * worked models of a lesson-level teaching program, cannot be: it is fixed,
 * reviewed content, validated against its own lesson when it was authored.
 * What that validation cannot know is scored content that arrives later: a
 * bank item bound at prepare (its key is server-held), bridge steps added
 * at prepare, or a check inserted mid-session. For those the rule is the
 * other way round: the teaching stays, and late content that it would give
 * away is not added.
 *
 * The comparison is deliberately conservative. It reads every string and
 * number in the teaching material:
 *   - a text answer (three or more characters, with a letter, or an
 *     expression such as "2 + 3") matches anywhere in a string, ignoring
 *     case and spacing;
 *   - a number answer (integer, decimal or fraction) matches a number that
 *     stands on its own, as a value or inside text, never a digit inside a
 *     longer number or an identifier.
 * A false match costs an optional addition; a missed match would show a
 * learner the answer to scored work.
 */
// Type-only: this module is loaded from the adaptive and prepare paths and
// must not pull the tutor modules in through `types.ts`.
import type { Lesson, Step } from "./types.js";
import { scoredAnswerValues } from "./scored-answers.js";

const NUMBER_ANSWER = /^-?\d+(?:\.\d+)?(?:\/\d+)?$/;

function normalizeText(value: string): string {
  return value.normalize("NFKC").replace(/[−–]/g, "-").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Every string and number leaf of a value. */
function leaves(value: unknown, out: (string | number)[] = []): (string | number)[] {
  if (typeof value === "string" || typeof value === "number") out.push(value);
  else if (Array.isArray(value)) for (const item of value) leaves(item, out);
  else if (value && typeof value === "object") for (const item of Object.values(value)) leaves(item, out);
  return out;
}

export interface TeachingMaterialOptions {
  /** Leave this step's segment out (the auto-attached one, which is re-generated instead). */
  excludeSegmentStepId?: string | null;
}

/**
 * The teaching models a lesson carries: each step's teaching segment and
 * worked model. The teach step's own authored prose is not included: it is
 * the lesson's copy, not a model added to it.
 */
export function teachingMaterialOf(lesson: Lesson, options: TeachingMaterialOptions = {}): unknown[] {
  const material: unknown[] = [];
  for (const step of lesson.steps) {
    if (step.teaching && step.id !== options.excludeSegmentStepId) material.push(step.teaching.model);
    if (step.teachingModel) material.push(step.teachingModel);
    if (step.misconceptionReteach) material.push(step.misconceptionReteach);
  }
  return material;
}

/** True when the teaching material shows any of the given scored answers. */
export function teachingShowsAnswer(
  lesson: Lesson,
  answers: readonly (string | number)[],
  options: TeachingMaterialOptions = {},
): boolean {
  if (answers.length === 0) return false;
  const material = teachingMaterialOf(lesson, options);
  if (material.length === 0) return false;
  const shown = leaves(material);
  const numbers = new Set<string>();
  const texts: string[] = [];
  for (const leaf of shown) {
    if (typeof leaf === "number") numbers.add(String(leaf));
    else texts.push(normalizeText(leaf));
  }
  for (const answer of answers) {
    const wanted = normalizeText(String(answer));
    if (!wanted) continue;
    if (NUMBER_ANSWER.test(wanted)) {
      if (numbers.has(wanted)) return true;
      const escaped = wanted.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
      const standalone = new RegExp(`(?<![\\w.])${escaped}(?![\\w/]|\\.\\d)`);
      if (texts.some((text) => standalone.test(text))) return true;
      continue;
    }
    // Text needs a letter; an expression ("2 + 3") needs an operator
    // between numbers. Anything else is too short or too bare to mean much.
    const expression = /\d\s*[+×÷*=-]\s*\d/.test(wanted);
    if (wanted.length < 3 || !(/\p{L}/u.test(wanted) || expression)) continue;
    if (texts.some((text) => text.includes(wanted))) return true;
  }
  return false;
}

/** Scored answers of steps that were not on the lesson when it was composed. */
export function lateScoredAnswers(composed: Lesson, final: Lesson): (string | number)[] {
  const known = new Set(composed.steps.map((step) => step.id));
  const added = final.steps.filter((step) => !known.has(step.id));
  return added.length ? scoredAnswerValues({ ...final, steps: added }) : [];
}

/** Scored answers of steps about to be inserted into a running lesson. */
export function scoredAnswersOfSteps(lesson: Lesson, steps: readonly Step[]): (string | number)[] {
  return steps.length ? scoredAnswerValues({ ...lesson, steps: [...steps] }) : [];
}
