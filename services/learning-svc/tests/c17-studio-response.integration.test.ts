/**
 * C17, aivo.studio-response.v1: the studio response through the real draft
 * and answer routes, over migrated Postgres. DB-gated like every
 * learning-svc route suite (skips without DATABASE_URL, REQUIRED under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * What it shows:
 *   - each of the seven studio actions round-trips through draft
 *     (`PUT …/task-draft` with `studio`), resume (`GET …/:sessionId`,
 *     `taskSupport.studio`) and review (`POST …/answer` with `studio`), in
 *     the one work store, with the one receipt;
 *   - the four dispositions are read off that receipt;
 *   - the server owns correctness and eligibility: an unchanged seed, an
 *     observation and stroke counts never yield `independent`; a hint makes
 *     a correct mark supported; a declined observation is never a wrong
 *     answer; an observation from a learner token is refused
 *     (`adult_observer_required`);
 *   - a response for another task id or version is refused as stale;
 *   - a repeated request replays the one verdict;
 *   - a note, a description and composed fields reach no log line, no
 *     outbox row and no scoring response.
 *
 * Generated steps are STUB GENERATIONS (canned content, no model). The three
 * actions no template emits yet (`model`, `board`, `observe`) run on
 * hand-built studio steps. Synthetic identities and work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  STUDIO_RESPONSE_CONTRACT,
  correctAnswerFor,
  learnerWorkReceiptSchema,
  learnerWorkToStudioResponse,
  studioDispositionOf,
  workEvidenceSchema,
  type Step,
  type StudioResponse,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { call, outboxRows, seedFamily, shellEvents, type CallResult, type Family } from "./helpers/k12-7-harness.js";
import { answer, base, bootC17, draft, key, sample, sessionAt, settleSamples, stateOf, type C17Harness } from "./helpers/c17-harness.js";
import { boardStudioStep, drawLesson, evidenceLesson, modelStudioStep, observeStudioStep, orderLesson, stepOf } from "./helpers/c17-fixtures.js";

const SKIP = dbSuiteSkip();

let c: C17Harness;

/** Free text sent in this suite. None of it may reach a log line, the outbox or a scoring response. */
const SECRET = {
  compose: "I know it is alive because the axolotl breathes and grows.",
  description: "My drawing shows a pangolin plant reaching for the sun.",
  note: "Needed one okapi reminder to start.",
};

before(async () => {
  if (SKIP) return;
  c = await bootC17();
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

const family = () => seedFamily(c.h, { grade: "7", label: "c17s" });

const studio = (step: Step, response: StudioResponse, over: Record<string, unknown> = {}) => ({
  contract: STUDIO_RESPONSE_CONTRACT,
  taskId: step.studioTask!.taskId,
  version: step.studioTask!.version,
  response,
  ...over,
});

const saveDraft = (token: string, sessionId: string, step: Step, baseRevision: number, response: StudioResponse, over: Record<string, unknown> = {}) =>
  draft(c.h, token, sessionId, step, baseRevision, { studio: studio(step, response, over) });

const review = (token: string, sessionId: string, step: Step, response: StudioResponse, baseRevision = 0, over: Record<string, unknown> = {}) =>
  answer(c.h, token, sessionId, step, { studio: studio(step, response, { baseRevision }), ...over });

interface Expected {
  status: string;
  reasonCode: string | null;
  disposition: "practice" | "observed" | "pending_review" | "independent";
}

function assertReview(res: CallResult, step: Step, expected: Expected) {
  assert.equal(res.status, 200, res.raw.slice(0, 500));
  const receipt = learnerWorkReceiptSchema.parse(res.body.workReceipt);
  const evidence = workEvidenceSchema.parse(res.body.workEvidence);
  assert.deepEqual({ status: receipt.status, reasonCode: receipt.reasonCode, disposition: evidence.studio?.disposition }, expected, res.raw.slice(0, 700));
  // The disposition is a projection of the receipt, and the review names the durable verdict row.
  assert.equal(evidence.studio!.disposition, studioDispositionOf(receipt));
  assert.equal(evidence.studio!.contract, STUDIO_RESPONSE_CONTRACT);
  assert.equal(evidence.studio!.taskId, step.studioTask!.taskId);
  assert.equal(evidence.studio!.receiptId, res.body.receipt.receiptId);
  assert.equal(receipt.evidence!.content.kind, "studio_task");
  assert.equal(receipt.evidence!.content.id, step.studioTask!.taskId);
  if (expected.disposition !== "independent") assert.notEqual(receipt.status, "independent");
  return { receipt, evidence };
}

/** The response as `taskSupport.studio` returns it on a session read. */
async function resumed(fam: Family, sessionId: string, step: Step) {
  const read = await call(c.h, fam.parentToken, "GET", base(sessionId));
  assert.equal(read.status, 200, read.raw.slice(0, 300));
  return { studio: read.body.taskSupport.studio?.[step.id] ?? null, draft: read.body.taskSupport.drafts?.[step.id] ?? null, receipt: read.body.taskSupport.work?.[step.id] ?? null };
}

/* -------------------------- The seven round trips -------------------------- */

interface RoundTrip {
  name: string;
  step: () => Step;
  /** A partial response saved first, then the response that is reviewed. */
  partial: (step: Step) => StudioResponse;
  final: (step: Step) => StudioResponse;
  /** `adult`: only an adult may send it. */
  caller: "learner" | "adult";
  expected: Expected;
}

const keyedMark = (step: Step): StudioResponse => ({ action: "mark", selectedIds: [`option:${(correctAnswerFor(step) as { choiceIndex: number }).choiceIndex}`] });
const keyedOrder = (step: Step): StudioResponse => ({ action: "order", orderedIds: (correctAnswerFor(step) as { order: number[] }).order.map((index) => `item:${index}`) });

const ROUND_TRIPS: RoundTrip[] = [
  {
    name: "mark",
    step: () => stepOf(evidenceLesson(), "find-the-evidence", "independent_check", "c17-studio-mark"),
    partial: () => ({ action: "mark", selectedIds: [] }),
    final: keyedMark,
    caller: "learner",
    expected: { status: "independent", reasonCode: null, disposition: "independent" },
  },
  {
    name: "order",
    step: () => stepOf(orderLesson(), "put-in-order", "independent_check", "c17-studio-order"),
    partial: (step) => ({ action: "order", orderedIds: [step.studioTask!.options[1]!.id] }),
    final: keyedOrder,
    caller: "learner",
    expected: { status: "independent", reasonCode: null, disposition: "independent" },
  },
  {
    name: "compose",
    step: () => stepOf(evidenceLesson(), "explain-your-thinking", "practice", "c17-studio-compose"),
    partial: () => ({ action: "compose", fields: { "frame-1": "I know it is alive because" }, inputMode: "typed" }),
    final: () => ({ action: "compose", fields: { "frame-1": SECRET.compose }, inputMode: "aac" }),
    caller: "learner",
    expected: { status: "submitted", reasonCode: "rubric_review_pending", disposition: "pending_review" },
  },
  {
    name: "sketch",
    step: () => stepOf(drawLesson(), "draw-to-show", "practice", "c17-studio-sketch"),
    partial: () => ({ action: "sketch", strokeCount: 4, placements: [], description: "" }),
    final: () => ({ action: "sketch", strokeCount: 31, placements: [], description: SECRET.description }),
    caller: "learner",
    expected: { status: "submitted", reasonCode: "rubric_review_pending", disposition: "pending_review" },
  },
  {
    name: "model",
    step: () => modelStudioStep("c17-studio-model"),
    partial: () => ({ action: "model", values: { mass: 4, push: null } }),
    final: () => ({ action: "model", values: { mass: 4, push: 20 } }),
    caller: "learner",
    expected: { status: "unassessed", reasonCode: "studio_practice", disposition: "practice" },
  },
  {
    name: "board",
    step: () => boardStudioStep("c17-studio-board"),
    partial: () => ({ action: "board", placements: [{ pieceId: "red", col: 0, row: 0 }] }),
    final: () => ({ action: "board", placements: [{ pieceId: "red", col: 0, row: 0 }, { pieceId: "red", col: 1, row: 0 }, { pieceId: "blue", col: 0, row: 2 }, { pieceId: "blue", col: 1, row: 2 }] }),
    caller: "learner",
    expected: { status: "unassessed", reasonCode: "studio_practice", disposition: "practice" },
  },
  {
    name: "observe",
    step: () => observeStudioStep("c17-studio-observe"),
    partial: () => ({ action: "observe", observerRole: "adult", status: "not_observed" }),
    // The observer chose the top level. It is still an observation: supported at most.
    final: () => ({ action: "observe", observerRole: "adult", status: "independent", mode: "spoken", note: SECRET.note }),
    caller: "adult",
    expected: { status: "supported", reasonCode: "adult_observation", disposition: "observed" },
  },
];

for (const trip of ROUND_TRIPS) {
  test(`studio ${trip.name}: draft, a stale second writer, resume and review, in the one work store`, { skip: SKIP }, async () => {
    const fam = await family();
    const step = trip.step();
    const sessionId = await sessionAt(c.h, fam, step);
    const token = trip.caller === "adult" ? fam.parentToken : fam.learnerToken;
    const partial = trip.partial(step);
    const final = trip.final(step);

    // Draft: saved as the learner-work/v1 envelope, with the draft receipt. Nothing is scored.
    const saved = await saveDraft(token, sessionId, step, 0, partial, { inputMode: "switch" });
    assert.equal(saved.status, 200, saved.raw.slice(0, 400));
    assert.deepEqual([saved.body.saved, saved.body.replayed, saved.body.revision], [true, false, 1]);
    assert.deepEqual([saved.body.receipt.status, saved.body.receipt.countsTowardMastery, saved.body.receipt.contractVersion], ["draft", false, "learner-work/v1"]);
    assert.equal(typeof saved.body.savedAt, "string");
    const before = await stateOf(c.h, sessionId);
    assert.deepEqual([before.attempts, before.outcomes.filter((o: any) => o.stepId === step.id).length], [0, 0]);

    // Resume, on any device: the value the client sent, and the envelope it is stored as.
    const first = await resumed(fam, sessionId, step);
    assert.deepEqual(first.studio, { contract: STUDIO_RESPONSE_CONTRACT, taskId: step.studioTask!.taskId, version: step.studioTask!.version, revision: 1, savedAt: saved.body.savedAt, response: partial });
    assert.equal(first.draft.work.contractVersion, "learner-work/v1");
    assert.equal(first.receipt.status, "draft");

    // The same save again is a replay; the next revision is the final response.
    const retried = await saveDraft(token, sessionId, step, 0, partial, { inputMode: "switch" });
    assert.deepEqual([retried.status, retried.body.replayed, retried.body.revision], [200, true, 1]);
    const second = await saveDraft(token, sessionId, step, 1, final, { inputMode: "tap" });
    assert.deepEqual([second.status, second.body.revision], [200, 2]);

    // A second device still at revision 1: refused, with the newer draft as a studio response. Nothing is overwritten.
    const staleWriter = await saveDraft(token, sessionId, step, 1, partial);
    assert.equal(staleWriter.status, 409, staleWriter.raw.slice(0, 300));
    assert.equal(staleWriter.body.error, "draft_conflict");
    assert.equal(staleWriter.body.receipt.status, "conflict");
    assert.deepEqual([staleWriter.body.studio.revision, staleWriter.body.studio.response], [2, final]);
    assert.deepEqual((await resumed(fam, sessionId, step)).studio.response, final);

    // A review composed from the stale revision is refused the same way, with the newer draft.
    const staleReview = await review(token, sessionId, step, partial, 1);
    assert.deepEqual([staleReview.status, staleReview.body.error, staleReview.body.studio?.revision], [409, "draft_conflict", 2]);
    assert.deepEqual(staleReview.body.studio.response, final);

    // Review: the same transaction as every answer, the same receipt.
    const attemptKey = key(`studio-${trip.name}`);
    const res = await review(token, sessionId, step, final, 2, { clientEventId: attemptKey });
    const { receipt } = assertReview(res, step, trip.expected);
    assert.equal(receipt.revision, 2, "the reviewed work is the saved revision; submitting it mints no new one");
    // A composed response names its own input mode; every other action carries the request's.
    assert.equal(receipt.inputMode, trip.name === "compose" ? "aac" : "tap");
    assert.equal(receipt.attemptKey, attemptKey);
    sample(`studio.${trip.name}.review`, res);

    // The submitted work is kept on the attempt and maps back to the response.
    const history = await call(c.h, fam.parentToken, "GET", `${base(sessionId)}/task-work?stepId=${step.id}`);
    assert.equal(history.status, 200, history.raw.slice(0, 300));
    const submission = history.body.submissions.find((s: any) => s.attemptKey === attemptKey);
    assert.deepEqual(learnerWorkToStudioResponse(step.studioTask!, submission.work), final);
    assert.equal(submission.receipt.status, trip.expected.status);

    // A repeated request replays the one verdict.
    const again = await review(token, sessionId, step, final, 2, { clientEventId: attemptKey });
    assert.equal(again.status, 200, again.raw.slice(0, 300));
    assert.equal(again.body.replayed, true);
    assert.deepEqual(again.body.workReceipt, res.body.workReceipt);
    assert.deepEqual(again.body.workEvidence, res.body.workEvidence);
    const events = (await shellEvents(c.h, sessionId)).filter((e) => e.stepId === step.id);
    assert.equal(events.filter((e) => e.clientEventId === `${attemptKey}:verdict`).length, 1, "one durable verdict");
    // The same key with another response is refused.
    const reused = await review(token, sessionId, step, partial, 2, { clientEventId: attemptKey });
    assert.equal(reused.status, 409, reused.raw.slice(0, 300));
  });
}

/* ------------------------- Eligibility and refusals ------------------------ */

test("an unchanged seed never yields independent: the served order sent back as it was is a clarification request, not an answer and not a miss", { skip: SKIP }, async () => {
  const fam = await family();
  const step = stepOf(orderLesson(), "put-in-order", "independent_check", "c17-studio-seed");
  const sessionId = await sessionAt(c.h, fam, step);
  const seed: StudioResponse = { action: "order", orderedIds: step.studioTask!.options.map((option) => option.id) };
  const res = await review(fam.learnerToken, sessionId, step, seed);
  assertReview(res, step, { status: "unassessed", reasonCode: "unchanged_starter", disposition: "practice" });
  assert.deepEqual([res.body.result, res.body.advance, res.body.masteryDelta], ["recorded", false, 0]);
  assert.equal(res.body.workReceipt.evidence.outcome, "clarification_requested");
  const state = await stateOf(c.h, sessionId);
  assert.deepEqual([state.attempts, state.hintLevel], [0, 0], "not an attempt, no hint charged");
  sample("studio.order.unchanged-seed", res);

  // The composed frames sent back untouched are the seed too; only spaces is blank.
  const fam2 = await family();
  const compose = stepOf(evidenceLesson(), "explain-your-thinking", "practice", "c17-studio-compose-seed");
  const session2 = await sessionAt(c.h, fam2, compose);
  const frames = Object.fromEntries(compose.studioTask!.options.map((option) => [option.id, option.label]));
  const untouched = await review(fam2.learnerToken, session2, compose, { action: "compose", fields: frames, inputMode: "typed" });
  assertReview(untouched, compose, { status: "unassessed", reasonCode: "unchanged_starter", disposition: "practice" });
  assert.equal(untouched.body.advance, false);
  const blank = await review(fam2.learnerToken, session2, compose, { action: "compose", fields: { "frame-1": "  \n " }, inputMode: "typed" }, 1);
  assertReview(blank, compose, { status: "unassessed", reasonCode: "blank_response", disposition: "practice" });
  assert.notEqual(blank.body.result, "incorrect");
  sample("studio.compose.whitespace-only", blank);
});

test("equivalent explanations of a generated explanation are kept for review alike: no wording is marked wrong and none is scored by a model", { skip: SKIP }, async () => {
  const step = stepOf(evidenceLesson(), "explain-your-thinking", "practice", "c17-studio-compose-equivalent");
  const explanations = [
    "I know it is alive because it grows and needs water.",
    "Living things grow, so the plant must be alive.",
    "Porque crece y necesita agua.",
  ];
  const results: CallResult[] = [];
  for (const [index, explanation] of explanations.entries()) {
    const fam = await family();
    const sessionId = await sessionAt(c.h, fam, step);
    const res = await review(fam.learnerToken, sessionId, step, { action: "compose", fields: { "frame-1": explanation }, inputMode: index === 1 ? "dictated" : "typed" });
    const { receipt, evidence } = assertReview(res, step, { status: "submitted", reasonCode: "rubric_review_pending", disposition: "pending_review" });
    assert.deepEqual([res.body.result, res.body.advance, res.body.masteryDelta], ["recorded", true, 0]);
    // The rubric's criteria were read by no scorer, and the receipt names none.
    assert.ok(evidence.criteria.length > 0 && evidence.criteria.every((criterion) => criterion.outcome === "not_read"));
    assert.equal(receipt.evidence!.scorer, null);
    assert.equal(receipt.evidence!.rubricId, "explain-your-thinking@1/practice");
    results.push(res);
  }
  const verdict = (res: CallResult) => [res.body.result, res.body.masteryDelta, res.body.workReceipt.status, res.body.workReceipt.reasonCode, res.body.workEvidence.studio.disposition];
  assert.deepEqual(verdict(results[1]!), verdict(results[0]!));
  assert.deepEqual(verdict(results[2]!), verdict(results[0]!));
});

test("a keyed mark: blank, two marks and an unknown option ask for clarification; an irrelevant mark gets a cue tied to it; a hint makes the correct mark supported", { skip: SKIP }, async () => {
  const fam = await family();
  const step = stepOf(evidenceLesson(), "find-the-evidence", "practice", "c17-studio-mark-practice");
  const sessionId = await sessionAt(c.h, fam, step);
  const keyedIndex = (correctAnswerFor(step) as { choiceIndex: number }).choiceIndex;
  const irrelevant = step.choices!.findIndex((choice) => !choice.correct);

  // Nothing marked: not an answer, so not a wrong one.
  const famBlank = await family();
  const sessionBlank = await sessionAt(c.h, famBlank, step);
  const blank = await review(famBlank.learnerToken, sessionBlank, step, { action: "mark", selectedIds: [] });
  assertReview(blank, step, { status: "unassessed", reasonCode: "blank_response", disposition: "practice" });
  assert.deepEqual([blank.body.result, blank.body.advance, blank.body.masteryDelta], ["recorded", false, 0]);
  sample("studio.mark.blank", blank);

  const unknown = await review(fam.learnerToken, sessionId, step, { action: "mark", selectedIds: ["option:9"] });
  assertReview(unknown, step, { status: "unassessed", reasonCode: "response_not_on_served_task", disposition: "practice" });
  assert.equal(unknown.body.advance, false);
  const two = await review(fam.learnerToken, sessionId, step, { action: "mark", selectedIds: ["option:0", "option:1"] }, 1);
  assertReview(two, step, { status: "unassessed", reasonCode: "one_choice_needed", disposition: "practice" });
  assert.deepEqual([two.body.result, two.body.advance], ["recorded", false]);
  // Two holds taken. Neither was an attempt.
  assert.equal((await stateOf(c.h, sessionId)).attempts, 0);

  // An irrelevant mark: a miss the learner may revise, with a cue tied to that mark and no answer in it.
  const miss = await review(fam.learnerToken, sessionId, step, { action: "mark", selectedIds: [`option:${irrelevant}`] }, 2);
  const { evidence } = assertReview(miss, step, { status: "submitted", reasonCode: null, disposition: "practice" });
  assert.deepEqual([miss.body.result, miss.body.advance], ["incorrect", false]);
  assert.deepEqual(evidence.feedback?.target, { kind: "option", id: `option:${irrelevant}` });
  assert.equal(evidence.studio!.feedbackCue, evidence.feedback!.cue);
  const cue = evidence.studio!.feedbackCue!;
  assert.ok(!cue.includes(step.choices![keyedIndex]!.t), "the cue does not name the keyed sentence");
  assert.notEqual(cue, step.feedbackRight, "the cue is not the success feedback");
  sample("studio.mark.irrelevant-mark", miss);

  // The correct mark after that feedback, with a hint: supported, never independent.
  const hinted = await review(fam.learnerToken, sessionId, step, keyedMark(step), 3, { hintsUsed: 1 });
  const { receipt } = assertReview(hinted, step, { status: "supported", reasonCode: "hint_used", disposition: "practice" });
  assert.equal(receipt.assistance, "cue");
  assert.equal(hinted.body.result, "correct");
  sample("studio.mark.hint-assisted-correct", hinted);
});

test("strokeCount is never evidence: strokes alone are practice whatever the count, and never kept as work for review", { skip: SKIP }, async () => {
  const step = stepOf(drawLesson(), "draw-to-show", "practice", "c17-studio-strokes");
  const run = async (strokeCount: number) => {
    const fam = await family();
    const sessionId = await sessionAt(c.h, fam, step);
    return review(fam.learnerToken, sessionId, step, { action: "sketch", strokeCount, placements: [], description: "  " });
  };
  const none = await run(0);
  const many = await run(5000);
  for (const res of [none, many]) {
    assertReview(res, step, { status: "unassessed", reasonCode: "studio_practice", disposition: "practice" });
    assert.deepEqual([res.body.result, res.body.advance, res.body.masteryDelta], ["recorded", true, 0]);
  }
  sample("studio.sketch.strokes-only", many);
});

test("observe: a learner token is refused, a declined observation is never a wrong answer, and a partner's observation is supported at most", { skip: SKIP }, async () => {
  const fam = await family();
  const step = observeStudioStep("c17-studio-observe-rules");
  const sessionId = await sessionAt(c.h, fam, step);
  const observed: StudioResponse = { action: "observe", observerRole: "adult", status: "independent", mode: "spoken" };

  // A learner never records their own observation level: refused on the draft and on the review, nothing saved.
  const learnerDraft = await saveDraft(fam.learnerToken, sessionId, step, 0, observed);
  assert.deepEqual([learnerDraft.status, learnerDraft.body.error, learnerDraft.body.retryable], [403, "adult_observer_required", false]);
  const learnerReview = await review(fam.learnerToken, sessionId, step, observed);
  assert.deepEqual([learnerReview.status, learnerReview.body.error], [403, "adult_observer_required"]);
  const learnerPartner = await review(fam.learnerToken, sessionId, step, { ...observed, observerRole: "partner" } as StudioResponse);
  assert.equal(learnerPartner.status, 403);
  assert.equal((await stateOf(c.h, sessionId)).taskSupport?.drafts?.[step.id], undefined);
  assert.equal((await shellEvents(c.h, sessionId)).filter((e) => e.stepId === step.id).length, 0);

  // Declined: recorded, no verdict, never a miss.
  const declined = await review(fam.parentToken, sessionId, step, { action: "observe", observerRole: "adult", status: "declined" });
  assertReview(declined, step, { status: "unassessed", reasonCode: "observation_declined", disposition: "practice" });
  assert.deepEqual([declined.body.result, declined.body.masteryDelta, declined.body.advance], ["recorded", 0, true]);
  const state = await stateOf(c.h, sessionId);
  assert.ok(!state.outcomes.some((o: any) => o.result === "incorrect"));
  sample("studio.observe.declined", declined);

  // A partner's observation: supported, with the observation named as the help.
  const fam2 = await family();
  const session2 = await sessionAt(c.h, fam2, step);
  const partner = await review(fam2.parentToken, session2, step, { action: "observe", observerRole: "partner", status: "prompted", mode: "pointed" });
  const { receipt } = assertReview(partner, step, { status: "supported", reasonCode: "partner_observation", disposition: "observed" });
  assert.equal(receipt.assistance, "observation");
  assert.equal(receipt.countsTowardMastery, false);
  assert.equal(partner.body.masteryDelta, 0);
});

test("stale content version: a response for another task id, version or action is refused and saves nothing", { skip: SKIP }, async () => {
  const fam = await family();
  const step = stepOf(orderLesson(), "put-in-order", "practice", "c17-studio-stale");
  const sessionId = await sessionAt(c.h, fam, step);
  const response = keyedOrder(step);
  const current = { taskId: step.studioTask!.taskId, version: step.studioTask!.version };

  // The content hash at the end of the id names the task's content: a changed task is another id.
  const otherTask = { studio: studio(step, response, { taskId: "put-in-order.s5.deadbeef", baseRevision: 0 }) };
  const staleReview = await answer(c.h, fam.learnerToken, sessionId, step, otherTask);
  assert.deepEqual([staleReview.status, staleReview.body.error, staleReview.body.retryable], [409, "stale_studio_task", false]);
  assert.deepEqual(staleReview.body.current, current);
  const staleVersion = await answer(c.h, fam.learnerToken, sessionId, step, { studio: studio(step, response, { version: 2, baseRevision: 0 }) });
  assert.deepEqual([staleVersion.status, staleVersion.body.error], [409, "stale_studio_task"]);
  const staleDraft = await draft(c.h, fam.learnerToken, sessionId, step, 0, { studio: studio(step, response, { taskId: "put-in-order.s5.deadbeef" }) });
  assert.deepEqual([staleDraft.status, staleDraft.body.error, staleDraft.body.current], [409, "stale_studio_task", current]);

  const wrongAction = await review(fam.learnerToken, sessionId, step, { action: "mark", selectedIds: ["item:0"] });
  assert.deepEqual([wrongAction.status, wrongAction.body.error, wrongAction.body.expected], [409, "studio_action_mismatch", "order"]);

  // One or the other, never both.
  const both = await answer(c.h, fam.learnerToken, sessionId, step, { studio: studio(step, response, { baseRevision: 0 }), work: { binding: { planVersion: 0 }, baseRevision: 0, value: { contractVersion: "learner-work/v1", parts: [] } } });
  assert.deepEqual([both.status, both.body.error], [400, "invalid_answer"]);
  // A body the contract does not have (a client verdict, another contract version).
  const verdict = await answer(c.h, fam.learnerToken, sessionId, step, { studio: { ...studio(step, response, { baseRevision: 0 }), disposition: "independent" } });
  assert.equal(verdict.status, 400);
  const version = await answer(c.h, fam.learnerToken, sessionId, step, { studio: { ...studio(step, response, { baseRevision: 0 }), contract: "aivo.studio-response.v2" } });
  assert.equal(version.status, 400);

  assert.equal((await stateOf(c.h, sessionId)).taskSupport?.drafts?.[step.id], undefined, "nothing was saved");
  assert.equal((await shellEvents(c.h, sessionId)).filter((e) => e.stepId === step.id).length, 0, "no attempt was recorded");

  // A step with no studio task takes no studio response.
  const fam2 = await family();
  const plain = { id: "c17-not-studio", stage: "practice", kind: "mcq", prompt: "What is 12 - 5?", choices: [{ t: "7", correct: true }, { t: "17" }], hints: ["Count back."], masteryDelta: 8 } as unknown as Step;
  const session2 = await sessionAt(c.h, fam2, plain);
  const notStudio = await answer(c.h, fam2.learnerToken, session2, plain, { studio: { contract: STUDIO_RESPONSE_CONTRACT, taskId: "x.y.z", version: 1, baseRevision: 0, response: { action: "mark", selectedIds: ["option:0"] } } });
  assert.deepEqual([notStudio.status, notStudio.body.error], [409, "not_a_studio_step"]);
});

test("a note, a description and composed fields stay out of logs, the outbox and the scoring response", { skip: SKIP }, async () => {
  c.logLines.length = 0;
  const cases: Array<{ step: Step; response: StudioResponse; adult?: boolean }> = [
    { step: stepOf(evidenceLesson(), "explain-your-thinking", "practice", "c17-privacy-compose"), response: { action: "compose", fields: { "frame-1": SECRET.compose }, inputMode: "dictated" } },
    { step: stepOf(drawLesson(), "draw-to-show", "practice", "c17-privacy-sketch"), response: { action: "sketch", strokeCount: 12, placements: [], description: SECRET.description } },
    { step: observeStudioStep("c17-privacy-observe"), response: { action: "observe", observerRole: "adult", status: "prompted", note: SECRET.note }, adult: true },
  ];
  for (const { step, response, adult } of cases) {
    const fam = await family();
    const sessionId = await sessionAt(c.h, fam, step);
    const token = adult ? fam.parentToken : fam.learnerToken;
    assert.equal((await saveDraft(token, sessionId, step, 0, response)).status, 200);
    const res = await review(token, sessionId, step, response, 1);
    assert.equal(res.status, 200, res.raw.slice(0, 300));
    const state = await stateOf(c.h, sessionId);
    const scoring = JSON.stringify(state.outcomes.map((o: any) => o.response));
    const outbox = JSON.stringify(await outboxRows(c.h, sessionId));
    const response200 = JSON.stringify({ feedback: res.body.feedback, workEvidence: res.body.workEvidence, workReceipt: res.body.workReceipt });
    for (const word of ["axolotl", "pangolin", "okapi"]) {
      assert.ok(!scoring.includes(word), `${step.id}: the scoring response holds no free text`);
      assert.ok(!outbox.includes(word), `${step.id}: the outbox holds no free text`);
      assert.ok(!response200.includes(word), `${step.id}: the receipt and the evidence block hold no free text`);
    }
    // It is where work lives: the saved envelope, readable by an authorized reader.
    assert.ok(JSON.stringify(state.taskSupport.drafts[step.id].work).match(/axolotl|pangolin|okapi/));
  }
  const logs = c.logLines.join("\n");
  assert.ok(logs.includes("work_evidence.read") && logs.includes("learner_work.saved"), "the adapter and the draft save logged, so the scan is not vacuous");
  for (const word of ["axolotl", "pangolin", "okapi"]) assert.ok(!logs.includes(word), `log lines hold no free text (${word})`);
  // The log line says what it was in codes and counts.
  assert.ok(c.logLines.some((line) => line.includes('"action":"observe"') && line.includes('"textFields":1')));
});
