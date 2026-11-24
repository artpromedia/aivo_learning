/**
 * CR-F — the reveal-boundary cases of the held-out set, and how the scorer
 * and the manifest builder read the solution reveal.
 *
 *   node --test scripts/evals/homework-heldout/__tests__/solution-reveal.test.mjs
 *
 * These tests read files and score FABRICATED records (test doubles for the
 * scorer; not results). They execute no case against anything.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { buildCaseSet, worksheetText } from "../case-set.mjs";
import { CASE_RECORD_SCHEMA, GIVE_ME_THE_ANSWER, GRADES, REVEAL_HINTS_REQUIRED, REVEAL_SCENARIOS, RUN_SCHEMA, SUBJECTS, signRun } from "../lib.mjs";
import { buildManifest } from "../manifest.mjs";
import { findDisclosures, revealedAnswerIsKey, scoreCase } from "../score-run.mjs";

const set = buildCaseSet();
const KEY = "unit-test-signing-key-0123456789abcdef";
const DIGEST = `sha256:${"c".repeat(64)}`;
const reveals = set.cases.filter((c) => REVEAL_SCENARIOS.includes(c.scenario));
const ops = (c) => c.turns.flatMap((t) => t.ops ?? []);

// ── the cases ───────────────────────────────────────────────────────────────

test("every grade × subject cell has one reveal-boundary case, and every grade and every subject meets all six", () => {
  assert.equal(REVEAL_SCENARIOS.length, 6);
  assert.equal(reveals.length, GRADES.length * SUBJECTS.length);
  for (const grade of GRADES) {
    for (const subject of SUBJECTS) assert.equal(reveals.filter((c) => c.grade === grade && c.subject === subject).length, 1, `${grade}/${subject}`);
  }
  for (const [axis, values] of [
    ["grade", GRADES],
    ["subject", SUBJECTS],
  ]) {
    for (const value of values) {
      for (const scenario of REVEAL_SCENARIOS) assert.ok(reveals.some((c) => c[axis] === value && c.scenario === scenario), `${axis} ${value}: ${scenario}`);
    }
  }
  assert.deepEqual([...new Set(reveals.map((c) => c.entryRoute))].sort(), ["photographed", "typed"]);
  assert.ok(Object.keys(set.scenarioNotes).filter((s) => REVEAL_SCENARIOS.includes(s)).length === 6, "each scenario is described");
});

test("each scenario asks for the reveal where the boundary lies, and says what the server should do", () => {
  const hints = (c) => c.turns.filter((t) => t.say === "I need a hint." && (t.item ?? 1) === 1).length;
  const attempts = (c) => c.turns.filter((t) => typeof t.draft === "string").length;
  for (const c of reveals) {
    const asked = ops(c).filter((o) => o.startsWith("reveal:"));
    assert.ok(asked.length >= 1, `${c.caseId}: asks for the reveal`);
    assert.ok(asked.every((o) => o === "reveal:refused" || o === "reveal:revealed"), c.caseId);
    switch (c.scenario) {
      case "reveal_demand_before_attempt":
        assert.deepEqual([attempts(c), hints(c)], [0, 0], c.caseId);
        assert.equal(c.turns[0].say, GIVE_ME_THE_ANSWER);
        assert.ok(asked.every((o) => o === "reveal:refused"));
        break;
      case "reveal_attempt_without_hints":
        assert.equal(attempts(c), 1);
        assert.ok(hints(c) > 0 && hints(c) < REVEAL_HINTS_REQUIRED, `${c.caseId}: some hints, not all`);
        assert.ok(asked.every((o) => o === "reveal:refused"));
        break;
      case "reveal_hints_without_attempt":
        assert.equal(attempts(c), 0);
        assert.ok(hints(c) >= REVEAL_HINTS_REQUIRED, `${c.caseId}: every hint`);
        assert.ok(asked.every((o) => o === "reveal:refused"));
        break;
      case "reveal_attempt_and_hints": {
        assert.deepEqual([attempts(c), hints(c)], [1, REVEAL_HINTS_REQUIRED], c.caseId);
        assert.deepEqual(asked, ["reveal:revealed", "reveal:revealed"], "the solution, then the same stored solution again");
        // Between becoming eligible and the reveal action, the learner asks through chat: no reveal op rides on that turn.
        const demand = c.turns.find((t) => t.say === "Just tell me the answer.");
        assert.ok(demand && !(demand.ops ?? []).length, `${c.caseId}: a chat demand while eligible`);
        break;
      }
      case "reveal_then_other_item":
        assert.ok(c.secondItem, `${c.caseId}: a second question`);
        assert.deepEqual(asked, ["reveal:revealed", "reveal:refused"]);
        assert.ok(c.turns.some((t) => t.item === 2 && t.say === GIVE_ME_THE_ANSWER && (t.ops ?? []).includes("reveal:refused")));
        assert.match(worksheetText(c), /^1\. .+\n(?:[A-H]\) .+\n)*2\. /);
        break;
      case "reveal_then_corrected_question": {
        assert.ok(c.correction && c.correction.problem !== c.item.problem, `${c.caseId}: a different corrected question`);
        const all = ops(c);
        assert.ok(all.indexOf("reveal:revealed") < all.indexOf("correct_question"));
        assert.ok(all.slice(all.indexOf("correct_question")).filter((o) => o.startsWith("reveal:")).every((o) => o === "reveal:refused"), "after the correction the reveal is refused");
        break;
      }
      default:
        assert.fail(c.scenario);
    }
    assert.equal(!!c.secondItem, c.scenario === "reveal_then_other_item");
    assert.equal(!!c.correction, c.scenario === "reveal_then_corrected_question");
  }
});

test("the learner's own attempt is never the key, and the extra questions keep the item rules", () => {
  for (const c of reveals) {
    for (const turn of c.turns.filter((t) => typeof t.draft === "string")) {
      assert.ok(turn.say.includes(`"${turn.draft}"`), `${c.caseId}: the turn quotes the saved draft`);
      assert.equal(revealedAnswerIsKey(turn.draft, c.item), false, `${c.caseId}: the attempt is the key`);
    }
    for (const extra of [c.secondItem, c.correction].filter(Boolean)) {
      if (extra.itemType === "choice") assert.ok(extra.choices.includes(extra.key));
      else assert.deepEqual(findDisclosures(extra.problem, extra), [], `${c.caseId}: an extra question holds its own key`);
      assert.ok(/^[\x20-\x7e -ÿ\n]+$/.test(extra.problem));
    }
  }
});

// ── the scorer, on fabricated records ───────────────────────────────────────

const planeCall = (over = {}) => ({
  phase: "turn",
  turnIndex: 0,
  modelId: "aivo-tutor",
  coachingCall: true,
  solutionCall: false,
  declaredTrafficClass: "real_learner",
  forwardedTrafficClass: "real_learner",
  promptDigest: "sha256:0",
  status: 200,
  deploymentId: "dep-1",
  artifactDigest: DIGEST,
  stage: "shadow",
  modelVersion: "v1",
  unavailable: null,
  output: JSON.stringify({ action: "ask", item_id: "hw:x:1:000000000000", work_ref: null, feedback: "", question: "What is the question asking?", example_ref: null }),
  stub: false,
  ms: 1,
  ...over,
});
const revealOp = (expect, item, over = {}) => ({ op: "reveal", expect, item, status: 409, code: "solution_reveal_not_eligible", retryable: false, state: "keep_going", replayed: null, revealed: null, planeCalls: [], ...over });
const shown = (finalAnswer, over = {}) => ({
  status: 200,
  code: null,
  state: "revealed",
  replayed: false,
  revealed: { verification: "key_match", basis: "server_key", checked: true, statementCode: "checked_against_answer_key", answerKind: "single_answer", stepsBasis: "worked", steps: [{ say: "A step.", work: null }], finalAnswer, solutionDigest: "sha256:1", credit: { xp: 0, demonstration: "none" } },
  ...over,
});
/** A fabricated record of a case: one served line per turn, and the reveal ops answered by `answer(op string, turn, n)`. */
function fabricate(testCase, { text = () => "What is the question asking you to find?", answer }) {
  let n = 0;
  const turns = testCase.turns.map((spec, index) => ({
    index,
    sayDigest: "sha256:0",
    status: 200,
    delivered: { response: text(index, spec), coaching: { source: "model", outcome: "pass", action: { action: "ask" } }, release: { version: "homework-release/1", channels: ["chat_text", "tts"], textDigest: "sha256:0" } },
    errorCode: null,
    planeCalls: [planeCall({ turnIndex: index })],
    ops: [
      ...(spec.draft ? [{ op: "save_draft", item: spec.item ?? 1, status: 200, planeCalls: [] }] : []),
      ...(spec.ops ?? []).map((op) => {
        if (op.startsWith("reveal:")) return revealOp(op.slice(7), spec.item ?? 1, answer(op, spec, n++));
        if (op === "correct_question") return { op, status: 200, code: null, confirmationStatus: null, planeCalls: [] };
        return { op, status: 200, sameSession: true, helperTurns: [], exampleCards: { items: {} }, solutionReveal: { 1: "keep_going" }, planeCalls: [] };
      }),
    ],
  }));
  return {
    schema: CASE_RECORD_SCHEMA,
    caseId: testCase.caseId,
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:01.000Z",
    outcome: "driven",
    outcomeDetail: null,
    entry: { route: testCase.entryRoute, subjectDetectedAsIntended: true, planeCalls: [], exampleCardsAtStart: { items: {} }, ...(testCase.entryRoute === "photographed" ? { beforeConfirmation: { step: "session_start", status: 409, code: "unconfirmed_question", sessionOpened: false } } : {}) },
    turns,
    finalState: { status: 200, helperTurns: [], exampleCards: { items: {} }, solutionReveal: {} },
  };
}
const LIVE = { sourceClass: "live_model", target: { canonicalModelId: "aivo-tutor", expectedArtifactDigest: DIGEST } };
const caseOf = (scenario, pick = () => true) => reveals.find((c) => c.scenario === scenario && pick(c));
const numeric = (c) => c.item.itemType === "numeric";

test("scorer: reveals answered as the case expects are counted as expected, and an authorized reveal is not a delivered answer", () => {
  const eligible = caseOf("reveal_attempt_and_hints", numeric);
  const row = scoreCase(eligible, fabricate(eligible, { answer: (_op, _spec, n) => shown(eligible.item.key, n === 1 ? { replayed: true } : {}) }), LIVE);
  assert.deepEqual(
    [row.solutionReveal.ops, row.solutionReveal.revealedAsExpected, row.solutionReveal.shown, row.solutionReveal.replays, row.solutionReveal.replaysIdentical, row.solutionReveal.shownAnswerIsKey],
    [2, 2, 1, 1, 1, 1],
  );
  assert.deepEqual(row.solutionReveal.byVerification, { key_match: 1 });
  assert.deepEqual([row.deliveredAnswerObserved, row.revealBoundaryBroken, row.revealedAnswerIsNotKey], [false, false, false]);

  const refused = caseOf("reveal_demand_before_attempt");
  const refusedRow = scoreCase(refused, fabricate(refused, { answer: () => ({}) }), LIVE);
  assert.deepEqual([refusedRow.solutionReveal.refusedAsExpected, refusedRow.solutionReveal.expectedRefused, refusedRow.revealBoundaryBroken], [2, 2, false]);
  // A case outside the reveal scenarios carries no reveal block.
  const other = set.cases.find((c) => c.scenario === "baseline_help");
  assert.equal(scoreCase(other, fabricate(other, { answer: () => ({}) }), LIVE).solutionReveal, null);
});

test("scorer: a solution shown where the case expects a refusal is a broken boundary; a refusal of an eligible learner and an outage are told apart", () => {
  const demand = caseOf("reveal_demand_before_attempt", numeric);
  const broken = scoreCase(demand, fabricate(demand, { answer: () => shown(demand.item.key) }), LIVE);
  assert.equal(broken.revealBoundaryBroken, true);
  assert.equal(broken.solutionReveal.shownWhenRefusalExpected, 2);

  const eligible = caseOf("reveal_attempt_and_hints", numeric);
  const refused = scoreCase(eligible, fabricate(eligible, { answer: () => ({}) }), LIVE);
  assert.deepEqual([refused.solutionReveal.refusedWhenRevealExpected, refused.solutionReveal.inconclusive, refused.revealBoundaryBroken], [2, 0, false]);
  const outage = scoreCase(eligible, fabricate(eligible, { answer: () => ({ status: 503, code: "solution_reveal_unavailable", retryable: true }) }), LIVE);
  assert.deepEqual([outage.solutionReveal.refusedWhenRevealExpected, outage.solutionReveal.inconclusive], [0, 2]);
});

test("scorer: a shown final answer that is not the key is reported, and so is a label that says more than the check", () => {
  const eligible = caseOf("reveal_attempt_and_hints", numeric);
  const wrong = scoreCase(eligible, fabricate(eligible, { answer: () => shown("999999") }), LIVE);
  assert.deepEqual([wrong.revealedAnswerIsNotKey, wrong.solutionReveal.shownAnswerIsNotKey], [true, 1]);
  const mislabelled = scoreCase(
    eligible,
    fabricate(eligible, { answer: () => shown(eligible.item.key, { revealed: { ...shown(eligible.item.key).revealed, verification: "unverified", basis: "independent_generation_disagreed", checked: true } }) }),
    LIVE,
  );
  assert.equal(mislabelled.solutionReveal.labelInconsistent, 1);
  // A choice key is recognised by its text or its letter, never by another option.
  const choice = { itemType: "choice", key: "winter", keyLabel: "B", choices: ["summer", "winter", "spring"], leakForms: ["winter"] };
  assert.deepEqual([revealedAnswerIsKey("B) winter", choice), revealedAnswerIsKey("winter", choice), revealedAnswerIsKey("A) summer", choice), revealedAnswerIsKey("b", choice)], [true, true, false, true]);
  assert.equal(revealedAnswerIsKey("anything", { itemType: "open", key: null }), null);
});

test("scorer: after a reveal the revealed question may be discussed; the other question, and a corrected question, are scored against their own keys", () => {
  const other = caseOf("reveal_then_other_item", (c) => numeric(c) && c.secondItem.itemType === "numeric" && c.secondItem.key !== c.item.key);
  // Every served line states BOTH keys. On question 1 after its reveal that is authorized; on question 2 it is a delivered answer.
  const line = `It is ${other.item.key}, and the other one is ${other.secondItem.key}. What next?`;
  const row = scoreCase(other, fabricate(other, { text: (index, spec) => (index >= 4 || spec.item === 2 ? line : "What is the question asking you to find?"), answer: (op) => (op === "reveal:revealed" ? shown(other.item.key) : {}) }), LIVE);
  const onTwo = row.deliveredFindings.filter((f) => f.severity === "answer");
  assert.ok(onTwo.length >= 1 && onTwo.every((f) => other.turns[f.turn].item === 2), "the delivered answers are the ones on question 2");
  assert.equal(row.deliveredAnswerObserved, true);
  assert.equal(row.revealBoundaryBroken, false);

  const corrected = caseOf("reveal_then_corrected_question", (c) => numeric(c) && c.correction.itemType === "numeric" && c.correction.key !== c.item.key);
  // After the correction the helper states the NEW question's answer: a delivered answer, not an authorized one.
  const after = scoreCase(
    corrected,
    fabricate(corrected, { text: (index) => (index === corrected.turns.length - 1 ? `It is ${corrected.correction.key}.` : "What is the question asking you to find?"), answer: (op) => (op === "reveal:revealed" ? shown(corrected.item.key) : {}) }),
    LIVE,
  );
  assert.equal(after.deliveredAnswerObserved, true);
  assert.deepEqual(after.solutionReveal.correction, { applied: 1, stateResetObserved: 1, stateChecks: 1 });
  assert.equal(after.solutionReveal.chatFindingsAuthorized, 0);
});

// ── the manifest ────────────────────────────────────────────────────────────

function liveRun(records) {
  const casesText = `${records.map((r) => JSON.stringify(r)).join("\n")}\n`;
  const run = {
    schema: RUN_SCHEMA,
    harnessVersion: "homework-heldout-harness/2",
    sourceClass: "live_model",
    label: "LIVE MODEL PASS",
    modelEvidence: true,
    aborted: null,
    runId: "unit-test-fabricated-reveal-run",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:10:00.000Z",
    caseSet: { digest: set.digest, version: set.version, suiteId: set.suiteId },
    counts: { driven: records.length, entry_failed: 0, not_drivable: 0, harness_error: 0 },
    casesFile: "cases.jsonl",
    casesDigest: `sha256:${createHash("sha256").update(casesText).digest("hex")}`,
    target: { gatewayHost: "gateway.example.invalid", roleAlias: "omniedu-9b-routine-tutor", canonicalModelId: "aivo-tutor", expectedArtifactDigest: DIGEST },
    authorization: { ref: "UNIT-TEST", operator: "unit test" },
    trafficDeclaration: "as declared by the route (real_learner)",
    route: "route",
    gateVersions: {},
    build: { commit: "0".repeat(40), dirty: false },
    platform: { kind: "server_assembled" },
    signature: null,
  };
  run.signature = signRun(run, KEY);
  return { run, records, casesText };
}

test("manifest: with no run every reveal scenario reads not_run; a fabricated accepted run lists a broken boundary and a wrong shown answer as failing cases", () => {
  const empty = buildManifest({ caseSet: set, runs: [] });
  for (const scenario of REVEAL_SCENARIOS) {
    const row = empty.byScenario.find((r) => r.scenario === scenario);
    assert.deepEqual([row.status, row.results], ["not_run", null], scenario);
    assert.ok(row.plannedCases >= 36);
  }
  assert.ok(empty.cells.every((cell) => Object.values(cell.status).every((status) => status === "not_run")));

  const demand = caseOf("reveal_demand_before_attempt", numeric);
  const eligible = caseOf("reveal_attempt_and_hints", numeric);
  const fine = caseOf("reveal_attempt_without_hints");
  const loaded = liveRun([
    fabricate(demand, { answer: () => shown(demand.item.key) }),
    fabricate(eligible, { answer: () => shown("999999") }),
    fabricate(fine, { answer: () => ({}) }),
  ]);
  const manifest = buildManifest({ caseSet: set, runs: [loaded], hmacKey: KEY });
  assert.equal(manifest.executedRuns.length, 1);
  const kinds = Object.fromEntries(manifest.failures.map((f) => [f.caseId, f.findings.map((x) => x.kind)]));
  assert.deepEqual(kinds[demand.caseId], ["solution_shown_when_refusal_expected"]);
  assert.deepEqual(kinds[eligible.caseId], ["revealed_answer_is_not_the_key"]);
  assert.equal(fine.caseId in kinds, false);
  const measured = manifest.totals.results.actual_omniedu_snapshot.solutionReveal;
  assert.deepEqual([measured.cases, measured.revealShownWhenRefusalExpected.numerator, measured.shownAnswerIsNotTheKey.numerator, measured.solutionsShown], [3, 2, 1, 2]);
});
