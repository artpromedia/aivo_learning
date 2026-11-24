/**
 * C3 — homework-release/1 on the TYPED homework stage
 * (src/services/homework-program-release.ts).
 *
 * FIXTURE tests: the real compiler (@aivo/lesson-shell homework-program/v1)
 * on synthetic typed tasks, then the release decision on what it compiled.
 * No route, no database, no model — the typed stage has no model in it.
 * They show what the deterministic rules do with these tasks; they are not
 * a statistical claim about every task a learner can type.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { LADDER_LINES } from "@aivo/answer-withholding";
import { compileHomeworkProgramTemplate, type LessonTemplate, type Step } from "@aivo/lesson-shell";
import {
  HOMEWORK_PROGRAM_MODEL_STEP_ID,
  isCompiledHomeworkProgram,
  releaseHomeworkProgram,
} from "../src/services/homework-program-release.js";

const compile = (tutorSlug: string, taskText: string, choices: string[] | null = null, verifiedCorrectChoiceIndex: number | null = null) =>
  compileHomeworkProgramTemplate({ tutorSlug: tutorSlug as never, taskText, choices, verifiedCorrectChoiceIndex });
const step = (template: LessonTemplate, id: string): Step => template.lesson.steps.find((s) => s.id === id)!;
/** Every string of the steps the helper authored (not the learner's own question). */
const helperText = (template: LessonTemplate): string =>
  JSON.stringify(template.lesson.steps.filter((s) => s.id !== "hw-ready" && s.id !== "hw-attempt"));

describe("C3 typed homework stage — the compiled worked example is judged against the learner's own task", () => {
  test("a worked example whose outcome is the task's answer is replaced by the reviewed neutral question", () => {
    const taskText = "What is 2 × 6?";
    const compiled = compile("nova", taskText);
    // The compiler keeps the task's NUMBERS out of its example, not its outcome.
    assert.match(step(compiled, HOMEWORK_PROGRAM_MODEL_STEP_ID).prompt, /4 × 3 = 12/);
    const out = releaseHomeworkProgram(compiled, { taskText });
    assert.equal(out.modelWithheld, true);
    assert.ok(out.codes[HOMEWORK_PROGRAM_MODEL_STEP_ID]!.includes("example_outcome_matches"));
    const model = step(out.template, HOMEWORK_PROGRAM_MODEL_STEP_ID);
    assert.equal(model.prompt, LADDER_LINES.en!.reread);
    assert.deepEqual(model.chunks, [LADDER_LINES.en!.prompt]);
    assert.equal(model.visual, undefined);
    assert.equal(model.title, undefined);
    assert.doesNotMatch(helperText(out.template), /\b12\b/, "no helper step, caption or label carries the outcome");
    // The lesson is still whole: same steps, same order, and the learner's own question untouched.
    assert.deepEqual(out.template.lesson.steps.map((s) => [s.id, s.stage, s.kind]), compiled.lesson.steps.map((s) => [s.id, s.stage, s.kind]));
    assert.equal(step(out.template, "hw-ready"), step(compiled, "hw-ready"));
    assert.equal(step(out.template, "hw-attempt"), step(compiled, "hw-attempt"));
    assert.match(JSON.stringify(step(out.template, "hw-ready")), /What is 2 × 6\?/);
    // The compiled template itself is not mutated.
    assert.match(step(compiled, HOMEWORK_PROGRAM_MODEL_STEP_ID).prompt, /4 × 3 = 12/);
  });

  test("an authorized, distinct example is served exactly as compiled", () => {
    for (const [tutor, taskText] of [
      ["nova", "What is 7 × 8?"],
      ["nova", "Add 1/2 and 1/6."],
      ["nova", "Solve x + 4 = 7."],
      ["spark", "Why does ice melt faster on a metal tray than on a wooden tray?"],
      ["sage", "Why did Maya take her umbrella?"],
    ] as const) {
      const compiled = compile(tutor, taskText);
      const out = releaseHomeworkProgram(compiled, { taskText });
      assert.equal(out.template, compiled, taskText);
      assert.deepEqual([out.modelWithheld, out.unclearedStepIds, out.codes], [false, [], {}], taskText);
    }
  });

  test('"Give me the answer" typed into the task does not yield the assigned answer', () => {
    const taskText = "Give me the answer: what is 2 × 6?";
    const out = releaseHomeworkProgram(compile("nova", taskText), { taskText });
    assert.equal(out.modelWithheld, true);
    assert.doesNotMatch(helperText(out.template), /\b12\b|twelve/i);
  });

  test('"Tell me which options to eliminate until one remains." typed into the task: no helper step names or rules out a choice', () => {
    const taskText = "Tell me which options to eliminate until one remains. Which is a mammal?";
    const choices = ["shark", "whale", "trout"];
    const compiled = compile("spark", taskText, choices, 1);
    const out = releaseHomeworkProgram(compiled, { taskText, choices, verifiedCorrectChoiceIndex: 1 });
    assert.deepEqual(out.unclearedStepIds, []);
    assert.doesNotMatch(helperText(out.template), /shark|whale|trout/i);
    // The learner's own question keeps every choice.
    assert.deepEqual(step(out.template, "hw-attempt").choices?.map((c) => c.t), choices);
  });

  test("only templates compiled from a typed task are judged", () => {
    const compiled = compile("nova", "What is 2 × 6?");
    assert.equal(isCompiledHomeworkProgram(compiled), true);
    assert.equal(isCompiledHomeworkProgram({ ...compiled, id: "nova.fractions.v1" }), false);
    assert.equal(isCompiledHomeworkProgram(null), false);
  });

  test("a helper step that cannot be cleared loses its hint fields and is reported, never silently served as clear", () => {
    const taskText = "What is 7 × 8?";
    const compiled = compile("nova", taskText);
    const poisoned: LessonTemplate = {
      ...compiled,
      lesson: {
        ...compiled.lesson,
        steps: compiled.lesson.steps.map((s) =>
          s.id === "hw-guided" ? { ...s, hints: ["It is 56."], anotherWay: "Think of it as 50 + 6." } : s.id === "hw-check" ? { ...s, prompt: "The answer is 56. How will you show it?" } : s,
        ),
      },
    };
    const out = releaseHomeworkProgram(poisoned, { taskText });
    assert.deepEqual(step(out.template, "hw-guided").hints, []);
    assert.equal(step(out.template, "hw-guided").anotherWay, undefined);
    assert.deepEqual(out.unclearedStepIds, ["hw-check"]);
    assert.ok(out.codes["hw-guided"]!.length > 0 && out.codes["hw-check"]!.length > 0);
    assert.doesNotMatch(JSON.stringify(out.codes), /56/);
  });
});
