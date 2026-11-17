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
import { normalizeTeachingAnswerToken, teachingSegmentAnswerTokens } from "./teaching-generators.js";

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
  /** Authored overlay copy to check with the same conservative answer matcher. */
  additionalMaterial?: readonly unknown[];
  /** Leave this step's segment out (the auto-attached one, which is re-generated instead). */
  excludeSegmentStepId?: string | null;
  /**
   * How a NUMBER answer is compared.
   *   - "anywhere" (default): against every number in the teaching material
   *     that stands on its own. Right for scored content whose whole answer
   *     set is being checked (a step inserted mid-session).
   *   - "answer_values": only against the values the material itself treats
   *     as answers (`teachingAnswerTokens`). Right for a bank item bound
   *     beside FIXED teaching on the same objective: an authored "make 5"
   *     model necessarily shows 5 as its own answer, and an item whose
   *     answer is 5 would be given away by it, while an item whose answer is
   *     7 is not given away by a 7 that is merely a part or a label.
   * Text answers and expressions always match anywhere.
   */
  numbers?: "anywhere" | "answer_values";
}

/** Numbers standing on their own in a string. */
function numbersIn(text: string): string[] {
  return [...text.normalize("NFKC").replace(/[−–]/g, "-").matchAll(/(?<![\w.])-?\d+(?:\.\d+)?(?:\/\d+)?(?![\w/]|\.\d)/g)].map((match) => match[0]);
}

/**
 * The values a lesson's teaching material treats as ITS OWN answers, as
 * normalized tokens:
 *   - a teaching segment: the correct label of its guided and fresh tasks
 *     and its final worked value (Nova's guard tokens), plus the numbers
 *     those labels contain;
 *   - a program's worked model: the labels and numbers of its final beat,
 *     which is where a demonstration states its result.
 * Parts, intermediate steps, grid positions and captions of earlier beats
 * are not answers and are not included.
 */
export function teachingAnswerTokens(lesson: Lesson, options: TeachingMaterialOptions = {}): Set<string> {
  const tokens = new Set<string>();
  const add = (value: string | number) => {
    const token = normalizeTeachingAnswerToken(value);
    if (token) tokens.add(token);
    if (typeof value === "string") for (const number of numbersIn(value)) tokens.add(normalizeTeachingAnswerToken(number));
  };
  for (const step of lesson.steps) {
    if (step.teaching && step.id !== options.excludeSegmentStepId) {
      try {
        for (const token of teachingSegmentAnswerTokens(step.teaching)) add(token);
      } catch {
        // A tutor whose model is not one of Nova's shapes: its task answers below still count.
      }
      const model = step.teaching.model as unknown as {
        guided?: { choices?: { label?: unknown }[]; correct?: unknown; right?: unknown };
        misconception?: { fresh?: { choices?: { label?: unknown }[]; correct?: unknown; right?: unknown } };
      };
      for (const task of [model.guided, model.misconception?.fresh]) {
        const correct = typeof task?.correct === "number" ? task.choices?.[task.correct]?.label : undefined;
        if (typeof correct === "string" || typeof correct === "number") add(correct);
      }
    }
    const worked = step.teachingModel;
    const last = worked?.beats[worked.beats.length - 1];
    if (last) for (const leaf of leaves([last.state, last.caption, last.staticEquivalent])) add(leaf);
  }
  return tokens;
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
  const material = [...teachingMaterialOf(lesson, options), ...(options.additionalMaterial ?? [])];
  if (material.length === 0) return false;
  const shown = leaves(material);
  const numbers = new Set<string>();
  const texts: string[] = [];
  for (const leaf of shown) {
    if (typeof leaf === "number") numbers.add(String(leaf));
    else texts.push(normalizeText(leaf));
  }
  let answerTokens: Set<string> | undefined;
  for (const answer of answers) {
    const wanted = normalizeText(String(answer));
    if (!wanted) continue;
    if (NUMBER_ANSWER.test(wanted)) {
      if (options.numbers === "answer_values") {
        answerTokens ??= teachingAnswerTokens(lesson, options);
        if (answerTokens.has(normalizeTeachingAnswerToken(wanted))) return true;
        continue;
      }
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

export function teachingChoiceIdentifiers(step: Step): string[] {
  return (step.choices ?? []).map((choice) => choice.t).filter((label) => /^(?:[\p{L}][\p{L}-]*\s+){0,3}(?:[a-z]|\d{1,3})$/iu.test(label.trim()));
}

export function teachingIdentifiesCorrectChoice(step: Step, material: unknown): boolean {
  const choices = step.choices ?? [];
  if (choices.length < 2 || !choices.some((choice) => choice.correct)) return false;
  const matcher = (label: string) => new RegExp(`(?<![\\p{L}\\p{N}_])${normalizeText(label).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "u");
  return leaves(material).some((leaf) => {
    const text = normalizeText(String(leaf));
    const mentioned = choices.filter((choice) => matcher(choice.t).test(text));
    if (!mentioned.some((choice) => choice.correct)) return false;
    if (mentioned.length < choices.length) return true;
    return mentioned.some((choice) => choice.correct && new RegExp(`${matcher(choice.t).source}\\s+(?:(?:is|shows|represents|equals)\\s+(?:\\d|one\\b|half\\b)|is\\s+(?:the\\s+)?(?:correct|answer)\\b)`, "u").test(text));
  });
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
