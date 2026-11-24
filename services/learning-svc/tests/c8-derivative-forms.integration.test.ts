/**
 * C8 through the REAL prepare and answer routes over migrated Postgres:
 * version 2 of Nova's Grade 11 derivative lesson (`nova.derivative-as-limit`),
 * whose independent check, transfer item and reserve forms are answered with
 * the learner's own work in an evidence form (constructed-response/v1, read
 * by the C17 adapter). DB-gated like every learning-svc route suite.
 *
 * Cases the order names, by test:
 *   correct; 6 + h with work; h + 6 ............... "correct work"
 *   a bare 6; 6 with work ......................... "a bare 6"
 *   wrong but plausible, its field cue; a hinted
 *     revision (supported) ........................ "wrong but plausible"
 *   outside the rubric, kept for review ........... "outside the rubric"
 *   a fresh unaided transfer (independent) ........ "fresh unaided transfer"
 *   replay of a session pinned to the old version . "replay of a version 1 session"
 *   a client without form capability (served v1) .. "a client that does not declare"
 *   a learner not enrolled in the course .......... "a learner not enrolled"
 *
 * Version 2's digest is approved here by SYNTHETIC reviewers in this
 * disposable database (through the review route), so the serve is graph
 * evidence and receipts can be independent. That is a test fixture, not a
 * review of the content. Without an approval the existing gate serves the
 * lesson as practice only, exactly as for version 1.
 *
 * Sample receipts go to `packages/lesson-shell/fixtures/work-evidence-samples.json`
 * (see `helpers/c17-harness.ts`).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { correctAnswerFor, getTemplateById, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { call, prepare, sessionRow, storedShell } from "./helpers/k12-7-harness.js";
import { base, key, sample, settleSamples, stateOf } from "./helpers/c17-harness.js";
import { CALC, assertReceipt, atCheck, bootSlice, c, criteria, current, learner, learnerFacing, num, start, submit, table, text, walkTo } from "./helpers/c8-c24-harness.js";

const SKIP = dbSuiteSkip();
let teardown: (() => Promise<void>) | undefined;

/** Text a learner typed in this suite. None of it may reach a log line. */
const SECRET = { meaning: "The slope of the graph at x = 3, said the numbat.", outside: "It is like the curve's mood at the quokka point." };

before(async () => {
  if (SKIP) return;
  teardown = await bootSlice(CALC);
});

after(async () => {
  if (SKIP) return;
  try {
    settleSamples();
  } finally {
    await teardown?.();
  }
});

const CALC_WORK = {
  steps: table(["0.1", "6.1"], ["0.01", "6.01"], ["0.001", "6.001"]),
  quotient: text("6 + h"),
  limit: num("6"),
  meaning: text(SECRET.meaning),
};
const CART_WORK = {
  steps: table(["-0.1", "6.9"], ["-0.01", "6.99"], ["", ""]),
  quotient: text("h + 7"),
  limit: num("7 m/s"),
  meaning: text("The cart is moving at 7 meters per second at t = 1 second."),
};
test("correct work on the independent check, unaided on the first try, is an independent demonstration; 6 + h and h + 6 earn the same", { skip: SKIP }, async () => {
  const a = await atCheck(CALC);
  const met = await submit(a.fam, a.sessionId, a.step, CALC_WORK);
  const receipt = assertReceipt(met, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.deepEqual([met.body.result, met.body.advance, met.body.masteryDelta], ["correct", true, 12]);
  const { servedDigest, ...bound } = receipt.evidence!;
  assert.deepEqual(bound, {
    outcome: "independent_demonstration",
    content: { kind: "evidence_form", id: "nova.derivative-limit.check", version: 1 },
    rubricId: "nova.derivative-limit.check@1",
    scorer: "constructed-response-scorer/1",
    method: { surfaceId: `${CALC.check}:form`, carrier: "form", mode: "type", route: "primary" },
  });
  assert.match(servedDigest!, /^sha256:[0-9a-f]{64}$/);
  assert.deepEqual(criteria(met), { "secant-slopes": "met", quotient: "met", limit: "met", meaning: "met" });
  sample("c8.check.correct-6-plus-h", met);

  // Another learner: h + 6, steps from the left, typed through AAC.
  const b = await atCheck(CALC);
  const other = await submit(b.fam, b.sessionId, b.step, { ...CALC_WORK, steps: table(["-0.1", "5.9"], ["-0.01", "5.99"], ["", ""]), quotient: text("h + 6") }, { inputMode: "aac" });
  const otherReceipt = assertReceipt(other, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(other.body.masteryDelta, met.body.masteryDelta, "an equivalent strategy through another route earns the same");
  assert.equal(otherReceipt.evidence!.method.mode, "aac");
  sample("c8.check.alternative-h-plus-6-aac", other);
});

test("a bare 6 cannot satisfy the rubric: it is held as unfinished, pointing at the empty work, and 6 with work after it is still an unaided first try", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(CALC);
  const bare = await submit(fam, sessionId, step, { limit: num("6") });
  assertReceipt(bare, { status: "unassessed", reasonCode: "incomplete_response", outcome: "clarification_requested", counts: false });
  assert.deepEqual([bare.body.result, bare.body.advance, bare.body.masteryDelta], ["recorded", false, 0]);
  assert.deepEqual(bare.body.workEvidence.feedback.target, { kind: "field", id: "steps" });
  assert.deepEqual(criteria(bare), { "secant-slopes": "blank", quotient: "blank", limit: "met", meaning: "blank" });
  const held = await stateOf(c.h, sessionId);
  assert.deepEqual([held.attempts, held.outcomes.filter((o: any) => o.stepId === step.id).length], [0, 0], "not an attempt");
  sample("c8.check.bare-6", bare);

  const withWork = await submit(fam, sessionId, step, CALC_WORK, { baseRevision: 1 });
  assertReceipt(withWork, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(withWork.body.masteryDelta, 12);
  sample("c8.check.6-with-work", withWork);

  // A tap on the form step, with no form work, never answers it.
  const fam2 = await learner(CALC);
  const s2 = await start(CALC, fam2);
  const check2 = await walkTo(fam2, s2.sessionId, CALC.check);
  const tap = await call(c.h, fam2.learnerToken, "POST", `${base(s2.sessionId)}/answer`, { stepId: check2.id, response: { choiceIndex: 0 }, hintsUsed: 0, inputMode: "tap", clientEventId: key("tap") });
  assertReceipt(tap, { status: "unassessed", reasonCode: "form_response_required", outcome: "clarification_requested", counts: false });
});

test("wrong but plausible work gets a cue tied to its field that states no answer; the hinted revision is supported, never independent", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(CALC);
  const miss = await submit(fam, sessionId, step, { ...CALC_WORK, limit: num("9") });
  assertReceipt(miss, { status: "submitted", reasonCode: "criterion_not_met", outcome: "accepted_attempt", counts: false });
  assert.deepEqual([miss.body.result, miss.body.advance, miss.body.masteryDelta], ["incorrect", false, 0]);
  assert.equal(miss.body.workEvidence.feedback.criterionId, "limit");
  assert.deepEqual(miss.body.workEvidence.feedback.target, { kind: "field", id: "limit" });
  assert.match(miss.body.workEvidence.feedback.cue, /slope column/);
  const wire = learnerFacing(miss);
  for (const held of ["6 + h", "h + 6", "\"6\"", "Simplifies", "statement", "reviewerNote", "height_not_slope"]) assert.ok(!wire.includes(held), held);
  assert.equal(miss.body.revealHint, null);
  sample("c8.check.wrong-but-plausible-height", miss);

  const revised = await submit(fam, sessionId, step, CALC_WORK, { baseRevision: 1 });
  const receipt = assertReceipt(revised, { status: "supported", reasonCode: "hint_used", outcome: "supported_success", counts: true });
  assert.equal(revised.body.masteryDelta, 6, "a revision after the cue earns half");
  assert.equal(receipt.assistance, "cue");
  assert.equal(receipt.revisedFrom?.revision, 1);
  sample("c8.check.hinted-revision", revised);
});

test("outside the rubric: a quotient in another letter is saved and kept for review, never marked incorrect", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(CALC);
  const attemptKey = key("outside");
  const res = await submit(fam, sessionId, step, { ...CALC_WORK, quotient: text("6 + Δx"), meaning: text(SECRET.outside) }, { clientEventId: attemptKey });
  const receipt = assertReceipt(res, { status: "submitted", reasonCode: "outside_rubric_review", outcome: "outside_rubric_review", counts: false });
  assert.deepEqual([res.body.result, res.body.advance, res.body.masteryDelta, res.body.validity], ["recorded", true, 0, "unscored"]);
  assert.equal(receipt.evidence!.scorer, null);
  assert.deepEqual(criteria(res), { "secant-slopes": "met", quotient: "outside_rubric", limit: "met", meaning: "outside_rubric" });
  sample("c8.check.outside-rubric", res);
  const history = await call(c.h, fam.parentToken, "GET", `${base(sessionId)}/task-work?stepId=${step.id}`);
  const kept = history.body.submissions.find((s: any) => s.attemptKey === attemptKey);
  assert.equal(kept.receipt.reasonCode, "outside_rubric_review");
  assert.ok(JSON.stringify(kept.work).includes("6 + Δx"));
  const stored = (await stateOf(c.h, sessionId)).outcomes.find((o: any) => o.stepId === step.id);
  assert.deepEqual([stored.result, stored.masteryDelta], ["recorded", 0]);
  // No learner text reached a log line.
  const lines = c.logLines.join("\n");
  for (const secret of Object.values(SECRET)) assert.ok(!lines.includes(secret), "learner text in a log line");
});

test("fresh unaided transfer: a different function and point, with units, answered unaided is independent; a missing unit is a cue on that field", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(CALC);
  assertReceipt(await submit(fam, sessionId, step, CALC_WORK), { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  const transfer = (await current(sessionId)).step;
  assert.equal(transfer.id, CALC.transfer);
  const res = await submit(fam, sessionId, transfer, CART_WORK);
  const receipt = assertReceipt(res, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(receipt.evidence!.rubricId, "nova.derivative-limit.transfer@1");
  sample("c8.transfer.fresh-unaided", res);

  const other = await atCheck(CALC);
  await submit(other.fam, other.sessionId, other.step, CALC_WORK);
  const t2 = (await current(other.sessionId)).step;
  const unitless = await submit(other.fam, other.sessionId, t2, { ...CART_WORK, limit: num("7") });
  assertReceipt(unitless, { status: "submitted", reasonCode: "criterion_not_met", outcome: "accepted_attempt", counts: false });
  assert.deepEqual(unitless.body.workEvidence.feedback, { criterionId: "limit", target: { kind: "field", id: "limit" }, cue: "Your rate needs a unit: what is changing, and per what?" });
  sample("c8.transfer.unit-missing", unitless);
});

test("replay of a version 1 session: a session pinned to the choice-based version resumes as stored, and its keyed check is scored as before", { skip: SKIP }, async () => {
  const fam = await learner(CALC);
  const { sessionId } = await start(CALC, fam);
  // A session prepared before version 2 existed: version 1's template, and its stored lesson with the keyed check.
  const v1 = getTemplateById(`${CALC.key}.v1`)!;
  assert.equal(v1.version, 1);
  const v1Check = v1.lesson.steps.find((s) => s.id === "dl-check-distance")!;
  const [row] = await c.h.db.select().from(c.h.dbm.lessonSessions).where(c.h.orm.eq(c.h.dbm.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.templateId = v1.id;
  shell.lessonVersion = 1;
  const at = shell.lesson.steps.findIndex((s: Step) => s.id === CALC.check);
  shell.lesson.steps[at] = structuredClone(v1Check);
  if (shell.servedContentPin) shell.servedContentPin = { ...shell.servedContentPin, templateId: v1.id, lessonVersion: 1 };
  await c.h.db.update(c.h.dbm.lessonSessions).set({ sessionData: data }).where(c.h.orm.eq(c.h.dbm.lessonSessions.id, sessionId));

  const step = await walkTo(fam, sessionId, "dl-check-distance");
  assert.equal(step.evidenceForm, undefined, "version 1's check serves no form");

  // Resume: the stored lesson comes back as it was stored, keyed check and all, with no key on the wire.
  const resumed = await prepare(c.h, fam, { tutorSlug: "nova", mode: "lesson", resumeSessionId: sessionId });
  assert.equal(resumed.status, 200, resumed.raw.slice(0, 300));
  const wireCheck = (resumed.body.lesson.steps as any[]).find((s) => s.id === "dl-check-distance");
  assert.ok(wireCheck, resumed.raw.slice(0, 300));
  assert.deepEqual(wireCheck.choices.map((choice: any) => choice.t), v1Check.choices!.map((choice) => choice.t));
  assert.equal(wireCheck.evidenceForm, undefined);
  assert.ok(!JSON.stringify(wireCheck).includes('"correct"'));

  const eventId = key("v1");
  const answer = () => call(c.h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: eventId });
  const first = await answer();
  assert.equal(first.status, 200, first.raw.slice(0, 300));
  assert.equal(first.body.result, "correct");
  assert.equal(first.body.workEvidence, undefined, "a version 1 step is not read by the form adapter");
  const replay = await answer();
  assert.equal(replay.status, 200, replay.raw.slice(0, 300));
  assert.deepEqual([replay.body.result, replay.body.masteryDelta, replay.body.workReceipt?.status], [first.body.result, first.body.masteryDelta, first.body.workReceipt?.status]);
  assert.equal((await storedShell(c.h, sessionId)).templateId, v1.id);
});

test("a client that does not declare evidence_form is not offered version 2: an enrolled learner on it is served version 1, and the reason is logged by code", { skip: SKIP }, async () => {
  for (const slice of [CALC]) {
    const fam = await learner(slice);
    const before = c.logLines.length;
    const { shell } = await start(slice, fam, { clientCapabilities: { tts: true } });
    assert.equal(shell.templateId, `${slice.key}.v1`, "the earlier version, which serves no evidence form");
    assert.ok(!JSON.stringify(shell.lesson).includes('"evidenceForm"'));
    const withheld = c.logLines.slice(before).find((line) => line.includes("lesson_shell.scored_lesson_withheld"));
    assert.ok(withheld, "the withheld version is logged");
    assert.ok(withheld!.includes('"reason":"evidence_form_unsupported"'), withheld);
    // No declaration at all: the same.
    const none = await start(slice, await learner(slice), {});
    assert.equal(none.shell.templateId, `${slice.key}.v1`);
  }
});

test("a learner not enrolled in Calculus is offered neither version, even on a form-capable client", { skip: SKIP }, async () => {
  for (const course of [null, "Algebra II"]) {
    const fam = await learner(CALC, course);
    const before = c.logLines.length;
    const { shell } = await start(CALC, fam);
    assert.notEqual(shell.templateId, `${CALC.key}.v2`, `with ${course}`);
    assert.notEqual(shell.templateId, `${CALC.key}.v1`);
    const withheld = c.logLines.slice(before).find((line) => line.includes("lesson_shell.scored_lesson_withheld"));
    assert.ok(withheld?.includes('"reason":"course_not_enrolled"'), withheld ?? "no withheld log line");
  }
  // Enrolled in the other named course: served, with the review receipt of version 2's digest.
  const fam = await learner(CALC, "AP Calculus AB");
  const { sessionId, shell } = await start(CALC, fam);
  assert.equal(shell.templateId, `${CALC.key}.v2`);
  const receipt = (await sessionRow(c.h, sessionId)).qualityGateResult?.scoredLesson;
  // Version 2 is its own review item, keyed by its template id.
  assert.deepEqual([receipt?.key, receipt?.contentVersion, receipt?.evidenceRole], [`${CALC.key}.v2`, 2, "graph"]);
});
