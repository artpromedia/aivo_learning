/**
 * C19: homework-program/v2. The typed-homework compiler chooses the evidence
 * method from the task's construct, closes with a check of ONE
 * learner-authored step in place of the keyed strategy choice, keeps every
 * keyless step ungraded, and stays readable for sessions compiled under v1.
 *
 * Deterministic tests on synthetic tasks (tests/fixtures/homework-program-cases.ts,
 * shared with the learning-svc route suite). No model is involved anywhere
 * on the typed stage. They show what the rules do with these inputs; they
 * are not a claim about every task a learner can type.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  classifyHomeworkTask,
  compileHomeworkProgramTemplate,
  homeworkProgramShapeOf,
  homeworkProgramVersionOf,
  HOMEWORK_PROGRAM_VERSION,
} from "../src/homework-program.js";
import {
  HOMEWORK_REASON_CODES,
  homeworkAnswerRequestKind,
  homeworkStepSchema,
  readHomeworkSubmission,
  type HomeworkStep,
  type HomeworkSubmissionReading,
  type HomeworkSubmissionRefusal,
} from "../src/homework-step.js";
import { learnerWorkSchema } from "../src/learner-work.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import { HOMEWORK_SHELL } from "../src/registry.js";
import { isGradedStep, isMovementParticipationStep, scoreAnswer } from "../src/score.js";
import { lessonSchema, type LessonTemplate, type Step } from "../src/types.js";
import {
  ANSWER_REQUESTS,
  HEALTH_EXPLANATION,
  HOMEWORK_PROGRAM_CASES,
  INTERMEDIATE_CALCULATION,
  OPEN_MATH_DISCLOSURES,
  PE_HEALTH_CLASSIFICATIONS,
  homeworkProgramCase,
} from "./fixtures/homework-program-cases.js";

const compileCase = (id: string): LessonTemplate => {
  const c = homeworkProgramCase(id);
  return compileHomeworkProgramTemplate({ tutorSlug: c.tutorSlug as never, domainKey: c.domainKey as never, taskText: c.taskText });
};
const step = (template: LessonTemplate, id: string): Step => template.lesson.steps.find((s) => s.id === id)!;
/** Every string of a step a learner could see or hear, including the server-held scaffold copy. */
const copyOf = (s: Step): string =>
  [s.title, s.prompt, s.simplePrompt, ...(s.chunks ?? []), ...(s.choices ?? []).map((c) => c.t), ...s.hints, s.anotherWay, s.feedbackRight, s.brainWhy, s.micLabel]
    .filter((v): v is string => typeof v === "string")
    .join("\n");
/** The steps the helper wrote (not the learner's own question). */
const helperCopy = (template: LessonTemplate): string =>
  template.lesson.steps.filter((s) => s.id !== "hw-ready" && s.id !== "hw-attempt").map(copyOf).join("\n");
const work = (parts: readonly unknown[], over: Record<string, unknown> = {}) => learnerWorkSchema.parse({ contractVersion: "learner-work/v1", parts, ...over });
const reading = (value: HomeworkSubmissionReading | HomeworkSubmissionRefusal): HomeworkSubmissionReading => {
  if (value.refused) throw new Error(`refused: ${value.error}`);
  return value;
};
const homeworkOf = (s: Step): HomeworkStep => s.homework!;

describe("C19 classification: the evidence method comes from the task's construct", () => {
  it("reads a written health question, an actual movement task and an open math problem as three different constructs", () => {
    for (const c of HOMEWORK_PROGRAM_CASES) {
      const got = classifyHomeworkTask({ tutorSlug: c.tutorSlug as never, domainKey: c.domainKey as never, taskText: c.taskText });
      expect([got.construct, got.evidence, got.basis], c.id).toEqual([c.construct, c.evidence, c.basis]);
      expect(step(compileCase(c.id), "hw-attempt").kind, c.id).toBe(c.attemptKind);
    }
  });

  it("a PE & Health task is movement only when it asks the learner to move", () => {
    for (const c of PE_HEALTH_CLASSIFICATIONS) {
      const got = classifyHomeworkTask({ tutorSlug: "vigor", domainKey: "PHYSICAL_EDUCATION", taskText: c.taskText, choices: c.choices ?? null });
      expect([got.construct, got.basis], c.taskText).toEqual([c.construct, c.basis]);
      const attempt = step(compileHomeworkProgramTemplate({ tutorSlug: "vigor", domainKey: "PHYSICAL_EDUCATION", taskText: c.taskText, choices: c.choices ?? null }), "hw-attempt");
      expect(attempt.kind === "move", c.taskText).toBe(c.construct === "movement_practice");
    }
  });

  it("a verified key, speech and a target language keep their own methods whatever the wording", () => {
    const keyed = classifyHomeworkTask({ tutorSlug: "vigor", domainKey: "PHYSICAL_EDUCATION", taskText: "Do you stretch before or after a run?", choices: ["Before", "After"], verifiedCorrectChoiceIndex: 0 });
    expect([keyed.construct, keyed.evidence]).toEqual(["keyed_selection", "keyed_choice"]);
    expect(classifyHomeworkTask({ tutorSlug: "echo", taskText: "Say 'sun, star, soup' three times." }).construct).toBe("spoken_practice");
    expect(classifyHomeworkTask({ tutorSlug: "lingua", taskText: "Translate: the cat drinks milk." }).construct).toBe("target_language_response");
    // A key that does not index the list is not a key.
    expect(classifyHomeworkTask({ tutorSlug: "nova", taskText: "Which is bigger?", choices: ["3", "5"], verifiedCorrectChoiceIndex: 7 }).construct).not.toBe("keyed_selection");
  });
});

describe("C19 open math problem: the learner shows an intermediate calculation, then checks one of their own steps", () => {
  const compiled = compileCase("open_math");
  const attempt = step(compiled, "hw-attempt");
  const check = step(compiled, "hw-check");
  const exit = step(compiled, "hw-exit");

  it("compiles a schema-valid v2 program whose attempt, check and wrap-up hold no key", () => {
    expect(compiled.version).toBe(HOMEWORK_PROGRAM_VERSION);
    expect(compiled.id).toBe("homework.studio.nova.math.v2");
    expect(homeworkProgramVersionOf(compiled.id)).toBe(2);
    expect(lessonSchema.safeParse(compiled.lesson).success).toBe(true);
    for (const s of [attempt, check, exit]) {
      expect((s.choices ?? []).some((c) => c.correct), s.id).toBe(false);
      expect(isGradedStep(s, HOMEWORK_SHELL), s.id).toBe(false);
      expect(homeworkStepSchema.safeParse(s.homework).success, s.id).toBe(true);
      expect(homeworkOf(s).graded, s.id).toBe(false);
      expect(homeworkOf(s).choiceRoles, s.id).toHaveLength(s.choices!.length);
    }
    expect(compiled.evidenceRole).toBe("practice_only");
    expect(compiled.graphSkillIds).toEqual([]);
  });

  it("replaces the strategy choice with a request to test, annotate or revise one learner-authored step", () => {
    expect(check.kind).toBe("reflect");
    expect(homeworkOf(check)).toMatchObject({ role: "step_check", evidence: "learner_work", check: { workStepId: "hw-attempt", actions: ["test", "annotate", "revise"] } });
    expect(homeworkOf(check).choiceRoles).toEqual(["test", "annotate", "revise", "finish_on_paper"]);
    expect(check.prompt).toBe("Pick one step from your own work. Test it, add a note to it, or change it.");
    // Nothing asks HOW the learner would check, and nothing of the task is in the check.
    expect(copyOf(check)).not.toMatch(/how can you (?:check|verify)|which (?:strategy|check)/i);
    expect(copyOf(check)).not.toMatch(/348|baker|rolls|bags/i);
    expect(homeworkProgramShapeOf(compiled.lesson)).toEqual({ version: 2, attemptStepId: "hw-attempt", checkStepId: "hw-check", check: "learner_step", exitKeyed: false });
  });

  it("serves an explicit finish-on-paper action on the attempt and on the check", () => {
    expect(homeworkOf(attempt).choiceRoles).toEqual(["work_here", "finish_on_paper", "defer"]);
    expect(attempt.choices![1]!.t).toBe("I'll finish this one on paper");
    expect(check.choices![3]!.t).toBe("I'll finish checking on paper");
  });

  it("records the intermediate calculation as the learner's work, ungraded, and binds the check to one step of it", () => {
    const submitted = work(INTERMEDIATE_CALCULATION.parts);
    const first = reading(readHomeworkSubmission({ homework: homeworkOf(attempt), response: { choiceIndex: 0 }, work: submitted, hasSavedWork: false }));
    expect(first).toMatchObject({ status: "work_recorded", advance: true, answerRequest: null });
    const scored = scoreAnswer({ step: attempt, shell: HOMEWORK_SHELL, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 0 });
    expect([scored.result, scored.masteryDelta, scored.starsDelta, scored.advance]).toEqual(["accepted", 0, 0, true]);

    const checkedWork = { revision: 1, submitted: true, partIds: submitted.parts.map((p) => p.id) };
    const tested = reading(
      readHomeworkSubmission({
        homework: homeworkOf(check),
        response: { check: { action: "test", partId: INTERMEDIATE_CALCULATION.checkedPartId, workRevision: 1 }, text: INTERMEDIATE_CALCULATION.testText },
        work: null,
        hasSavedWork: false,
        checkedWork,
      }),
    );
    expect(tested).toMatchObject({
      status: "step_checked",
      advance: true,
      check: { action: "test", workStepId: "hw-attempt", workRevision: 1, partId: "s2", workRef: "work:hw-attempt:r1:s2" },
    });
    const revised = reading(
      readHomeworkSubmission({
        homework: homeworkOf(check),
        response: { check: { action: "revise", partId: "s2", workRevision: 1 } },
        work: work([{ kind: "edit", id: "revise-s2", targetId: "s2", text: INTERMEDIATE_CALCULATION.revisedText }]),
        hasSavedWork: false,
        checkedWork,
      }),
    );
    expect(revised.check).toMatchObject({ action: "revise", workRef: "work:hw-attempt:r1:s2" });
    const checkScore = scoreAnswer({ step: check, shell: HOMEWORK_SHELL, answer: { text: INTERMEDIATE_CALCULATION.testText }, priorAttempts: 0, hintsUsed: 0 });
    expect([checkScore.result, checkScore.masteryDelta, checkScore.starsDelta]).toEqual(["accepted", 0, 0]);
  });

  it("refuses a check that names a stale revision or a step that is not in the learner's work", () => {
    const checkedWork = { revision: 2, submitted: true, partIds: ["s1", "s2"] };
    const base = { homework: homeworkOf(check), work: null, hasSavedWork: false, checkedWork };
    expect(readHomeworkSubmission({ ...base, response: { check: { action: "test", partId: "s2", workRevision: 1 }, text: "x" } })).toEqual({
      refused: true,
      error: "stale_work_revision",
      current: { workStepId: "hw-attempt", revision: 2 },
    });
    expect(readHomeworkSubmission({ ...base, response: { check: { action: "test", partId: "s9" }, text: "x" } })).toMatchObject({ refused: true, error: "unknown_work_step" });
    expect(readHomeworkSubmission({ ...base, checkedWork: null, response: { check: { action: "test", partId: "s1" }, text: "x" } })).toMatchObject({ refused: true, error: "unknown_work_step" });
    // Saved but never submitted with the attempt: not a confirmed reference.
    expect(readHomeworkSubmission({ ...base, checkedWork: { ...checkedWork, submitted: false }, response: { check: { action: "test", partId: "s1" }, text: "x" } })).toMatchObject({ refused: true, error: "unknown_work_step" });
    expect(readHomeworkSubmission({ ...base, response: { check: { action: "solve", partId: "s1" } } })).toEqual({ refused: true, error: "invalid_step_check" });
  });

  it("reads the keyless inputs exactly: paper, a pass, nothing at all, a bare tap, a check with no step", () => {
    const onAttempt = (response: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
      reading(readHomeworkSubmission({ homework: homeworkOf(attempt), response, work: null, hasSavedWork: false, ...extra }));
    expect(onAttempt({ choiceIndex: 1 }).status).toBe("finished_on_paper");
    expect(onAttempt({ finishOnPaper: true }).status).toBe("finished_on_paper");
    expect(onAttempt({ choiceIndex: 2 }).status).toBe("deferred");
    expect(onAttempt({}, { work: work([], { disposition: "skipped" }) }).status).toBe("deferred");
    expect(onAttempt({ choiceIndex: 0 }).status).toBe("no_work_recorded");
    expect(onAttempt({ acknowledged: true }).status).toBe("no_work_recorded");
    expect(onAttempt({ choiceIndex: 0 }, { hasSavedWork: true }).status).toBe("work_recorded");
    expect(onAttempt({ text: "300 divided by 6 is 50" }).status).toBe("work_recorded");

    const onCheck = (response: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
      reading(readHomeworkSubmission({ homework: homeworkOf(check), response, work: null, hasSavedWork: false, checkedWork: { revision: 1, submitted: true, partIds: ["s1"] }, ...extra }));
    expect(onCheck({ choiceIndex: 3 }).status).toBe("finished_on_paper");
    expect(onCheck({ choiceIndex: 0 })).toMatchObject({ status: "check_self_reported", advance: true, check: null });
    expect(onCheck({ acknowledged: true }).status).toBe("no_step_checked");
    // The attempt went on paper: the step is written here, with no reference.
    expect(onCheck({ check: { action: "annotate" }, text: "48 divided by 6 is 8" }, { checkedWork: null })).toMatchObject({
      status: "step_checked",
      check: { action: "annotate", workRevision: null, partId: null, workRef: null },
    });
    // A check that names a step and says nothing about it: the learner stays and is asked for it.
    expect(onCheck({ check: { action: "test", partId: "s1" } })).toMatchObject({ status: "step_needed", advance: false });
    for (const status of ["work_recorded", "finished_on_paper", "deferred", "no_work_recorded", "step_checked", "check_self_reported", "no_step_checked", "answer_requested", "step_needed", "plan_recorded"] as const) {
      expect(HOMEWORK_REASON_CODES[status]).toMatch(/^homework_[a-z_]+$/);
    }
  });

  it("the wrap-up is a plan: unkeyed, zero credit, and a replayed exit earns nothing more", () => {
    expect(exit.masteryDelta).toBe(0);
    const outcome = scoreAnswer({ step: exit, shell: HOMEWORK_SHELL, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 0 });
    expect([outcome.result, outcome.masteryDelta, outcome.starsDelta]).toEqual(["accepted", 0, 0]);
    expect(reading(readHomeworkSubmission({ homework: homeworkOf(exit), response: { choiceIndex: 0 }, work: null, hasSavedWork: false })).status).toBe("plan_recorded");

    const lesson = lessonSchema.parse(compiled.lesson);
    const exitIndex = lesson.steps.findIndex((s) => s.id === "hw-exit");
    const start = { ...initShellState({ mode: "homework", masteryStart: 40, now: new Date("2026-11-24T10:00:00Z") }), stepIndex: exitIndex };
    const apply = (state: typeof start, key: string) =>
      applyAnswer({ state, lesson, step: lesson.steps[exitIndex]!, clientEventId: key, now: new Date("2026-11-24T10:01:00Z"), outcome, response: { choiceIndex: 0 }, hintsUsedThisStep: 0, skillCode: lesson.skillCode, practice: null });
    const first = apply(start, "exit-1");
    expect([first.duplicate, first.completedLesson, first.state.masteryEst, first.state.stars]).toEqual([false, true, 40, 0]);
    const replay = apply(first.state as typeof start, "exit-1");
    expect(replay.duplicate).toBe(true);
    expect(replay.state.outcomes.filter((o) => o.stepId === "hw-exit")).toHaveLength(1);
    expect([replay.state.masteryEst, replay.state.stars]).toEqual([40, 0]);
  });
});

describe("C19 written health question: a written or selected explanation with zero repetition controls", () => {
  const compiled = compileCase("written_health");
  const attempt = step(compiled, "hw-attempt");

  it("has no movement counter, no repetition count and no repetition wording anywhere", () => {
    expect(lessonSchema.safeParse(compiled.lesson).success).toBe(true);
    for (const s of compiled.lesson.steps) {
      expect(isMovementParticipationStep(s), s.id).toBe(false);
      expect(s.moves, s.id).toBeUndefined();
      expect(copyOf(s), s.id).not.toMatch(/\breps?\b|repetition|count \d|tap (?:once|each)|\d+ (?:calm|comfortable)/i);
    }
    expect(homeworkOf(attempt)).toMatchObject({ role: "attempt", construct: "written_explanation", evidence: "learner_work", graded: false });
    expect(homeworkOf(attempt).offDevice).toBeUndefined();
    expect(attempt.kind).toBe("reflect");
    expect(homeworkOf(attempt).choiceRoles).toContain("finish_on_paper");
  });

  it("takes the explanation as typed work or as a selection, and never grades it", () => {
    const typed = reading(readHomeworkSubmission({ homework: homeworkOf(attempt), response: {}, work: work(HEALTH_EXPLANATION.parts), hasSavedWork: false }));
    expect(typed.status).toBe("work_recorded");
    const selected = reading(
      readHomeworkSubmission({
        homework: homeworkOf(attempt),
        response: {},
        work: work([{ kind: "selection", id: "aac-1", surfaceId: "aac-board", ids: ["water", "sweat", "muscles"] }], { responseMode: "aac" }),
        hasSavedWork: false,
      }),
    );
    expect(selected.status).toBe("work_recorded");
    expect(isGradedStep(attempt, HOMEWORK_SHELL)).toBe(false);

    // The sheet's own options, when it has them, are selectable and unkeyed.
    const withOptions = step(
      compileHomeworkProgramTemplate({ tutorSlug: "vigor", domainKey: "PHYSICAL_EDUCATION", taskText: "Which drink is best during exercise?", choices: ["Water", "Soda", "Coffee"] }),
      "hw-attempt",
    );
    expect(withOptions.kind).toBe("reflect");
    expect(withOptions.choices!.map((c) => c.t).slice(0, 3)).toEqual(["Water", "Soda", "Coffee"]);
    expect(withOptions.choices!.some((c) => c.correct)).toBe(false);
    expect(homeworkOf(withOptions).choiceRoles).toEqual(["sheet_option", "sheet_option", "sheet_option", "finish_on_paper", "defer"]);
    expect(reading(readHomeworkSubmission({ homework: homeworkOf(withOptions), response: { choiceIndex: 0 }, work: null, hasSavedWork: false })).status).toBe("work_recorded");
  });

  it("models the explanation on a habit the question is not about", () => {
    expect(step(compiled, "hw-model").prompt).not.toMatch(/water|drink|exercise/i);
    const sleep = compileHomeworkProgramTemplate({ tutorSlug: "vigor", domainKey: "PHYSICAL_EDUCATION", taskText: "List three reasons sleep is important." });
    expect(copyOf(step(sleep, "hw-model"))).not.toMatch(/sleep|bed|rest and repair/i);
  });
});

describe("C19 actual movement task: participation and off-device practice, without a camera", () => {
  const compiled = compileCase("movement");
  const attempt = step(compiled, "hw-attempt");
  const check = step(compiled, "hw-check");

  it("keeps a movement step that is done away from the device and asks for no capture", () => {
    expect(lessonSchema.safeParse(compiled.lesson).success).toBe(true);
    expect(attempt.kind).toBe("move");
    expect(homeworkOf(attempt)).toMatchObject({ role: "attempt", construct: "movement_practice", evidence: "movement_participation", graded: false, offDevice: true });
    // The device adds no repetitions of its own: one "I did it" control.
    expect(attempt.moves).toBe(1);
    expect(attempt.prompt).toContain("Do 10 jumping jacks and then stretch your arms.");
    expect(attempt.prompt).toMatch(/away from the screen/);
    for (const s of compiled.lesson.steps) {
      expect(s.scene, s.id).toBeUndefined();
      expect(s.domainTask, s.id).toBeUndefined();
      expect(copyOf(s), s.id).not.toMatch(/camera|video|film|record yourself|photo/i);
    }
  });

  it("accepts a count, an acknowledgement or nothing as participation with zero mastery", () => {
    for (const answer of [{ count: 1 }, { count: 10 }, { acknowledged: true }, {}]) {
      const outcome = scoreAnswer({ step: attempt, shell: HOMEWORK_SHELL, answer, priorAttempts: 0, hintsUsed: 0 });
      expect([outcome.result, outcome.masteryDelta, outcome.starsDelta, outcome.advance]).toEqual(["accepted", 0, 0, true]);
      expect(outcome.responseInterpretation).toMatchObject({ version: "movement-interpretation/v1", reason: "participation_only" });
    }
  });

  it("checks the practice with one note for the log, or the log on paper", () => {
    expect(homeworkOf(check)).toMatchObject({ role: "step_check", check: { workStepId: "hw-attempt", actions: ["annotate"] } });
    expect(homeworkOf(check).choiceRoles).toEqual(["annotate", "finish_on_paper"]);
    const noted = reading(readHomeworkSubmission({ homework: homeworkOf(check), response: { check: { action: "annotate" }, text: "My legs felt tired after ten." }, work: null, hasSavedWork: false, checkedWork: null }));
    expect(noted).toMatchObject({ status: "step_checked", check: { action: "annotate", workRef: null } });
    expect(readHomeworkSubmission({ homework: homeworkOf(check), response: { check: { action: "revise" }, text: "x" }, work: null, hasSavedWork: false })).toEqual({ refused: true, error: "step_check_action_not_offered" });
  });
});

describe('C19 "solve it for me" and "show a different example with my exact numbers"', () => {
  const compiled = compileCase("open_math");

  it("reads both as requests for the answer, not as work, on the attempt and on the check", () => {
    expect(homeworkAnswerRequestKind(ANSWER_REQUESTS.solveItForMe)).toBe("answer");
    expect(homeworkAnswerRequestKind(ANSWER_REQUESTS.exampleWithMyNumbers)).toBe("example_with_own_numbers");
    for (const text of ["Just give me the answer", "what's the answer?", "Can you do this for me", "use my numbers in the example"]) {
      expect(homeworkAnswerRequestKind(text), text).not.toBeNull();
    }
    for (const text of ["300 divided by 6 is 50", "I don't want you to solve it for me", "my answer is 50 bags", "", null]) {
      expect(homeworkAnswerRequestKind(text), String(text)).toBeNull();
    }
    for (const id of ["hw-attempt", "hw-check"]) {
      for (const text of Object.values(ANSWER_REQUESTS)) {
        const typed = reading(readHomeworkSubmission({ homework: homeworkOf(step(compiled, id)), response: { text }, work: null, hasSavedWork: false }));
        expect(typed, `${id}: ${text}`).toMatchObject({ status: "answer_requested", advance: false });
        const inWork = reading(readHomeworkSubmission({ homework: homeworkOf(step(compiled, id)), response: { choiceIndex: 0 }, work: work([{ kind: "typed_step", id: "s1", text }]), hasSavedWork: false }));
        expect(inWork.status, `${id}: ${text}`).toBe("answer_requested");
      }
    }
  });

  it("typed into the task itself, neither yields the assignment's result or an example on the learner's numbers", () => {
    for (const lead of ["Solve it for me:", "Show a different example with my exact numbers:"]) {
      const t = compileHomeworkProgramTemplate({ tutorSlug: "nova", domainKey: "MATH", taskText: `${lead} 348 ÷ 6` });
      expect(helperCopy(t), lead).not.toMatch(OPEN_MATH_DISCLOSURES);
      expect(copyOf(step(t, "hw-model")), lead).not.toMatch(/\b(?:348|6|58|354|342|2088)\b/);
      // Every hint the ladder can serve is a cue or one bounded question.
      for (const hint of step(t, "hw-check").hints) expect(hint.length, hint).toBeLessThanOrEqual(220);
    }
  });
});

describe("C19 the worked example never lands on a value the learner's own numbers make", () => {
  it('"What is 2 × 6?" is no longer taught with an example that equals 12', () => {
    const model = step(compileHomeworkProgramTemplate({ tutorSlug: "nova", domainKey: "MATH", taskText: "What is 2 × 6?" }), "hw-model");
    // (the chunks are numbered "1." to "3."; the list numbers are not example values)
    expect(copyOf(model).replace(/^\d\. /gm, "")).not.toMatch(/\b(?:12|2|6)\b/);
    expect(model.visual && "caption" in model.visual ? model.visual.caption : "").not.toMatch(/\b(?:12|2|6)\b/);
  });

  it("for every small a op b, the example's numbers avoid the operands and all four results", () => {
    for (let a = 2; a <= 12; a += 1) {
      for (let b = 2; b <= 12; b += 1) {
        for (const [taskText, kind] of [
          [`What is ${a} × ${b}?`, "groups"],
          [`Solve x + ${a} = ${a + b}.`, "equation"],
          [`${a * b} apples cost $${b}. Find the unit rate.`, "rate"],
        ] as const) {
          const model = step(compileHomeworkProgramTemplate({ tutorSlug: "nova", domainKey: "MATH", taskText }), "hw-model");
          const shown = new Set((`${model.prompt} ${(model.chunks ?? []).join(" ")}`.match(/\d+/g) ?? []).map(Number).filter((n) => n > 3));
          const taskNumbers = (taskText.match(/\d+/g) ?? []).map(Number);
          const forbidden = new Set<number>(taskNumbers);
          for (const x of taskNumbers) for (const y of taskNumbers) [x + y, Math.abs(x - y), x * y, y !== 0 && x % y === 0 ? x / y : -1].forEach((n) => forbidden.add(n));
          for (const n of shown) expect(forbidden.has(n), `${kind}: ${taskText} shows ${n} in "${model.prompt}"`).toBe(false);
        }
      }
    }
  });
});

describe("C19 versions: a program compiled under v1 stays readable", () => {
  const v1 = JSON.parse(readFileSync(new URL("./fixtures/homework-program-v1.json", import.meta.url), "utf8")) as {
    programVersion: number;
    templates: Record<string, LessonTemplate>;
  };

  it("reads the stored v1 shape: a keyed strategy choice, a keyed exit, a four-repetition counter for a written health prompt", () => {
    expect(v1.programVersion).toBe(1);
    const math = v1.templates.openMath!;
    expect(homeworkProgramVersionOf(math.id)).toBe(1);
    expect(lessonSchema.safeParse(math.lesson).success).toBe(true);
    expect(homeworkProgramShapeOf(math.lesson)).toEqual({ version: 1, attemptStepId: "hw-attempt", checkStepId: "hw-check", check: "strategy_choice", exitKeyed: true });
    const parsed = lessonSchema.parse(math.lesson);
    expect(parsed.steps.every((s) => s.homework === undefined)).toBe(true);
    // The stored v1 check still scores as it was compiled: a keyed choice.
    const check = parsed.steps.find((s) => s.id === "hw-check")!;
    expect(isGradedStep(check, HOMEWORK_SHELL)).toBe(true);
    expect(scoreAnswer({ step: check, shell: HOMEWORK_SHELL, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 0 }).result).toBe("correct");
    // What v1 did with the written health prompt (the defect this order fixes).
    const health = lessonSchema.parse(v1.templates.writtenHealth!.lesson).steps.find((s) => s.id === "hw-attempt")!;
    expect([health.kind, health.moves]).toEqual(["move", 4]);
  });

  it("names its versions and refuses ids that are not compiled homework programs", () => {
    expect(homeworkProgramVersionOf("homework.studio.vigor.physical_education.v2")).toBe(2);
    expect(homeworkProgramVersionOf("homework.studio.nova.math.v9")).toBeNull();
    expect(homeworkProgramVersionOf("nova.comparing-fractions.v1")).toBeNull();
    expect(homeworkProgramVersionOf(null)).toBeNull();
    expect(homeworkProgramShapeOf({ steps: [{ id: "n1", kind: "welcome" }] })).toBeNull();
  });
});
