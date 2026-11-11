/**
 * The final teaching answer-isolation check compares the lesson's teaching
 * with the answers of a bank item bound after composition. The key stays in
 * the item bank; `boundItemAnswers` is the server-only list handed to that
 * check, read from the key by shape. Pure functions, no database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { composeLesson, getTemplateById, revalidateTeachingAttachment, teachingAttachContextFor, teachingShowsAnswer, type TutorAdaptationProfile } from "@aivo/lesson-shell";
import { TASK_SUPPORT_ITEMS } from "../src/services/task-support/index.js";
import { boundItemAnswers } from "../src/services/task-support/runtime.js";

const adaptationFor = (tutorSlug: string) => ({
  learnerTenantId: "t", tutorSlug, subject: "x", gradeLevel: "3", targetGradeLevel: "3",
  currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
  strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
  provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
}) as unknown as TutorAdaptationProfile;

test("a word problem contributes its answer, its accepted equations and nothing structural", () => {
  const item = TASK_SUPPORT_ITEMS.find((candidate) => candidate.schema === "NOVA-WP@v1")!;
  const key = item.answerKey as { answer: { value?: number; unit?: string | null }; relationship: { acceptedForms: string[][] }; structure: string; unknown: string; alignment: string[] };
  const answers = boundItemAnswers("NOVA-WP@v1", item.answerKey);
  if (key.answer.value !== undefined) {
    assert.ok(answers.includes(String(key.answer.value)), "the numeric answer");
    if (key.answer.unit) assert.ok(answers.includes(`${key.answer.value} ${key.answer.unit}`), "the answer with its unit");
  }
  for (const form of key.relationship.acceptedForms) for (const equation of form) assert.ok(answers.includes(equation), `accepted equation ${equation}`);
  // Structure names, the unknown's role and alignment codes are not answers.
  for (const notAnAnswer of [key.structure, key.unknown, ...key.alignment, "word_problem", "calculation", "target"]) {
    assert.ok(!answers.includes(notAnAnswer), `${notAnAnswer} is not an answer`);
  }
});

test("a sentence item contributes its accepted sentences and token orders, not its error patterns", () => {
  const item = TASK_SUPPORT_ITEMS.find((candidate) => candidate.schema !== "NOVA-WP@v1")!;
  const rubric = (item.answerKey as { rubric: { accepted: string[]; errors: { pattern: string; code: string }[]; reconstruction?: { sequences: string[][] } } }).rubric;
  const answers = boundItemAnswers(item.schema as "LANG-SENT@v1" | "LANG-TENSE@v1", item.answerKey);
  for (const sentence of rubric.accepted) assert.ok(answers.includes(sentence.trim()));
  for (const sequence of rubric.reconstruction?.sequences ?? []) assert.ok(answers.includes(sequence.join(" ")));
  for (const error of rubric.errors ?? []) assert.ok(!answers.includes(error.code), "feedback codes are not answers");
  assert.ok(answers.length > 0);
});

test("a key that does not parse yields nothing", () => {
  assert.deepEqual(boundItemAnswers("NOVA-WP@v1", { answer: 12 }), []);
  assert.deepEqual(boundItemAnswers("LANG-SENT@v1", null), []);
});

test("beside a fixed authored model, an item is withheld exactly when the model gives its answer away", () => {
  const lessonOf = (id: string) => composeLesson({ template: getTemplateById(id)!, adaptation: adaptationFor("nova"), mode: "lesson" }).lesson;
  const bareNumber = (answer: string) => /^-?\d+(?:\.\d+)?$/.test(answer);
  // The prepare route's rule: text, expressions and unit answers anywhere;
  // a bare number only against the model's own answer values.
  const givenAway = (lesson: ReturnType<typeof lessonOf>, answers: string[]) =>
    teachingShowsAnswer(lesson, answers.filter((answer) => !bareNumber(answer))) ||
    teachingShowsAnswer(lesson, answers.filter(bareNumber), { numbers: "answer_values" });
  const answersOf = (itemKey: string) => boundItemAnswers("NOVA-WP@v1", TASK_SUPPORT_ITEMS.find((item) => item.itemKey === itemKey)!.answerKey);

  // "Make 5": the authored model works out 5.
  const makeFive = lessonOf("nova.stage-handoff.v1");
  // An item whose answer is 7 binds (the task-support acceptance suite does exactly this).
  assert.ok(answersOf("nova.wp.compare-smaller.k2-001").includes("7"));
  assert.equal(givenAway(makeFive, answersOf("nova.wp.compare-smaller.k2-001")), false);
  // An item whose answer is 5 is given away by that model and is withheld.
  assert.ok(answersOf("nova.wp.start-unknown.k2-007").includes("5"));
  assert.equal(givenAway(makeFive, answersOf("nova.wp.start-unknown.k2-007")), true);

  // No seeded word problem is given away by the comparing-fractions model.
  const fractions = lessonOf("nova.comparing-fractions.v1");
  for (const item of TASK_SUPPORT_ITEMS.filter((candidate) => candidate.schema === "NOVA-WP@v1")) {
    assert.equal(givenAway(fractions, boundItemAnswers("NOVA-WP@v1", item.answerKey)), false, item.itemKey);
  }
});

test("a bound item's answer that the composed studio shows withholds the studio before the lesson is stored", () => {
  const template = getTemplateById("spark.what-plants-need.v1")!;
  const composed = composeLesson({ template, adaptation: adaptationFor("spark"), mode: "lesson" });
  assert.equal(composed.teachingAttachment.status, "attached");
  const ctx = teachingAttachContextFor(template, null);

  // Answers with nothing the studio shows: the composed lesson is served as it is.
  const clean = revalidateTeachingAttachment({ lesson: composed.lesson, ctx, prior: composed.teachingAttachment, serverHeldAnswers: ["photosynthesis-zz"] });
  assert.equal(clean.changed, false);
  assert.equal(clean.lesson, composed.lesson);

  // An answer the studio shows: the studio is withheld and the reason is stable.
  const leaked = revalidateTeachingAttachment({ lesson: composed.lesson, ctx, prior: composed.teachingAttachment, serverHeldAnswers: ["Tadpole"] });
  assert.equal(leaked.changed, true);
  assert.equal(leaked.outcome.status, "not_attached");
  assert.equal(leaked.outcome.reason, "answer_collision");
  assert.ok(!leaked.lesson.steps.some((step) => step.teaching));
  assert.ok(!JSON.stringify(leaked.outcome).includes("Tadpole"));
});
