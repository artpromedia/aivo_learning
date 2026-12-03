/**
 * Answer isolation for teaching that cannot be re-generated: authored step
 * models and the worked models of a lesson-level program. Scored content
 * that arrives after such teaching was authored (a bank item bound at
 * prepare, bridge steps, a check inserted mid-session) must not be added
 * when the teaching would give its answer away.
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTORS_SCENES, SCENE_SERVER_HELD_ANSWER_FIELDS, SEED_SCENES, sceneAnswerSchema, type SceneAnswer, type SceneSpec } from "@aivo/content-pack";
import { composeAdaptation, type AdaptiveContext } from "../src/adaptive-insertion.js";
import { composeLesson } from "../src/compose.js";
import { initShellState } from "../src/machine.js";
import { scoredAnswerValues } from "../src/scored-answers.js";
import { lateScoredAnswers, scoredAnswersOfSteps, teachingAnswerTokens, teachingMaterialOf, teachingShowsAnswer } from "../src/teaching-isolation.js";
import { getTemplateById } from "../src/templates/index.js";
import type { Lesson, Step, TutorAdaptationProfile } from "../src/types.js";

const T0 = new Date("2026-11-11T10:00:00.000Z");

function composed(id: string) {
  const template = getTemplateById(id)!;
  const adaptation = {
    learnerTenantId: "t", tutorSlug: template.tutorSlug, subject: "x", gradeLevel: null, targetGradeLevel: null,
    currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
    strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
  } as unknown as TutorAdaptationProfile;
  return composeLesson({ template, adaptation, mode: "lesson" });
}

/** A lesson whose only teaching model says what the test needs it to say. */
function lessonWithModel(model: unknown): Lesson {
  const base = composed("nova.comparing-fractions.v1").lesson;
  const index = base.steps.findIndex((step) => step.teaching);
  return { ...base, steps: base.steps.map((step, i) => (i === index ? { ...step, teaching: { ...step.teaching!, model: model as never } } : step)) };
}

describe("what counts as the teaching showing an answer", () => {
  const lesson = lessonWithModel({
    kind: "x",
    beats: [{ caption: "Cut the bar into 12 equal parts, then shade 3 of them.", state: { parts: 12, shaded: [0, 1, 2], scale: 0.75, cell: "A7" } }],
    guided: { prompt: "Which fraction is shaded?", right: "Three twelfths is 3/12." },
  });

  it("a text answer matches anywhere, whatever its case and spacing", () => {
    expect(teachingShowsAnswer(lesson, ["three twelfths"])).toBe(true);
    expect(teachingShowsAnswer(lesson, ["EQUAL   parts"])).toBe(true);
    expect(teachingShowsAnswer(lesson, ["five sixths"])).toBe(false);
  });

  it("a number answer matches only a number that stands on its own", () => {
    expect(teachingShowsAnswer(lesson, [12])).toBe(true); // a state value and in the caption
    expect(teachingShowsAnswer(lesson, ["3"])).toBe(true); // "shade 3 of them"
    expect(teachingShowsAnswer(lesson, ["3/12"])).toBe(true);
    expect(teachingShowsAnswer(lesson, ["0.75"])).toBe(true);
    // Not the digit inside a longer number, a decimal, a fraction or an identifier.
    expect(teachingShowsAnswer(lesson, ["7"])).toBe(false); // only in "A7" and 0.75
    expect(teachingShowsAnswer(lesson, ["5"])).toBe(false); // only in 0.75
    expect(teachingShowsAnswer(lesson, ["75"])).toBe(false);
    expect(teachingShowsAnswer(lesson, ["1"])).toBe(true); // shaded index 1 is a standalone value
  });

  it("an expression matches where the model works the same expression", () => {
    const worked = lessonWithModel({ kind: "x", beats: [{ caption: "Two and three more: 2 + 3 = 5.", state: {} }] });
    expect(teachingShowsAnswer(worked, ["2 + 3"])).toBe(true);
    expect(teachingShowsAnswer(worked, ["2 + 3 = ?"])).toBe(false); // the unknown form is not printed
    expect(teachingShowsAnswer(worked, ["4 + 1"])).toBe(false);
    expect(teachingShowsAnswer(worked, ["+ ?"])).toBe(false);
  });

  it("ignores answers too short to be meaningful and empty lists", () => {
    expect(teachingShowsAnswer(lesson, ["of"])).toBe(false);
    expect(teachingShowsAnswer(lesson, ["", "  "])).toBe(false);
    expect(teachingShowsAnswer(lesson, [])).toBe(false);
  });

  it("a lesson with no teaching model shows nothing", () => {
    const bare: Lesson = { ...lesson, steps: lesson.steps.map(({ teaching: _t, ...rest }) => rest) };
    expect(teachingMaterialOf(bare)).toEqual([]);
    expect(teachingShowsAnswer(bare, ["three twelfths", 12])).toBe(false);
  });
});

describe("the registered authored model and lesson-level program", () => {
  it("an authored step model is covered, and can be left to the re-generation path when it is the auto studio", () => {
    const { lesson, teachingAttachment } = composed("nova.comparing-fractions.v1");
    expect(teachingAttachment).toMatchObject({ reason: "authored_step_model", path: "segment" });
    const step = lesson.steps.find((candidate) => candidate.teaching)!;
    const model = step.teaching!.model as unknown as { guided: { prompt: string } };
    const phrase = model.guided.prompt.split(/[.?!]/)[0]!.trim();
    expect(phrase.length).toBeGreaterThan(8);
    expect(teachingShowsAnswer(lesson, [phrase])).toBe(true);
    expect(teachingShowsAnswer(lesson, [phrase], { excludeSegmentStepId: step.id })).toBe(false);
  });

  it("a lesson-level program's worked models are covered", () => {
    const { lesson, teachingAttachment } = composed("nova.unit-fractions.v1");
    expect(teachingAttachment).toMatchObject({ reason: "lesson_level_program", path: "program" });
    const worked = lesson.steps.find((step) => step.teachingModel)!.teachingModel!;
    const caption = worked.beats.map((beat) => beat.caption).find((text) => text.length > 12)!;
    expect(teachingShowsAnswer(lesson, [caption])).toBe(true);
    expect(teachingShowsAnswer(lesson, ["a phrase the program never uses zz"])).toBe(false);
  });
});

/**
 * A bank item bound beside FIXED teaching on the same objective. Its bare
 * numeric answer is compared with the values the teaching treats as its own
 * answers, so the model that works out 5 gives away an item whose answer is
 * 5, and does not withhold one whose answer is 7.
 */
describe("a number answer against the fixed model's own answer values", () => {
  const makeFive = composed("nova.stage-handoff.v1").lesson;
  const fractions = composed("nova.comparing-fractions.v1").lesson;
  const program = composed("nova.unit-fractions.v1").lesson;
  const answerValues = { numbers: "answer_values" as const };

  it("the authored models' answer values are their task answers and final worked value", () => {
    expect(composed("nova.stage-handoff.v1").teachingAttachment.reason).toBe("authored_step_model");
    const tokens = teachingAnswerTokens(makeFive);
    expect(tokens.has("5")).toBe(true); // the total the model makes
    expect(tokens.has("2+3=5")).toBe(true);
    expect(tokens.has("7")).toBe(false);
    expect(teachingAnswerTokens(fractions).has("1/3")).toBe(true);
    expect(teachingAnswerTokens(program).size).toBeGreaterThan(0);
  });

  it("an item whose answer is the model's own result is given away; another number is not", () => {
    expect(teachingShowsAnswer(makeFive, ["5"], answerValues)).toBe(true);
    expect(teachingShowsAnswer(makeFive, ["7"], answerValues)).toBe(false);
    expect(teachingShowsAnswer(fractions, ["1/3"], answerValues)).toBe(true);
    expect(teachingShowsAnswer(fractions, ["12"], answerValues)).toBe(false);
  });

  it("is narrower than the default: a number the model merely shows is not one of its answer values", () => {
    // Numbers the model shows somewhere (positions, counts of earlier beats)
    // that are neither a task answer nor its final worked value.
    const shownOnly = Array.from({ length: 21 }, (_, n) => String(n)).filter(
      (n) => teachingShowsAnswer(fractions, [n]) && !teachingShowsAnswer(fractions, [n], answerValues),
    );
    expect(shownOnly.length).toBeGreaterThan(0);
    // And every answer value is, of course, also shown.
    for (const token of ["5"]) expect(teachingShowsAnswer(makeFive, [token])).toBe(true);
  });

  it("text answers and expressions still match anywhere in either mode", () => {
    const model = makeFive.steps.find((step) => step.teaching)!.teaching!.model as unknown as { beats: { caption: string }[] };
    const phrase = model.beats[0]!.caption.split(/[.?!]/)[0]!.trim();
    expect(teachingShowsAnswer(makeFive, [phrase], answerValues)).toBe(true);
    expect(teachingShowsAnswer(makeFive, ["a phrase the model never uses zz"], answerValues)).toBe(false);
  });

  it("the auto-attached studio can be left out, as for the default mode", () => {
    const stepId = makeFive.steps.find((step) => step.teaching)!.id;
    expect(teachingAnswerTokens(makeFive, { excludeSegmentStepId: stepId }).size).toBe(0);
    expect(teachingShowsAnswer(makeFive, ["5"], { ...answerValues, excludeSegmentStepId: stepId })).toBe(false);
  });
});

describe("scored content added after composition", () => {
  it("lateScoredAnswers returns the answers of added steps only", () => {
    const { lesson } = composed("nova.comparing-fractions.v1");
    const added: Step = { id: "xd-bridge-1", stage: "practice", kind: "mcq", prompt: "?", hints: [], choices: [{ t: "seven eighths", correct: true }, { t: "one half" }] };
    const final: Lesson = { ...lesson, steps: [...lesson.steps.slice(0, -1), added, lesson.steps[lesson.steps.length - 1]!] };
    expect(lateScoredAnswers(lesson, final)).toEqual(["seven eighths"]);
    expect(lateScoredAnswers(lesson, lesson)).toEqual([]);
    // An unscored addition contributes nothing.
    const card: Step = { id: "xd-card", stage: "learn", kind: "teach", prompt: "A reminder.", hints: [] };
    expect(lateScoredAnswers(lesson, { ...lesson, steps: [...lesson.steps, card] })).toEqual([]);
  });

  it("an added step whose answer the authored model shows is detected; an unrelated one is not", () => {
    const { lesson } = composed("nova.comparing-fractions.v1");
    const model = lesson.steps.find((step) => step.teaching)!.teaching!.model as unknown as { guided: { prompt: string } };
    const shown = model.guided.prompt.split(/[.?!]/)[0]!.trim();
    const withStep = (answer: string): Lesson => ({ ...lesson, steps: [...lesson.steps, { id: "late", stage: "practice", kind: "mcq", prompt: "?", hints: [], choices: [{ t: answer, correct: true }, { t: "no" }] }] });
    expect(teachingShowsAnswer(withStep(shown), lateScoredAnswers(lesson, withStep(shown)))).toBe(true);
    expect(teachingShowsAnswer(withStep("an unrelated answer zz"), lateScoredAnswers(lesson, withStep("an unrelated answer zz")))).toBe(false);
  });
});

describe("checks inserted mid-session", () => {
  const { lesson } = composed("nova.comparing-fractions.v1");
  const model = lesson.steps.find((step) => step.teaching)!.teaching!.model as unknown as { guided: { prompt: string } };
  const shown = model.guided.prompt.split(/[.?!]/)[0]!.trim();
  const index = lesson.steps.findIndex((step) => (step.choices ?? []).some((choice) => choice.correct));
  const state = { ...initShellState({ now: T0, mode: "lesson", masteryStart: 50 }), stepIndex: index };
  const step = lesson.steps[index]!;
  const ctx = (extra: Partial<AdaptiveContext>): AdaptiveContext => ({ lesson, state, step, canReadAloud: true, permittedResponseMethods: ["tap", "type", "voice"], ...extra });
  const check = (answer: string): Step => ({ id: `check-${answer.length}`, stage: "practice", kind: "mcq", prompt: "A new one.", hints: [], choices: [{ t: answer, correct: true }, { t: "neither" }], masteryDelta: 6 });
  const decision = (action: "independent_check" | "targeted_prerequisite") => ({ action, structural: true, reason: "test" }) as never;

  it("an independent check whose answer the teaching showed is not offered", () => {
    expect(scoredAnswersOfSteps(lesson, [check(shown)])).toEqual([shown]);
    expect(composeAdaptation(ctx({ freshCheck: check(shown) }), decision("independent_check"), { nextPlanVersion: 1 })).toBeNull();
    const ok = composeAdaptation(ctx({ freshCheck: check("an unrelated answer zz") }), decision("independent_check"), { nextPlanVersion: 1 });
    expect(ok?.insertedSteps.map((inserted) => inserted.purpose)).toEqual(["independent_check"]);
  });

  it("a prerequisite check whose answer the teaching showed is not inserted", () => {
    const prerequisite = (answer: string) => ({ skillId: "aivo.math.prereq", title: "One idea first", chunks: ["A building block."], check: check(answer) });
    expect(composeAdaptation(ctx({ prerequisite: prerequisite(shown) }), decision("targeted_prerequisite"), { nextPlanVersion: 1 })).toBeNull();
    const ok = composeAdaptation(ctx({ prerequisite: prerequisite("an unrelated answer zz") }), decision("targeted_prerequisite"), { nextPlanVersion: 1 });
    expect(ok?.insertedSteps).toHaveLength(2);
  });
});

describe("the scored values of a scene answer", () => {
  const coordinatePlane = getTemplateById("nova.coordinate-plane.v1")!.lesson;
  const scoredScene = (scene: SceneSpec): (string | number)[] =>
    scoredAnswerValues({ ...coordinatePlane, steps: [{ id: "scene-item", stage: "practice", kind: "manipulate", prompt: "Your turn.", hints: [], scene }] });
  const scored = (answer: unknown) => scoredScene({ ...ALL_TUTORS_SCENES[0]!, answer: sceneAnswerSchema.parse(answer) });
  const leaves = (value: unknown): unknown[] =>
    Array.isArray(value) ? value.flatMap(leaves) : value && typeof value === "object" ? Object.values(value).flatMap(leaves) : [value];

  it("the coordinate-plane lesson counts its scene's expected values, and not the word \"values\" that names the answer's kind", () => {
    const answer = coordinatePlane.steps.find((step) => step.id === "cp5")!.scene!.answer as SceneAnswer;
    expect(answer.kind).toBe("values");
    const expected = Object.values((answer as Extract<SceneAnswer, { kind: "values" }>).expected);
    expect(expected).toEqual([2, 4, 12]);
    const values = scoredAnswerValues(coordinatePlane);
    expect(values).not.toContain("values");
    expect(values).toEqual(expect.arrayContaining(expected));
  });

  // One row per answer kind: what it scores, and what it leaves out.
  const rows: readonly [string, Record<string, unknown> & { kind: SceneAnswer["kind"] }, (string | number)[]][] = [
    ["choice: the correct option, not the distractors, question or reduced indexes", { kind: "choice", options: [4, 5, 6], correct: 5, question: "How many altogether?", reduced: [1, 2] }, [5]],
    ["count: the target, not how typed numbers and units are read", { kind: "count", target: 300, numericGrammar: { version: "numeric/v1", decimal: ".", grouping: ",", canonicalUnit: "centimeters", units: [{ label: "meters", multiplier: 100 }] } }, [300]],
    ["range: the target and the tolerance around it", { kind: "range", target: 90, tolerance: 2, numericGrammar: { version: "numeric/v1", decimal: "." } }, [90, 2]],
    ["values: the expected values, proof steps and stored solution, not the comparison mode", { kind: "values", expected: { x: 2, y: 4, area: 12 }, equivalence: "fraction", proofGraph: { nodes: [{ id: "given", requires: [] }, { id: "conclusion", requires: ["given"] }], goals: ["conclusion"] }, solution: { parts: ["battery", "bulb"] } }, [2, 4, 12, "given", "conclusion", "given", "conclusion", "battery", "bulb"]],
    ["path: the endpoints, step limit and stops", { kind: "path", from: "0", to: "3", maxSteps: 3, mustVisit: ["1", "2"] }, ["0", "3", 3, "1", "2"]],
    ["program: the reference program, its statements' ops included, and the hidden tests, not test names", { kind: "program", solution: [{ op: "repeat", times: 4, body: [{ op: "move" }, { op: "turn", dir: "left" }] }, { op: "say", value: { var: "n" } }], hiddenTests: [{ id: "negative", inputs: { n: -2 }, expectSay: [-4] }] }, ["repeat", 4, "move", "turn", "left", "say", "n", -2, -4]],
    ["assign: every accepted value", { kind: "assign", accepted: { total: [80, 18], evidence: ["record"] } }, [80, 18, "record"]],
    ["sequence: every accepted order", { kind: "sequence", accept: [["birds", "can", "fly"]] }, ["birds", "can", "fly"]],
    ["assignments: every accepted value", { kind: "assignments", accept: { claim: ["claim-card"], evidence: ["evidence-card", "data"] }, allowExtra: true }, ["claim-card", "evidence-card", "data"]],
    ["echo: the pattern to play back", { kind: "echo", pattern: [0, 1, 0, 1] }, [0, 1, 0, 1]],
    ["placement: nothing, as it is judged against the scene's zones", { kind: "placement" }, []],
    ["goal: nothing, as it is judged by simulating the learner's plan", { kind: "goal" }, []],
    ["none: nothing, as it is unscored", { kind: "none" }, []],
  ];
  it.each(rows)("%s", (_, answer, expected) => {
    expect(scored(answer)).toEqual(expected);
  });

  it("counts every leaf but the top-level tag of an answer kind this build does not know, nested `kind` keys included", () => {
    const newer = { kind: "match", accept: [{ kind: "mammal", item: "whale" }] } as never;
    expect(scoredScene({ ...ALL_TUTORS_SCENES[0]!, answer: newer })).toEqual(["mammal", "whale"]);
  });

  it("covers every answer kind the scene schema has", () => {
    expect(new Set(rows.map(([, answer]) => answer.kind))).toEqual(new Set(Object.keys(SCENE_SERVER_HELD_ANSWER_FIELDS)));
  });

  it("keeps every value of the scoring key the server holds back, on every seed scene", () => {
    // The two answers whose scored target the client sees on purpose.
    const visibleTargets: Partial<Record<SceneAnswer["kind"], string[]>> = { echo: ["pattern"], range: ["target"] };
    // A program's hidden tests' names are structure (scored-answers.ts); its
    // statements, ops included, are the answer and are checked whole.
    const withoutStructure = (answer: SceneAnswer): Record<string, unknown> =>
      answer.kind === "program" ? { solution: answer.solution, hiddenTests: answer.hiddenTests?.map(({ id: _id, ...test }) => test) } : answer;
    let checked = 0;
    for (const scene of SEED_SCENES) {
      const answer = withoutStructure(scene.answer);
      const key = [...SCENE_SERVER_HELD_ANSWER_FIELDS[scene.answer.kind], ...(visibleTargets[scene.answer.kind] ?? [])].flatMap((field) => leaves(answer[field]));
      const values = new Set(scoredScene(scene));
      for (const value of key.filter((leaf) => typeof leaf === "string" || typeof leaf === "number")) {
        expect(values.has(value as string | number), `${scene.sceneId}: ${JSON.stringify(value)}`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});
