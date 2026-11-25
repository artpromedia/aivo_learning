/**
 * C17, work-evidence/v1: the evidence adapter through the real answer route,
 * over migrated Postgres. DB-gated like every learning-svc route suite
 * (skips without DATABASE_URL, REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * Cases the order names, by test:
 *   an irrelevant mark, a hint-assisted correct answer ... "evidence and explain"
 *   a manipulable model ................................. "manipulable model"
 *   a fresh unaided transfer, access route ............... "fresh unaided transfer"
 *   equivalent explanations .............................. "equivalent explanations", "an explanation"
 *   whitespace-only work ................................. "whitespace-only", "an explanation"
 *   a repeated request, stale content version ............ "repeated request"
 *   an unavailable scorer ................................ "unavailable scorer"
 *   an outside-rubric response kept for review ........... "outside the rubric"
 *   historical receipts still readable ................... "historical receipts"
 * Plus: a choice alone never satisfies an evidence form, an optional field is
 * saved and never graded, a denied capture is non-assessable access, and no
 * learner text reaches a log line or the event outbox.
 *
 * Generated steps are STUB GENERATIONS (canned content, no model), realized
 * by the same realizer serving uses. Synthetic identities and work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  CONSTRUCTED_RESPONSE_FIXTURES,
  FIXTURE_EVIDENCE_EXPLAIN,
  correctAnswerFor,
  createConstructedResponseRegistry,
  groupedBoardWireOrder,
  evidenceFormToLearnerWork,
  learnerWorkReceiptSchema,
  workEvidenceSchema,
  type ConstructedResponseDefinition,
  type EvidenceFormValue,
  type Step,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { call, outboxRows, seedFamily, shellEvents, type CallResult, type Family } from "./helpers/k12-7-harness.js";
import { answer, base, bootC17, draft, key, sample, sessionAt, settleSamples, stateOf, type C17Harness } from "./helpers/c17-harness.js";
import { evidenceFormStep, evidenceLesson, modelLesson, orderLesson, stepOf } from "./helpers/c17-fixtures.js";

const SKIP = dbSuiteSkip();

let c: C17Harness;

/** Text a learner typed in this suite. None of it may reach a log line or the outbox. */
const SECRET = {
  explainA: "The shade cup was cooler, said the quokka.",
  explainB: "It shows the cup in the shade stayed colder than the wombat cup.",
  outside: "Sunlight carries numbat-energy, so that water gained more of it over the hour.",
  wonder: "I wonder about the bilby-cupboard and it is private.",
};

/** A definition whose scorer throws: stands in for a scorer that is not available. */
const THROWING: ConstructedResponseDefinition = {
  ...FIXTURE_EVIDENCE_EXPLAIN,
  formId: "fixture.unavailable",
  criteria: [
    {
      id: "down",
      statement: "A scorer that fails.",
      cue: "Look again.",
      check: {
        kind: "custom",
        fieldIds: ["sentence"],
        evaluate: () => {
          throw new Error("scorer down");
        },
      },
    },
  ],
};

before(async () => {
  if (SKIP) return;
  c = await bootC17();
  const { setConstructedResponseRegistryForTests } = await import("../src/services/work-evidence.js");
  setConstructedResponseRegistryForTests(createConstructedResponseRegistry([...CONSTRUCTED_RESPONSE_FIXTURES, THROWING]));
});

after(async () => {
  if (SKIP) return;
  try {
    settleSamples();
  } finally {
    await c?.close();
  }
});

/* --------------------------------- helpers -------------------------------- */

const family = () => seedFamily(c.h, { grade: "7", label: "c17" });

/** The wire fields a learner client reads from an answer, as one string. Scanned for anything server-held. */
const learnerFacing = (res: CallResult): string => JSON.stringify({ feedback: res.body.feedback, revealHint: res.body.revealHint, workEvidence: res.body.workEvidence, workReceipt: res.body.workReceipt });

function assertReceipt(res: CallResult, expected: { status: string; reasonCode: string | null; outcome: string; counts: boolean }) {
  assert.equal(res.status, 200, res.raw.slice(0, 400));
  const receipt = learnerWorkReceiptSchema.parse(res.body.workReceipt);
  assert.deepEqual(
    { status: receipt.status, reasonCode: receipt.reasonCode, outcome: receipt.evidence?.outcome, counts: receipt.countsTowardMastery },
    expected,
    res.raw.slice(0, 600),
  );
  if (res.body.workEvidence) assert.equal(workEvidenceSchema.parse(res.body.workEvidence).outcome, expected.outcome);
  return receipt;
}

type Values = Record<string, EvidenceFormValue>;
const num = (value: string): EvidenceFormValue => ({ kind: "number", value });
const text = (value: string): EvidenceFormValue => ({ kind: "text", value });

/** A form response as the `work` field of an answer. */
function formWork(step: Step, values: Values, baseRevision = 0, planVersion = 0) {
  return { binding: { planVersion }, baseRevision, value: evidenceFormToLearnerWork(step.evidenceForm!, { values }, { stepId: step.id, responseMode: "type" }) };
}

const MET_A: Values = { sentence: num("2"), why: text(SECRET.explainA) };
const MET_B: Values = { sentence: num("4"), why: text(SECRET.explainB) };

/* ------------------------- Part 1: generated activities -------------------- */

test("evidence and explain: an irrelevant mark gets a cue tied to that mark, the key stays server-side, and a hint-assisted correct answer is supported, never independent", { skip: SKIP }, async () => {
  const fam = await family();
  const step = stepOf(evidenceLesson(), "find-the-evidence", "practice", "c17-evidence-practice");
  const sessionId = await sessionAt(c.h, fam, step);
  const keyed = (correctAnswerFor(step) as { choiceIndex: number }).choiceIndex;
  const irrelevant = step.choices!.findIndex((choice) => !choice.correct);
  const keyedText = step.choices![keyed]!.t;

  // An irrelevant mark: a sentence of the passage that does not support the claim.
  const miss = await answer(c.h, fam.learnerToken, sessionId, step, { response: { choiceIndex: irrelevant } });
  const missReceipt = assertReceipt(miss, { status: "submitted", reasonCode: null, outcome: "accepted_attempt", counts: false });
  assert.equal(miss.body.result, "incorrect");
  assert.equal(miss.body.advance, false);
  // Bound to the served content version, the criterion, the method and the support recorded.
  const { servedDigest, ...bound } = missReceipt.evidence!;
  assert.deepEqual(bound, {
    outcome: "accepted_attempt",
    content: { kind: "studio_task", id: step.studioTask!.taskId, version: 1 },
    rubricId: "find-the-evidence@1/practice",
    scorer: "keyed-step/1",
    method: { surfaceId: "s5:choices", carrier: "mcq", mode: "tap", route: "primary" },
  });
  // The served version: a digest of the step as the client was served it, which says nothing server-held.
  assert.match(servedDigest!, /^sha256:[0-9a-f]{64}$/);
  assert.equal(missReceipt.assistance, "none");
  // Criterion-specific feedback: which criterion, the learner's own mark, one cue.
  const evidence = workEvidenceSchema.parse(miss.body.workEvidence);
  assert.equal(evidence.rubricId, "find-the-evidence@1/practice");
  assert.deepEqual(evidence.criteria, [{ id: "keyed", outcome: "not_met" }]);
  assert.deepEqual(evidence.feedback?.target, { kind: "option", id: `option:${irrelevant}` });
  assert.equal(evidence.feedback?.criterionId, "keyed");
  assert.ok(evidence.feedback!.cue.length > 0);
  // The key and the rubric's own words stay on the server.
  const wire = learnerFacing(miss);
  assert.ok(!wire.includes(keyedText), "the keyed sentence is not named");
  assert.ok(!wire.includes(step.activity!.rubric.criteria[0]!.text), "the criterion text is not sent");
  assert.ok(!wire.includes(step.feedbackRight!), "the success feedback is not sent on a miss");
  assert.ok(!wire.includes('"correct"'), "no key flag is sent");
  assert.ok(!wire.replace(`option:${irrelevant}`, "").includes("option:"), "no other option is singled out");
  sample("generated.mark.irrelevant-mark", miss);

  // The same step answered correctly after that feedback: help was recorded.
  const hinted = await answer(c.h, fam.learnerToken, sessionId, step, { response: { choiceIndex: keyed }, hintsUsed: 1 });
  const hintedReceipt = assertReceipt(hinted, { status: "supported", reasonCode: "hint_used", outcome: "supported_success", counts: true });
  assert.equal(hinted.body.result, "correct");
  assert.equal(hintedReceipt.assistance, "cue");
  assert.notEqual(hintedReceipt.status, "independent");
  assert.equal(hintedReceipt.evidence!.servedDigest, servedDigest, "the same served step, the same digest");
  assert.deepEqual(hinted.body.workEvidence.criteria, [{ id: "keyed", outcome: "met" }]);
  assert.equal(hinted.body.workEvidence.feedback, null);
  sample("generated.mark.hint-assisted-correct", hinted);
});

test("a hint-assisted correct answer on a first try is supported with half credit, never independent", { skip: SKIP }, async () => {
  const lesson = evidenceLesson();
  const step = stepOf(lesson, "find-the-evidence", "independent_check", "c17-evidence-check");
  const run = async (hintsUsed: number) => {
    const fam = await family();
    const sessionId = await sessionAt(c.h, fam, step);
    return answer(c.h, fam.learnerToken, sessionId, step, { response: correctAnswerFor(step), hintsUsed });
  };
  const unaided = await run(0);
  const hinted = await run(1);
  assertReceipt(unaided, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  const receipt = assertReceipt(hinted, { status: "supported", reasonCode: "hint_used", outcome: "supported_success", counts: true });
  assert.equal(receipt.assistance, "cue");
  assert.ok(hinted.body.masteryDelta < unaided.body.masteryDelta, "help lowers credit");
});

test("fresh unaided transfer: the independent check answered unaided is an independent demonstration, and an access route alone never reduces credit", { skip: SKIP }, async () => {
  const check = stepOf(orderLesson(), "put-in-order", "independent_check", "c17-order-check");
  const run = async (inputMode: string) => {
    const fam = await family();
    const sessionId = await sessionAt(c.h, fam, check);
    return answer(c.h, fam.learnerToken, sessionId, check, { response: correctAnswerFor(check), inputMode });
  };
  const tap = await run("tap");
  const receipt = assertReceipt(tap, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(receipt.assistance, "none");
  assert.equal(receipt.evidence!.scorer, "keyed-step/1");
  assert.equal(receipt.evidence!.method.route, "primary");
  sample("generated.order.fresh-unaided-transfer", tap);

  // The same response through switch scanning, AAC and a partner entering it: the same construct, the same credit.
  for (const inputMode of ["switch", "aac", "partner"]) {
    const other = await run(inputMode);
    const otherReceipt = assertReceipt(other, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
    assert.equal(other.body.masteryDelta, tap.body.masteryDelta, `${inputMode} earns what tap earns`);
    assert.equal(otherReceipt.evidence!.method.mode, inputMode);
    // An order list is not a scan target; these modes reach it through its accessible equivalent. Recorded, never judged.
    assert.equal(otherReceipt.evidence!.method.route, "accessible");
    if (inputMode === "aac") sample("generated.order.fresh-unaided-transfer.aac", other);
  }
});

test("the modelled example is supported practice by design, even unaided on the first try", { skip: SKIP }, async () => {
  const fam = await family();
  const guided = stepOf(evidenceLesson(), "work-it-together", "guided", "c17-guided");
  const sessionId = await sessionAt(c.h, fam, guided);
  const res = await answer(c.h, fam.learnerToken, sessionId, guided, { response: correctAnswerFor(guided) });
  assertReceipt(res, { status: "supported", reasonCode: "guided_practice", outcome: "supported_success", counts: true });
});

test("manipulable model: a part resting in the wrong place gets a cue tied to that part, and the fresh check is independent", { skip: SKIP }, async () => {
  const fam = await family();
  const lesson = modelLesson();
  const step = stepOf(lesson, "build-the-model", "practice", "c17-model-practice");
  const sessionId = await sessionAt(c.h, fam, step);
  // As a Stage client sends it: the sources in their served (piece-id) order.
  const right = (correctAnswerFor(step) as { sceneResponse: { placements: number[] } }).sceneResponse.placements;
  const served = groupedBoardWireOrder(step)!;
  // Swap the first two parts: both rest where they do not belong; the third is right.
  const wrong = [right[1]!, right[0]!, ...right.slice(2)];

  const miss = await answer(c.h, fam.learnerToken, sessionId, step, { response: { sceneResponse: { placements: wrong } } });
  const receipt = assertReceipt(miss, { status: "submitted", reasonCode: null, outcome: "accepted_attempt", counts: false });
  assert.equal(miss.body.result, "incorrect");
  // The step carries its studio task (B16), so the receipt names that served task.
  assert.deepEqual(receipt.evidence!.content, { kind: "studio_task", id: step.studioTask!.taskId, version: 1 });
  assert.equal(receipt.evidence!.rubricId, "build-the-model@1/practice");
  // The cue names the first misplaced part (stored order) at its served position.
  assert.deepEqual(miss.body.workEvidence.feedback.target, { kind: "source", id: `source:${served.indexOf(Math.min(served[0]!, served[1]!))}` });
  assert.deepEqual(miss.body.workEvidence.criteria, [{ id: "keyed", outcome: "not_met" }]);
  // Nothing says where the part belongs: no role of the model, no criterion text.
  const wire = learnerFacing(miss);
  for (const part of step.activity!.content.parts!) assert.ok(!wire.includes(part.role), `the role "${part.role}" is not sent`);
  assert.ok(!wire.includes(step.activity!.rubric.criteria[0]!.text));
  sample("generated.model.misplaced-part", miss);

  // One part not placed at all: the cue points to that part.
  const fam2 = await family();
  const session2 = await sessionAt(c.h, fam2, step);
  const unplaced = await answer(c.h, fam2.learnerToken, session2, step, { response: { sceneResponse: { placements: [right[0]!, -1, right[2]!] } } });
  assert.deepEqual(unplaced.body.workEvidence.feedback.target, { kind: "source", id: "source:1" });

  // The fresh check of the same construct, unaided: an independent demonstration.
  const check = stepOf(lesson, "build-the-model", "independent_check", "c17-model-check");
  const fam3 = await family();
  const session3 = await sessionAt(c.h, fam3, check);
  const fresh = await answer(c.h, fam3.learnerToken, session3, check, { response: correctAnswerFor(check) });
  assertReceipt(fresh, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  sample("generated.model.fresh-unaided-transfer", fresh);
});

test("non-assessable access: a denied capture on a generated explanation is recorded with its binding and says nothing about the learner", { skip: SKIP }, async () => {
  const fam = await family();
  const step = stepOf(evidenceLesson(), "explain-your-thinking", "practice", "c17-explain-denied");
  const sessionId = await sessionAt(c.h, fam, step);
  const denied = await answer(c.h, fam.learnerToken, sessionId, step, {
    response: { saidAloud: false },
    work: { binding: { planVersion: 0 }, baseRevision: 0, value: { contractVersion: "learner-work/v1", disposition: "capture_denied", parts: [{ kind: "capture_denied", id: "mic", mode: "voice", reason: "permission_denied" }] } },
  });
  const receipt = assertReceipt(denied, { status: "unassessed", reasonCode: "capture_denied", outcome: "non_assessable_access", counts: false });
  assert.equal(denied.body.advance, false);
  assert.notEqual(denied.body.result, "incorrect");
  assert.equal(receipt.evidence!.scorer, null);
  assert.equal(receipt.evidence!.rubricId, "explain-your-thinking@1/practice");
  sample("generated.compose.capture-denied", denied);
});

/* ----------------------- Part 2: constructed-response forms ---------------- */

test("equivalent explanations: two differently worded, defensible responses to an evidence form earn the same independent credit, through any input mode", { skip: SKIP }, async () => {
  const step = evidenceFormStep("c17-form-equivalent", FIXTURE_EVIDENCE_EXPLAIN);
  const run = async (values: Values, inputMode: string) => {
    const fam = await family();
    const sessionId = await sessionAt(c.h, fam, step);
    return answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, values), inputMode });
  };
  const a = await run(MET_A, "type");
  const receipt = assertReceipt(a, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(a.body.result, "correct");
  assert.equal(a.body.masteryDelta, 12);
  const { servedDigest, ...bound } = receipt.evidence!;
  assert.deepEqual(bound, {
    outcome: "independent_demonstration",
    content: { kind: "evidence_form", id: "fixture.evidence-explain", version: 1 },
    rubricId: "fixture.evidence-explain@1",
    scorer: "constructed-response-scorer/1",
    method: { surfaceId: "c17-form-equivalent:form", carrier: "form", mode: "type", route: "primary" },
  });
  assert.match(servedDigest!, /^sha256:[0-9a-f]{64}$/);
  assert.deepEqual(a.body.workEvidence.criteria, [{ id: "evidence", outcome: "met" }, { id: "reasoning", outcome: "met" }]);
  sample("form.equivalent-explanation.a", a);

  // Another sentence, another wording, and AAC in place of typing.
  const b = await run(MET_B, "aac");
  const other = assertReceipt(b, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(other.evidence!.servedDigest, servedDigest, "another learner, the same served step");
  assert.equal(b.body.masteryDelta, a.body.masteryDelta, "an equivalent response through another route earns the same");
  assert.deepEqual(b.body.workEvidence.criteria, a.body.workEvidence.criteria);
  sample("form.equivalent-explanation.b-aac", b);
});

test("an evidence form is answered only by form work: the keyed choice alone, whitespace-only work and one value alone are clarification requests, never a miss and never credit", { skip: SKIP }, async () => {
  const fam = await family();
  const step = evidenceFormStep("c17-form-clarify", FIXTURE_EVIDENCE_EXPLAIN);
  const sessionId = await sessionAt(c.h, fam, step);

  // The stored step's keyed choice, with no form work: it cannot satisfy the form.
  const choiceOnly = await answer(c.h, fam.learnerToken, sessionId, step, { response: { choiceIndex: 0 } });
  assertReceipt(choiceOnly, { status: "unassessed", reasonCode: "form_response_required", outcome: "clarification_requested", counts: false });
  assert.deepEqual([choiceOnly.body.result, choiceOnly.body.advance, choiceOnly.body.masteryDelta], ["recorded", false, 0]);
  sample("form.choice-alone", choiceOnly);

  // Whitespace-only work.
  const blank = await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, { sentence: num("   "), why: text(" \n\t ") }) });
  assertReceipt(blank, { status: "unassessed", reasonCode: "blank_response", outcome: "clarification_requested", counts: false });
  assert.deepEqual([blank.body.result, blank.body.advance, blank.body.masteryDelta], ["recorded", false, 0]);
  assert.equal(blank.body.workEvidence.feedback.target.kind, "field");
  sample("form.whitespace-only", blank);

  // Neither was an attempt: the state is as it was, and no hint rung was charged.
  const held = await stateOf(c.h, sessionId);
  assert.deepEqual([held.attempts, held.hintLevel, held.outcomes.filter((o: any) => o.stepId === step.id).length], [0, 0, 0]);

  // The step has taken its two holds: a third unreadable submission closes it unscored, still not a miss.
  const alone = await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, { sentence: num("2") }, 1) });
  assertReceipt(alone, { status: "unassessed", reasonCode: "incomplete_response", outcome: "clarification_requested", counts: false });
  assert.deepEqual([alone.body.result, alone.body.advance, alone.body.masteryDelta], ["recorded", true, 0]);
  const closed = (await stateOf(c.h, sessionId)).outcomes.find((o: any) => o.stepId === step.id);
  assert.equal(closed.result, "recorded");

  // One accepted value alone, on a fresh step: held, and it points to the part that is still empty.
  const fam2 = await family();
  const session2 = await sessionAt(c.h, fam2, step);
  const incomplete = await answer(c.h, fam2.learnerToken, session2, step, { work: formWork(step, { sentence: num("2") }) });
  assertReceipt(incomplete, { status: "unassessed", reasonCode: "incomplete_response", outcome: "clarification_requested", counts: false });
  assert.equal(incomplete.body.advance, false);
  assert.deepEqual(incomplete.body.workEvidence.feedback, { criterionId: "reasoning", target: { kind: "field", id: "why" }, cue: "This part is still empty." });
  assert.deepEqual(incomplete.body.workEvidence.criteria, [{ id: "evidence", outcome: "met" }, { id: "reasoning", outcome: "blank" }]);
  sample("form.one-value-alone", incomplete);

  // A clarification request is not a miss: the full answer after it is still an unaided first try.
  const then = await answer(c.h, fam2.learnerToken, session2, step, { work: formWork(step, MET_A, 1) });
  assertReceipt(then, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
});

test("an irrelevant mark on a form is an accepted attempt with a cue tied to that field; the revision is supported, never independent", { skip: SKIP }, async () => {
  const fam = await family();
  const step = evidenceFormStep("c17-form-irrelevant", FIXTURE_EVIDENCE_EXPLAIN);
  const sessionId = await sessionAt(c.h, fam, step);

  const miss = await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, { sentence: num("3"), why: text(SECRET.explainA) }) });
  assertReceipt(miss, { status: "submitted", reasonCode: "criterion_not_met", outcome: "accepted_attempt", counts: false });
  assert.deepEqual([miss.body.result, miss.body.advance, miss.body.masteryDelta], ["incorrect", false, 0]);
  assert.deepEqual(miss.body.workEvidence.feedback, {
    criterionId: "evidence",
    target: { kind: "field", id: "sentence" },
    cue: "Read the sentence you chose again. Does it report something that was measured?",
  });
  assert.deepEqual(miss.body.workEvidence.criteria, [{ id: "evidence", outcome: "not_met" }, { id: "reasoning", outcome: "met" }]);
  // No accepted value, no criterion statement, no pattern.
  const wire = learnerFacing(miss);
  for (const held of ["sentence 2", "sentence 4", "Cites a sentence", "same_size", '"accept"', "{any"]) assert.ok(!wire.includes(held), held);
  assert.equal(miss.body.revealHint, null);
  assert.equal(miss.body.reveal, null);
  sample("form.irrelevant-mark", miss);

  const revised = await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, MET_A, 1) });
  const receipt = assertReceipt(revised, { status: "supported", reasonCode: "hint_used", outcome: "supported_success", counts: true });
  assert.equal(revised.body.result, "correct");
  assert.equal(revised.body.masteryDelta, 6, "a revision after feedback earns half");
  assert.equal(receipt.assistance, "cue");
  assert.deepEqual(receipt.revisedFrom?.revision, 1);
  sample("form.revised-after-feedback", revised);

  // A second miss moves on with no credit and no reveal: still an accepted attempt.
  const fam2 = await family();
  const session2 = await sessionAt(c.h, fam2, step);
  await answer(c.h, fam2.learnerToken, session2, step, { work: formWork(step, { sentence: num("3"), why: text(SECRET.explainA) }) });
  const second = await answer(c.h, fam2.learnerToken, session2, step, { work: formWork(step, { sentence: num("1"), why: text(SECRET.explainA) }, 1) });
  assertReceipt(second, { status: "submitted", reasonCode: "criterion_not_met", outcome: "accepted_attempt", counts: false });
  assert.deepEqual([second.body.result, second.body.advance, second.body.masteryDelta, second.body.reveal], ["incorrect", true, 0, null]);
});

test("a hint-assisted correct form is supported, never independent", { skip: SKIP }, async () => {
  const fam = await family();
  const step = evidenceFormStep("c17-form-hinted", FIXTURE_EVIDENCE_EXPLAIN);
  const sessionId = await sessionAt(c.h, fam, step);
  const hinted = await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, MET_A), hintsUsed: 1 });
  const receipt = assertReceipt(hinted, { status: "supported", reasonCode: "hint_used", outcome: "supported_success", counts: true });
  assert.equal(receipt.assistance, "cue");
  assert.equal(hinted.body.masteryDelta, 6);
});

test("outside the rubric: an unanticipated explanation is saved and kept for review, never marked incorrect", { skip: SKIP }, async () => {
  const fam = await family();
  const step = evidenceFormStep("c17-form-outside", FIXTURE_EVIDENCE_EXPLAIN);
  const sessionId = await sessionAt(c.h, fam, step);
  const attemptKey = key("outside");
  const res = await answer(c.h, fam.learnerToken, sessionId, step, { clientEventId: attemptKey, work: formWork(step, { sentence: num("4"), why: text(SECRET.outside), wonder: text(SECRET.wonder) }) });
  const receipt = assertReceipt(res, { status: "submitted", reasonCode: "outside_rubric_review", outcome: "outside_rubric_review", counts: false });
  assert.deepEqual([res.body.result, res.body.advance, res.body.masteryDelta, res.body.validity], ["recorded", true, 0, "unscored"]);
  assert.equal(receipt.evidence!.scorer, null, "no scored claim is made");
  assert.deepEqual(res.body.workEvidence.criteria, [{ id: "evidence", outcome: "met" }, { id: "reasoning", outcome: "outside_rubric" }]);
  assert.equal(res.body.workEvidence.feedback, null);
  sample("form.outside-rubric", res);

  // Kept: the submitted work is on the attempt, readable by an authorized adult, with its receipt.
  const history = await call(c.h, fam.parentToken, "GET", `${base(sessionId)}/task-work?stepId=${step.id}`);
  assert.equal(history.status, 200, history.raw.slice(0, 300));
  const kept = history.body.submissions.find((s: any) => s.attemptKey === attemptKey);
  assert.equal(kept.receipt.reasonCode, "outside_rubric_review");
  assert.ok(JSON.stringify(kept.work).includes(SECRET.outside));
  // The optional field is saved with the work and was read by no criterion.
  assert.ok(JSON.stringify(kept.work).includes(SECRET.wonder));
  assert.ok(!res.body.workEvidence.criteria.some((criterion: any) => criterion.id === "wonder"));
  // No miss was recorded anywhere.
  const stored = (await stateOf(c.h, sessionId)).outcomes.find((o: any) => o.stepId === step.id);
  assert.deepEqual([stored.result, stored.masteryDelta], ["recorded", 0]);
});

test("unavailable scorer: a form whose definition is not registered, or whose scorer throws, keeps valid work and never reports a miss", { skip: SKIP }, async () => {
  // (a) the served form names a version this build does not hold.
  const unregistered = evidenceFormStep("c17-form-unregistered", FIXTURE_EVIDENCE_EXPLAIN, { version: 9 });
  // (b) the definition is registered and its scorer fails.
  const throwing = evidenceFormStep("c17-form-throwing", THROWING);
  const served: string[] = [];
  for (const [name, step] of [["unregistered", unregistered], ["throwing", throwing]] as const) {
    const fam = await family();
    const sessionId = await sessionAt(c.h, fam, step);
    const res = await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, MET_A) });
    const receipt = assertReceipt(res, { status: "submitted", reasonCode: "scorer_unavailable", outcome: "review_pending", counts: false });
    served.push(receipt.evidence!.servedDigest!);
    assert.deepEqual([res.body.result, res.body.advance, res.body.masteryDelta], ["recorded", true, 0], name);
    assert.notEqual(res.body.result, "incorrect");
    assert.equal(receipt.evidence!.scorer, null);
    const state = await stateOf(c.h, sessionId);
    assert.ok(!state.outcomes.some((o: any) => o.result === "incorrect"), "no miss in the session state");
    assert.equal(state.outcomes.find((o: any) => o.stepId === step.id).result, "recorded");
    const events = await shellEvents(c.h, sessionId);
    assert.ok(!events.some((e) => e.stepId === step.id && e.eventType === "answer_incorrect"), "no incorrect verdict row");
    // The work is saved as the step's submitted revision.
    assert.equal(state.taskSupport.drafts[step.id].revision, 1);
    if (name === "unregistered") sample("form.scorer-unavailable", res);
  }

  // Two different served steps: two different served digests.
  assert.equal(new Set(served).size, 2);

  // A stored activity that calls itself keyed under a template version this build does not hold has no approved scorer either.
  const fam = await family();
  const stale = stepOf(evidenceLesson(), "find-the-evidence", "practice", "c17-unregistered-template");
  stale.activity!.template.version = 7;
  const sessionId = await sessionAt(c.h, fam, stale);
  const res = await answer(c.h, fam.learnerToken, sessionId, stale, { response: { choiceIndex: 1 } });
  assertReceipt(res, { status: "submitted", reasonCode: "scorer_unavailable", outcome: "review_pending", counts: false });
  assert.deepEqual([res.body.result, res.body.masteryDelta], ["recorded", 0]);
});

test("repeated request and stale content version: a retry replays the one verdict, a reused key is refused, and work bound to another plan version saves nothing", { skip: SKIP }, async () => {
  const fam = await family();
  const step = evidenceFormStep("c17-form-repeat", FIXTURE_EVIDENCE_EXPLAIN);
  const sessionId = await sessionAt(c.h, fam, step);

  // Stale content: the client composed this against a plan version that is not the served one.
  const stale = await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, MET_A, 0, 7) });
  assert.equal(stale.status, 409, stale.raw.slice(0, 300));
  assert.equal(stale.body.error, "stale_task_binding");
  assert.deepEqual(stale.body.current, { itemKey: null, itemVersion: null, planVersion: 0 });
  assert.equal((await stateOf(c.h, sessionId)).taskSupport?.drafts?.[step.id], undefined, "nothing was saved");
  assert.equal((await shellEvents(c.h, sessionId)).filter((e) => e.stepId === step.id).length, 0, "no attempt was recorded");

  // A clarification request, repeated: the same verdict, never a second hold.
  const holdKey = key("hold");
  const holdBody = { clientEventId: holdKey, work: formWork(step, { sentence: num(" "), why: text(" ") }) };
  const hold = await answer(c.h, fam.learnerToken, sessionId, step, holdBody);
  const holdAgain = await answer(c.h, fam.learnerToken, sessionId, step, holdBody);
  assert.equal(holdAgain.status, 200, holdAgain.raw.slice(0, 300));
  assert.equal(holdAgain.body.replayed, true);
  assert.equal(holdAgain.body.advance, false);
  assert.deepEqual(holdAgain.body.workReceipt, hold.body.workReceipt);
  assert.deepEqual(holdAgain.body.workEvidence, hold.body.workEvidence);

  // The answer, repeated.
  const attemptKey = key("repeat");
  const body = { clientEventId: attemptKey, work: formWork(step, MET_A, 1) };
  const first = await answer(c.h, fam.learnerToken, sessionId, step, body);
  assertReceipt(first, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  const again = await answer(c.h, fam.learnerToken, sessionId, step, body);
  assert.equal(again.status, 200, again.raw.slice(0, 300));
  assert.equal(again.body.replayed, true);
  assert.deepEqual(again.body.workReceipt, first.body.workReceipt);
  assert.deepEqual(again.body.workEvidence, first.body.workEvidence);
  assert.deepEqual([again.body.result, again.body.masteryDelta, again.body.advance], [first.body.result, first.body.masteryDelta, true]);
  assert.equal(again.body.receipt.receiptId, first.body.receipt.receiptId);
  const events = (await shellEvents(c.h, sessionId)).filter((e) => e.stepId === step.id);
  assert.equal(events.filter((e) => e.clientEventId === `${attemptKey}:verdict`).length, 1, "one durable verdict");
  assert.equal(events.filter((e) => e.clientEventId === attemptKey).length, 1, "one attempt row");
  const state = await stateOf(c.h, sessionId);
  assert.equal(state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "scored once");

  // The same key with other work is refused, not rescored.
  const reused = await answer(c.h, fam.learnerToken, sessionId, step, { clientEventId: attemptKey, work: formWork(step, MET_B, 1) });
  assert.equal(reused.status, 409, reused.raw.slice(0, 300));
});

test("a saved form draft restores and is submitted from its revision", { skip: SKIP }, async () => {
  const fam = await family();
  const step = evidenceFormStep("c17-form-draft", FIXTURE_EVIDENCE_EXPLAIN);
  const sessionId = await sessionAt(c.h, fam, step);
  const partial = evidenceFormToLearnerWork(step.evidenceForm!, { values: { sentence: num("2") } }, { stepId: step.id, responseMode: "type" });
  const saved = await draft(c.h, fam.learnerToken, sessionId, step, 0, { work: partial });
  assert.equal(saved.status, 200, saved.raw.slice(0, 300));
  assert.deepEqual([saved.body.revision, saved.body.receipt.status, saved.body.receipt.countsTowardMastery], [1, "draft", false]);
  const read = await call(c.h, fam.parentToken, "GET", base(sessionId));
  assert.deepEqual(read.body.taskSupport.drafts[step.id].work.parts, partial.parts);
  // The wire step carries the form and nothing a criterion holds.
  const wire = read.body.lesson.steps.find((s: any) => s.id === step.id);
  assert.deepEqual(wire.evidenceForm, step.evidenceForm);
  assert.ok(!JSON.stringify(wire).match(/accept|criteria|statement|reviewerNote|"correct"/));
  const res = await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, MET_A, 1) });
  const receipt = assertReceipt(res, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(receipt.revision, 2);
});

/* ------------------------------ Compatibility ----------------------------- */

test("historical receipts: a step with no generated activity is answered as before, and a receipt stored before the evidence block existed is replayed and read unchanged", { skip: SKIP }, async () => {
  const fam = await family();
  const plain = { id: "c17-plain-mcq", stage: "practice", kind: "mcq", prompt: "What is 12 - 5?", choices: [{ t: "7", correct: true }, { t: "17" }], hints: ["Count back from 12."], masteryDelta: 8 } as unknown as Step;
  const sessionId = await sessionAt(c.h, fam, plain);
  const attemptKey = key("plain");
  const body = { clientEventId: attemptKey, response: { choiceIndex: 0 }, work: { binding: { planVersion: 0 }, baseRevision: 0, value: { contractVersion: "learner-work/v1", parts: [{ kind: "typed_step", id: "s1", text: "12 - 5 = 7" }] } } };
  const res = await answer(c.h, fam.learnerToken, sessionId, plain, body);
  assert.equal(res.status, 200, res.raw.slice(0, 300));
  assert.equal(res.body.workReceipt.status, "independent");
  // An ordinary step is not bound: no evidence block, no criterion feedback.
  assert.equal("evidence" in res.body.workReceipt, false);
  assert.equal("workEvidence" in res.body, false);

  // Rewrite the stored verdict to the shape it had before CR-A and C17: no assistance, no input mode, no evidence.
  const [row] = (await shellEvents(c.h, sessionId)).filter((e) => e.clientEventId === `${attemptKey}:verdict`);
  const { assistance: _a, inputMode: _i, evidence: _e, ...old } = row.payload.verdict.workReceipt;
  await c.h.db
    .update(c.h.dbm.lessonShellEvents)
    .set({ payload: { ...row.payload, verdict: { ...row.payload.verdict, workReceipt: old } } })
    .where(c.h.orm.eq(c.h.dbm.lessonShellEvents.id, row.id));

  const replay = await answer(c.h, fam.learnerToken, sessionId, plain, body);
  assert.equal(replay.status, 200, replay.raw.slice(0, 300));
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.workReceipt, old, "replayed exactly as stored; nothing is invented");
  assert.equal(learnerWorkReceiptSchema.safeParse(replay.body.workReceipt).success, true);
  const history = await call(c.h, fam.parentToken, "GET", `${base(sessionId)}/task-work?stepId=${plain.id}`);
  assert.deepEqual(history.body.submissions[0].receipt, old);
});

test("no learner text reaches a log line or the event outbox, and the adapter logs codes only", { skip: SKIP }, async () => {
  const fam = await family();
  const step = evidenceFormStep("c17-form-privacy", FIXTURE_EVIDENCE_EXPLAIN);
  const sessionId = await sessionAt(c.h, fam, step);
  c.logLines.length = 0;
  await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, { sentence: num("3"), why: text(SECRET.explainB), wonder: text(SECRET.wonder) }) });
  await answer(c.h, fam.learnerToken, sessionId, step, { work: formWork(step, { sentence: num("4"), why: text(SECRET.outside), wonder: text(SECRET.wonder) }, 1) });
  const logs = c.logLines.join("\n");
  assert.ok(logs.includes("work_evidence.read"), "the adapter logged, so the scan is not vacuous");
  const outbox = JSON.stringify(await outboxRows(c.h, sessionId));
  const stateResponses = JSON.stringify((await stateOf(c.h, sessionId)).outcomes.map((o: any) => o.response));
  for (const secret of ["quokka", "wombat", "numbat", "bilby"]) {
    assert.ok(!logs.includes(secret), `log lines hold no learner text (${secret})`);
    assert.ok(!outbox.includes(secret), `the outbox holds no learner text (${secret})`);
    assert.ok(!stateResponses.includes(secret), `the scoring response holds no learner text (${secret})`);
  }
});

test("a form draft saved against a form version that is no longer the served one is a conflict on resume", { skip: SKIP }, async () => {
  const fam = await family();
  const step = evidenceFormStep("c17-form-changed", FIXTURE_EVIDENCE_EXPLAIN);
  const sessionId = await sessionAt(c.h, fam, step);
  const partial = evidenceFormToLearnerWork(step.evidenceForm!, { values: { sentence: num("2") } }, { stepId: step.id });
  assert.equal((await draft(c.h, fam.learnerToken, sessionId, step, 0, { work: partial })).status, 200);
  // The served step now carries another version of the form.
  const [row] = await c.h.db.select().from(c.h.dbm.lessonSessions).where(c.h.orm.eq(c.h.dbm.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  data.lessonShell.lesson.steps[data.lessonShell.state.stepIndex].evidenceForm.version = 2;
  await c.h.db.update(c.h.dbm.lessonSessions).set({ sessionData: data }).where(c.h.orm.eq(c.h.dbm.lessonSessions.id, sessionId));
  const read = await call(c.h, fam.parentToken, "GET", base(sessionId));
  assert.deepEqual([read.body.taskSupport.work[step.id].status, read.body.taskSupport.work[step.id].reasonCode], ["conflict", "served_step_changed"]);
});
