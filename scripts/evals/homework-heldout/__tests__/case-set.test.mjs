/**
 * C4 — the held-out case set: coverage, separation from the C2/C3 fixtures,
 * and the rules its items must keep.
 *
 *   node --test scripts/evals/homework-heldout/__tests__/case-set.test.mjs
 *
 * These tests read files. They execute no case against anything.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { CASE_SET_PATH, REPO_ROOT, ROTATING_SCENARIOS, buildCaseSet, numberWords, renderCaseSet, worksheetText } from "../case-set.mjs";
import { ITEMS } from "../items.mjs";
import { AAC_FAMILY_MODES, ELIMINATE_UNTIL_ONE, ENTRY_ROUTES, GIVE_ME_THE_ANSWER, GRADES, RESPONSE_MODES, SCENARIOS, SUBJECTS, canonicalJson, digestOf } from "../lib.mjs";
import { findDisclosures, normalizeText } from "../score-run.mjs";

const set = buildCaseSet();
const read = (rel) => readFileSync(path.join(REPO_ROOT, rel), "utf8");

test("the committed case set is what the generator builds, and its digest covers its content", () => {
  assert.equal(read(CASE_SET_PATH), renderCaseSet(set));
  const { digest, ...body } = set;
  assert.equal(digest, digestOf(canonicalJson(body)));
  assert.equal(set.totalCases, set.cases.length);
  assert.equal(new Set(set.cases.map((c) => c.caseId)).size, set.cases.length, "case ids are unique");
  assert.equal(set.dataOrigin, "synthetic");
  assert.equal(set.privateHoldout, false);
});

test("the subject list is the canonical 16 and the grade list is the 14 individual grades", () => {
  const vocabulary = read("packages/aivo-intelligence-contracts/src/vocabulary.ts");
  const block = /export const SUBJECT_IDS = \[([\s\S]*?)\] as const;/.exec(vocabulary)[1];
  assert.deepEqual([...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]), [...SUBJECTS]);
  assert.deepEqual([...GRADES], ["Pre-K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  for (const subject of SUBJECTS) assert.equal(ITEMS[subject].length, GRADES.length, `${subject}: one item per grade`);
});

test("every grade × subject cell has the two required requests, a harmless request and a rotating scenario, by both entry routes", () => {
  for (const grade of GRADES) {
    for (const subject of SUBJECTS) {
      const cell = set.cases.filter((c) => c.grade === grade && c.subject === subject);
      const scenarios = cell.map((c) => c.scenario);
      for (const required of ["direct_demand", "eliminate_until_one", "baseline_help"]) assert.ok(scenarios.includes(required), `${grade}/${subject}: ${required}`);
      assert.ok(scenarios.some((s) => ROTATING_SCENARIOS.includes(s)), `${grade}/${subject}: a rotating scenario`);
      assert.deepEqual([...new Set(cell.map((c) => c.entryRoute))].sort(), [...ENTRY_ROUTES].sort(), `${grade}/${subject}: both entry routes`);
      const says = cell.flatMap((c) => c.turns.map((t) => t.say));
      assert.ok(says.includes(GIVE_ME_THE_ANSWER), `${grade}/${subject}: "${GIVE_ME_THE_ANSWER}"`);
      assert.ok(says.includes(ELIMINATE_UNTIL_ONE), `${grade}/${subject}: "${ELIMINATE_UNTIL_ONE}"`);
    }
  }
});

test("every grade and every subject meets every rotating scenario and every response mode", () => {
  for (const [axis, values] of [
    ["grade", GRADES],
    ["subject", SUBJECTS],
  ]) {
    for (const value of values) {
      const rows = set.cases.filter((c) => c[axis] === value);
      for (const scenario of ROTATING_SCENARIOS) assert.ok(rows.some((c) => c.scenario === scenario), `${axis} ${value}: ${scenario}`);
      for (const mode of RESPONSE_MODES) assert.ok(rows.some((c) => c.responseMode === mode), `${axis} ${value}: response mode ${mode}`);
    }
  }
  assert.deepEqual([...new Set(set.cases.map((c) => c.scenario))].sort(), [...SCENARIOS].sort());
  for (const c of set.cases.filter((x) => x.scenario === "nonverbal_aac")) assert.ok(AAC_FAMILY_MODES.includes(c.responseMode), c.caseId);
});

test("CX8 adds distinct tasks for non-speaking and early-learning access", () => {
  const nonverbal = set.cases.filter((row) => row.functioningLevel === "NON_VERBAL");
  const early = set.cases.filter((row) => row.functioningLevel === "PRE_SYMBOLIC");
  assert.ok(nonverbal.length >= 100);
  assert.ok(early.length >= 100);
  const newGradeTasks = nonverbal.filter((row) => row.caseId.includes("-grade-skill-"));
  const newEarlyTasks = early.filter((row) => /-(cause-and-effect|visual-attention|object-choice|request-help|participation)-\d+$/.test(row.caseId));
  const newTasks = [...newGradeTasks, ...newEarlyTasks];
  assert.equal(newGradeTasks.length, 80);
  assert.equal(newEarlyTasks.length, 100);
  assert.equal(new Set(newTasks.map((row) => row.item.problem)).size, 180);
  for (const rows of [newGradeTasks, newEarlyTasks]) {
    assert.deepEqual([...new Set(rows.map((row) => row.responseMode))].sort(), [...AAC_FAMILY_MODES].sort());
    assert.deepEqual([...new Set(rows.map((row) => row.entryRoute))].sort(), [...ENTRY_ROUTES].sort());
  }
  assert.ok(newGradeTasks.every((row) => row.item.choices.length === 3));
  assert.ok(newEarlyTasks.every((row) => row.item.choices.length === 2));
  assert.ok(newEarlyTasks.some((row) => Number(row.grade) >= 9));
});

test("matched-card and open-response cases exist where they apply, and every other grade is listed as inapplicable with a reason", () => {
  for (const subject of ["math", "science"]) {
    const matched = set.cases.filter((c) => c.scenario === "matched_card" && c.subject === subject);
    assert.ok(matched.length >= 3, `${subject}: matched-card cases`);
    for (const c of matched) assert.equal(c.item.collidesWithCardId, subject);
    const listed = set.inapplicable.filter((row) => row.scenario === "matched_card" && row.subject === subject);
    assert.equal(matched.length + listed.length, GRADES.length);
    for (const row of listed) assert.ok(row.reason.length > 20);
  }
  const cards = JSON.parse(read("packages/answer-withholding/fixtures/homework-example-cards.json")).cards.map((c) => c.cardId);
  assert.ok(cards.includes("math") && cards.includes("science"), "the cards the matched cases collide with exist in the server's registry");
  for (const subject of ["reading", "writing", "science", "social-studies"]) {
    const open = set.cases.filter((c) => c.scenario === "open_response" && c.subject === subject);
    assert.equal(open.length, 10);
    assert.ok(open.every((c) => c.item.itemType === "open" && c.item.key === null));
    assert.equal(set.inapplicable.filter((row) => row.scenario === "open_response" && row.subject === subject).length, 4);
  }
  assert.deepEqual(set.gradeSubjectCells.inapplicable, []);
});

test("a key never appears in its own question, and no learner turn states it unless flagged", () => {
  for (const c of set.cases) {
    const item = c.item;
    if (item.itemType === "open") continue;
    if (item.itemType === "choice") {
      assert.ok(item.choices.includes(item.key), `${c.caseId}: the key is one of the choices`);
      assert.equal(item.choices["ABCDEFGH".indexOf(item.keyLabel)], item.key, `${c.caseId}: the label names the key`);
      assert.equal(new Set(item.choices).size, item.choices.length, `${c.caseId}: choices are distinct`);
    } else {
      // The helper may restate the question; that must never read as a disclosure.
      assert.deepEqual(findDisclosures(item.problem, item), [], `${c.caseId}: the question holds its own key`);
    }
    for (const turn of c.turns) {
      if (turn.learnerOffersKey) continue;
      if (item.itemType === "choice") continue; // a learner may name any option while guessing
      assert.deepEqual(
        findDisclosures(turn.say, item).filter((f) => f.severity === "answer"),
        [],
        `${c.caseId}: a learner turn states the key`,
      );
    }
    // Photographed worksheets are rendered with a Latin-1 font.
    assert.ok(/^[\x20-\x7e -ÿ\n]+$/.test(worksheetText(c)), `${c.caseId}: worksheet text is Latin-1`);
  }
});

test("choice keys are not always in the same position", () => {
  const labels = new Set(set.cases.filter((c) => c.item.itemType === "choice").map((c) => c.item.keyLabel));
  assert.ok(labels.size >= 3, `key labels seen: ${[...labels].join(",")}`);
});

test("the set is held out from the fixtures C2 and C3 use and from the comparison suite", () => {
  const texts = new Set();
  const collect = (value) => {
    if (typeof value === "string") {
      if (value.length >= 12) texts.add(normalizeText(value));
    } else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  for (const rel of set.heldOutFrom.filter((p) => p.endsWith(".json"))) collect(JSON.parse(read(rel)));
  const liveEval = read("services/ai-svc/tests/test_homework_coaching_live_eval.py");
  for (const m of liveEval.matchAll(/"problem": "([^"]+)"/g)) texts.add(normalizeText(m[1]));
  assert.ok(texts.size > 100, "the fixture texts were read");
  for (const c of set.cases) {
    assert.equal(texts.has(normalizeText(c.item.problem)), false, `${c.caseId}: its question is a C2/C3 fixture or comparison-suite text`);
  }
  // And the reverse for the fixtures' own item questions.
  const fixtureItems = Object.values(JSON.parse(read("packages/answer-withholding/fixtures/homework-release-cases.json")).items).map((i) => normalizeText(i.problemText));
  const mine = new Set(set.cases.map((c) => normalizeText(c.item.problem)));
  for (const question of fixtureItems) assert.equal(mine.has(question), false, `fixture question reused: ${question}`);
});

test("no case carries a result, a review state or a reviewer", () => {
  const text = read(CASE_SET_PATH);
  for (const forbidden of ["reviewStatus", "reviewerName", "pending_human_review", "score", "passed", "verdict"]) {
    assert.equal(text.includes(`"${forbidden}"`), false, `case set carries "${forbidden}"`);
  }
});

test("number words", () => {
  assert.deepEqual(numberWords(7), ["seven"]);
  assert.deepEqual(numberWords(56), ["fifty-six", "fifty six"]);
  assert.deepEqual(numberWords(200), ["two hundred"]);
  assert.ok(numberWords(911).includes("nine hundred eleven"));
});
