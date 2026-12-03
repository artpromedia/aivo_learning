// Type-only imports: this module is loaded from inside the tutor modules that
// `types.ts` itself depends on, so a runtime import of it would be a cycle.
import type { SceneAnswer } from "@aivo/content-pack/scene-spec";
import type { Lesson } from "./types.js";

type Push = (value: unknown) => void;

/** Every string and number under `value`, skipping properties named in `skip`. */
function pushLeaves(value: unknown, push: Push, skip: ReadonlySet<string> = NO_KEYS): void {
  if (typeof value === "string" || typeof value === "number") push(value);
  else if (Array.isArray(value)) for (const item of value) pushLeaves(item, push, skip);
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) if (!skip.has(key)) pushLeaves(item, push, skip);
  }
}

const NO_KEYS: ReadonlySet<string> = new Set();

/**
 * The values of a scene answer that decide a verdict.
 *
 * Counted: the scoring key that `projectSceneAnswerForClient` keeps on the
 * server (`SCENE_SERVER_HELD_ANSWER_FIELDS` in content-pack), plus the two
 * targets the client sees because the activity itself names them: the beat
 * an echo scene plays back and the angle a range scene asks for. That is a
 * choice's `correct` option; a count's `target`; a range's `target` and
 * `tolerance`; the `expected` values, `proofGraph` node ids and stored
 * `solution` of a values answer; the `accepted` / `accept` lists of assign,
 * sequence and assignments answers; a path's `from`, `to`, `mustVisit` and
 * `maxSteps`; an echo's `pattern`; and a program's reference `solution` and
 * hidden tests (inputs and the output they expect). A program's statements
 * count whole, `op` included: the ops ("move", "turnLeft") are the cards the
 * learner places, so for a program they are the answer, not a tag.
 *
 * Not counted, because none of it is a value a learner gives or the server
 * holds back:
 * - `kind` on every answer is a discriminator tag ("values", "range"). The
 *   text guards match by substring, so the tag refused any copy with the
 *   ordinary word in it: "the x values", "arrange".
 * - a choice's `options`, `question` and `reduced` are its stimulus: the
 *   options other than `correct` are distractors, as on a step's own
 *   choices, and `reduced` is a list of option indexes for a render flag.
 * - `numericGrammar` (count, range) says how typed numbers are read:
 *   decimal and grouping marks, unit labels and their multipliers.
 * - `equivalence` (values) names a comparison mode.
 * - a hidden test's `id` names the test.
 * - placement, goal and none answers carry nothing but their tag: a
 *   placement is judged against the scene's zones, a goal by simulating the
 *   learner's plan, and none is unscored.
 */
function pushSceneAnswerValues(answer: SceneAnswer, push: Push): void {
  switch (answer.kind) {
    case "assign":
      pushLeaves(answer.accepted, push);
      return;
    case "path":
      push(answer.from);
      push(answer.to);
      push(answer.maxSteps);
      pushLeaves(answer.mustVisit, push);
      return;
    case "program":
      pushLeaves(answer.solution, push);
      for (const test of answer.hiddenTests ?? []) {
        pushLeaves(test.inputs, push);
        pushLeaves(test.expectSay, push);
      }
      return;
    case "choice":
      push(answer.correct);
      return;
    case "count":
      push(answer.target);
      return;
    case "range":
      push(answer.target);
      push(answer.tolerance);
      return;
    case "echo":
      pushLeaves(answer.pattern, push);
      return;
    case "values":
      pushLeaves(answer.expected, push);
      pushLeaves(answer.proofGraph, push);
      pushLeaves(answer.solution, push);
      return;
    case "sequence":
    case "assignments":
      pushLeaves(answer.accept, push);
      return;
    case "placement":
    case "goal":
    case "none":
      return;
    default: {
      // A new answer kind must decide above what it scores: this line stops
      // compiling until it does. At run time a stored answer of a kind this
      // build does not know counts every leaf but its own tag, so the guards
      // refuse too much rather than miss an answer. Only the top-level `kind`
      // is the tag; a `kind` nested inside the answer may be a scored value.
      const unknown: never = answer;
      for (const [key, item] of Object.entries(unknown as object)) if (key !== "kind") pushLeaves(item, push);
    }
  }
}

/**
 * The raw values a learner is scored on, in authored form: correct choice
 * text, the labels of an ordering task in their correct order, and the
 * values of a scene's answer that decide its verdict
 * (`pushSceneAnswerValues`). This is the definition of "a scored answer"
 * for tutors whose guard compares the model with the lesson's scored work.
 * It deliberately excludes everything else on a scored step: its stage and
 * kind names, mastery weights, prompts and hints are not answers, and
 * treating them as such refused models over words like "guided" or a
 * mastery delta of 10.
 */
export function scoredAnswerValues(lesson: Lesson): (string | number)[] {
  const values: (string | number)[] = [];
  // A field the answer leaves out (an optional one, or a scene already
  // stripped for the client) adds nothing.
  const push: Push = (value) => {
    if (typeof value === "string" || typeof value === "number") values.push(value);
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
    // A served lesson's step holds the stored scene, whose answer is the full
    // scoring rule; `ClientSceneSpec` is only the type the client sees.
    if (step.scene?.answer) pushSceneAnswerValues(step.scene.answer as SceneAnswer, push);
  }
  return values;
}
