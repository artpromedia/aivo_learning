/**
 * SG13 — a lesson about the wrong concept is rejected even when it echoes
 * the requested ids.
 *
 * The audited defect: the canned generator returned the same fraction steps
 * ("Which part is bigger? one half / one third") for a whole-number
 * word-problem objective (ccss-math.4.OA.A.3) and for a fraction objective
 * (ccss-math.4.NF.B.3), echoing each request's own skill code. Every
 * id-based check passed both. This file pins the semantic negative:
 *   - whole-number word-problem request + fraction content + echoed ids →
 *     `grounding_gate_failed`, nothing cached, nothing served;
 *   - the same request with whole-number word-problem content → generated,
 *     receipt `semanticAlignment: "consistent"`;
 *   - a request the lexicon cannot judge → generated, receipt
 *     `semanticAlignment: "unverified"` — never reported as aligned.
 *
 * Evidence level: component. The generator here is the deterministic FAKE
 * (evals/fake-generator.ts). This proves the gate and the orchestration; it
 * is NOT evidence about what a real model writes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cannedLesson, makeFakeGenerator } from "../evals/fake-generator.js";
import {
  GROUNDING_GATES_VERSION,
  hasHardFailure,
  runGroundingGates,
} from "../src/services/grounding-gates.js";
import {
  OBJECTIVE_ALIGNMENT_GATE_KEY,
  conceptFamiliesIn,
  runObjectiveAlignmentGate,
  semanticAlignmentOf,
} from "../src/services/objective-alignment-gate.js";
import {
  resolveLeveledTemplate,
  validateGeneratedTemplate,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";

import { activityPlanForCell } from "../src/services/generated-activity.js";

process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";

const WORD_PROBLEMS = "Solve multistep word problems posed with whole numbers using the four operations";
const FRACTIONS = "Add and subtract fractions with like denominators";

function cellFor(skillCode: string, topic: string, locale = "en"): LeveledCell {
  return {
    tutorSlug: "nova", subject: "Mathematics", skillCode, topic,
    gradeTarget: "4", deliveryLevel: "3", functioningLevel: "STANDARD", difficultyBand: "below_grade", locale,
    accessPlanClass: "standard", readingDemand: null, brainContext: { learner_id: "l1" },
  };
}
const WORD_PROBLEM_CELL = cellFor("ccss-math.4.OA.A.3", WORD_PROBLEMS);
const FRACTION_CELL = cellFor("ccss-math.4.NF.B.3", FRACTIONS);

function generateParams(cell: LeveledCell) {
  return {
    subject: cell.subject, topic: `${cell.topic} (skill ${cell.skillCode})`, gradeTarget: cell.gradeTarget,
    deliveryLevel: cell.deliveryLevel, functioningLevel: cell.functioningLevel, brainContext: {},
  };
}

/** The request as resolveLeveledTemplate sends it: with the cell's own activity plan (C9). */
function plannedParams(cell: LeveledCell) {
  return { ...generateParams(cell), activityPlan: activityPlanForCell(cell) };
}

function storeSpy() {
  const saved: unknown[] = [];
  const store: ScriptStore = {
    loadActive: async () => null,
    save: async (_cell, row) => {
      saved.push(row);
      return { id: `row-${saved.length}` };
    },
  };
  return { store, saved };
}
const LOG = { warn: () => {}, info: () => {} };

function alignment(verdicts: ReadonlyArray<{ validatorKey: string; verdict: string; note: string }>) {
  return verdicts.find((v) => v.validatorKey === OBJECTIVE_ALIGNMENT_GATE_KEY)!;
}

/* ------------------------- the audited reproduction ------------------------- */

test("SG13 reproduction: the wrong-concept fake echoes each request's id over identical fraction steps", () => {
  const a = cannedLesson(generateParams(WORD_PROBLEM_CELL), { wrongConcept: true });
  const b = cannedLesson(generateParams(FRACTION_CELL), { wrongConcept: true });
  assert.equal(a.skillCode, "ccss-math.4.OA.A.3");
  assert.equal(b.skillCode, "ccss-math.4.NF.B.3");
  assert.deepEqual(a.steps, b.steps, "identical content under two different objectives");
  assert.match(JSON.stringify(a.steps), /one half/);
});

test("SG13: the fake is source-discriminating — a word-problem request gets whole-number word problems", () => {
  const wp = cannedLesson(generateParams(WORD_PROBLEM_CELL));
  const fr = cannedLesson(generateParams(FRACTION_CELL));
  assert.notDeepEqual(wp.steps, fr.steps);
  assert.match(JSON.stringify(wp.steps), /How many apples does Sam have in all/);
  assert.doesNotMatch(JSON.stringify(wp.steps), /one half|one third|bigger part/);
  assert.match(JSON.stringify(fr.steps), /one half/);
  // The discrimination reads the topic TEXT, never the echoed skill code.
  const fractionTopicUnderWordProblemId = cannedLesson({ ...generateParams(FRACTION_CELL), topic: `${FRACTIONS} (skill ccss-math.4.OA.A.3)` });
  assert.match(JSON.stringify(fractionTopicUnderWordProblemId.steps), /one half/);
});

/* ------------------------------ the hard negative ------------------------------ */

test("SG13: whole-number word-problem objective + fraction content + echoed ids is REJECTED, not cached, not served", async () => {
  const { store, saved } = storeSpy();
  const out = await resolveLeveledTemplate(store, WORD_PROBLEM_CELL, LOG, makeFakeGenerator({ wrongConcept: true }) as never);
  assert.equal(out.outcome, "failed");
  assert.equal((out as { reason: string }).reason, "grounding_gate_failed");
  assert.match(String((out as { detail?: string }).detail), /objective-alignment/);
  assert.equal(saved.length, 0, "a wrong-concept script is never cached");
});

test("SG13: the id checks alone pass the wrong-concept lesson — only the content gate catches it", () => {
  const raw = cannedLesson(plannedParams(WORD_PROBLEM_CELL), { wrongConcept: true });
  const template = validateGeneratedTemplate(raw, WORD_PROBLEM_CELL)!;
  assert.ok(template, "the wrong-concept lesson is schema-valid");
  const { verdicts, hardFailure } = runGroundingGates({
    lesson: template.lesson,
    target: { skillCode: WORD_PROBLEM_CELL.skillCode },
    servedSkillCode: template.skillCode,
    declaredByModel: { skillCode: raw.skillCode },
    pinnedSources: [],
    citedSourceChunkIds: [],
    objectiveReference: { texts: [WORD_PROBLEMS], locale: "en" },
  });
  const exact = verdicts.find((v) => v.validatorKey === "exact-target")!;
  assert.equal(exact.verdict, "pass", "the echoed id satisfies the id check");
  const gate = alignment(verdicts);
  assert.equal(gate.verdict, "fail");
  assert.match(gate.note, /wrong concept/);
  assert.match(gate.note, /fractions/);
  assert.match(gate.note, /matching ids do not make this the requested objective/);
  assert.equal(gate.version, GROUNDING_GATES_VERSION);
  assert.equal(hardFailure, true);
  assert.equal(semanticAlignmentOf(verdicts), "mismatch");
  // Every OTHER hard gate is green: the rejection is the content gate's alone.
  assert.equal(hasHardFailure(verdicts.filter((v) => v.validatorKey !== OBJECTIVE_ALIGNMENT_GATE_KEY)), false);
});

test("SG13: without objective words the same lesson is UNVERIFIED — an id match is never promoted to alignment", () => {
  const raw = cannedLesson(plannedParams(WORD_PROBLEM_CELL), { wrongConcept: true });
  const template = validateGeneratedTemplate(raw, WORD_PROBLEM_CELL)!;
  const { verdicts, hardFailure } = runGroundingGates({
    lesson: template.lesson,
    target: { skillCode: WORD_PROBLEM_CELL.skillCode },
    servedSkillCode: template.skillCode,
    declaredByModel: { skillCode: raw.skillCode },
    pinnedSources: [],
    citedSourceChunkIds: [],
  });
  assert.equal(alignment(verdicts).verdict, "not-run");
  assert.match(alignment(verdicts).note, /^unverified:/);
  assert.equal(semanticAlignmentOf(verdicts), "unverified");
  assert.equal(hardFailure, false);
});

/* ------------------------------- the positives ------------------------------- */

test("SG13: matching content is generated and the receipt says `consistent` (lexical, not a qualification)", async () => {
  for (const cell of [WORD_PROBLEM_CELL, FRACTION_CELL]) {
    const { store, saved } = storeSpy();
    const out = await resolveLeveledTemplate(store, cell, LOG, makeFakeGenerator() as never);
    assert.equal(out.outcome, "generated", cell.skillCode);
    const receipt = (out as { groundingReceipt: { semanticAlignment: string; hardFailure: boolean; validatorVerdicts: never[] } }).groundingReceipt;
    assert.equal(receipt.semanticAlignment, "consistent");
    assert.equal(receipt.hardFailure, false);
    assert.match(alignment(receipt.validatorVerdicts).note, /not proof the whole objective or the teacher's method is taught/);
    assert.equal(saved.length, 1);
  }
});

test("SG13: an objective the lexicon cannot judge is served as UNVERIFIED, never as aligned", async () => {
  const { store } = storeSpy();
  const cell = cellFor("EVAL.SAGE.4", "Finding the main idea");
  const out = await resolveLeveledTemplate(store, cell, LOG, makeFakeGenerator() as never);
  assert.equal(out.outcome, "generated");
  const receipt = (out as { groundingReceipt: { semanticAlignment: string; validatorVerdicts: never[] } }).groundingReceipt;
  assert.equal(receipt.semanticAlignment, "unverified");
  assert.equal(alignment(receipt.validatorVerdicts).verdict, "not-run");
});

test("SG13: a non-English lesson is unverified (the lexicon is English-only), never failed and never passed", () => {
  const raw = cannedLesson(plannedParams(WORD_PROBLEM_CELL), { wrongConcept: true });
  const template = validateGeneratedTemplate(raw, WORD_PROBLEM_CELL)!;
  const v = runObjectiveAlignmentGate({ lesson: template.lesson, referenceTexts: [WORD_PROBLEMS], locale: "es", version: "t" });
  assert.equal(v.verdict, "not-run");
  assert.match(v.note, /English-only/);
});

/* ------------------------------ gate boundaries ------------------------------ */

function lessonOf(steps: Array<Record<string, unknown>>) {
  return { steps } as never;
}
const mcq = (prompt: string, right: string, wrong: string) => ({
  id: "x", stage: "practice", kind: "mcq", prompt, choices: [{ t: right, correct: true }, { t: wrong }], hints: [],
});

test("SG13: a fraction lesson that uses whole-number sums is NOT a wrong-concept lesson", () => {
  const v = runObjectiveAlignmentGate({
    lesson: lessonOf([
      mcq("Add the fractions: 1/4 + 2/4", "3/4", "3/8"),
      mcq("What is 2 + 1 for the numerators?", "3", "4"),
    ]),
    referenceTexts: [FRACTIONS],
    version: "t",
  });
  assert.equal(v.verdict, "pass");
});

test("SG13: notation alone never convicts — a word-problem lesson with decimal money amounts is not `decimals`", () => {
  const v = runObjectiveAlignmentGate({
    lesson: lessonOf([
      mcq("A pen costs 2.50 dollars. How much for the pen?", "2.50", "3.50"),
      mcq("A book costs 4.25 dollars. How much for the book?", "4.25", "5.25"),
    ]),
    referenceTexts: [WORD_PROBLEMS],
    version: "t",
  });
  assert.equal(v.verdict, "not-run", "undecided is unverified, not a rejection");
});

test("SG13: a single stray foreign term does not fail a lesson; a dominant foreign concept does", () => {
  const stray = runObjectiveAlignmentGate({
    lesson: lessonOf([
      mcq("Pick the larger pile.", "the big pile", "the small pile"),
      mcq("Pick the smaller pile.", "the small pile", "the big pile"),
      mcq("Which pile has one half as many?", "the small pile", "the big pile"),
    ]),
    referenceTexts: [WORD_PROBLEMS],
    version: "t",
  });
  assert.equal(stray.verdict, "not-run");
  const dominant = runObjectiveAlignmentGate({
    lesson: lessonOf([
      mcq("Which fraction is bigger?", "one half", "one third"),
      mcq("Pick the larger pile.", "the big pile", "the small pile"),
    ]),
    referenceTexts: [WORD_PROBLEMS],
    version: "t",
  });
  assert.equal(dominant.verdict, "fail");
});

test("SG13: ids and standard codes are not concept words", () => {
  assert.deepEqual(conceptFamiliesIn("ccss-math.4.NF.B.3"), []);
  assert.deepEqual(conceptFamiliesIn("4.OA.A.3"), []);
  assert.deepEqual(conceptFamiliesIn(WORD_PROBLEMS), ["whole_number_operations"]);
  assert.deepEqual(conceptFamiliesIn(FRACTIONS), ["fractions"]);
  const idsOnly = runObjectiveAlignmentGate({
    lesson: lessonOf([mcq("Which fraction is bigger?", "one half", "one third")]),
    referenceTexts: ["ccss-math.4.OA.A.3", null, ""],
    version: "t",
  });
  assert.equal(idsOnly.verdict, "not-run");
});
