/**
 * LS-3 stage 2: step delivery, durable work and the check, through the real
 * routes over Postgres, with ai-svc stubbed at the HTTP seam.
 *
 * LABEL: ci-local-synthetic. The lessons are the kit's authored examples;
 * learners and their work are synthetic. Nothing here measures a model.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyStudioWork,
  findServerHeldFields,
  lessonCheckResponseSchema,
  lessonDeliveryDocumentSchema,
  lessonErrorSchema,
  lessonWorkDocumentSchema,
  lessonWorkSaveResponseSchema,
  studioDispositionOf,
} from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { BASE, authorize, authorizeAndPrepare, bootLs3, call, growthAssignment, kitAssignment, kitReplyFor, learner, prepareStudio, rows, siblingLearner, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

const SKIP = dbSuiteSkip();
let t: Ls3Harness;

before(async () => {
  if (SKIP) return;
  t = await bootLs3();
  t.setAi((body) => kitReplyFor(body));
});
after(async () => {
  if (SKIP) return;
  await t.close();
});

const ok = (res: { status: number; raw: string }) => assert.equal(res.status, 200, res.raw.slice(0, 600));
const errorOf = (res: { status: number; body: any }, code: string, status: number) => {
  assert.equal(res.status, status, JSON.stringify(res.body).slice(0, 400));
  assert.equal(res.body.code, code);
  assert.ok(lessonErrorSchema.safeParse(res.body).success, `an aivo.lesson-error.v1 document: ${JSON.stringify(res.body).slice(0, 300)}`);
};

interface Opened {
  fam: Family;
  sequence: any;
  deliveries: any[];
}

async function open(fam: Family, body: Record<string, any>, token = fam.parentToken): Promise<Opened> {
  const prepared = await authorizeAndPrepare(t, fam, body);
  ok(prepared);
  const deliveries: any[] = [];
  for (const step of prepared.body.sequence.steps) {
    const res = await call(t.h, token, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: step });
    ok(res);
    deliveries.push(lessonDeliveryDocumentSchema.parse(res.body));
  }
  return { fam, sequence: prepared.body, deliveries };
}

const session = (work: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
  work: { ...emptyStudioWork(), ...work },
  hintUsed: false,
  transferOpen: false,
  transferText: "",
  transferSaved: false,
  ...over,
});

function save(o: Opened, step: number, baseRevision: number, s: any, extra: Record<string, unknown> = {}, token = o.fam.parentToken) {
  return call(t.h, token, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[step].stepKey, baseRevision, session: s, ...extra });
}
function load(o: Opened, step: number, token = o.fam.parentToken) {
  return call(t.h, token, "POST", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[step].stepKey });
}
function check(o: Opened, step: number, attemptKey: string, baseRevision: number, work: Record<string, unknown>, extra: Record<string, unknown> = {}, token = o.fam.parentToken) {
  const { sourceMarks: _s, ...submitted } = { ...emptyStudioWork(), ...work } as any;
  return call(t.h, token, "POST", `${BASE}/check`, { contract: "aivo.lesson-check.v1", draftKey: o.deliveries[step].stepKey, attemptKey, baseRevision, work: submitted, hintUsed: false, ...extra });
}

const MINT_BASIL = { quantities: { p1: 4, p2: 3 }, recordedCounts: true };

test("delivery: each step is a learner-safe aivo.lesson-delivery.v1 document with its step key", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-d", occurrenceId: "occ-d" }));
  assert.equal(o.deliveries.length, 2);
  for (const [index, doc] of o.deliveries.entries()) {
    assert.equal(doc.stepIndex, index);
    assert.equal(doc.delivery.generationId, o.sequence.generationId);
    assert.equal(doc.delivery.studio.id, `generated-step-${index + 1}`);
    assert.equal(doc.delivery.studio.version, o.sequence.generationId);
    assert.equal(doc.delivery.occurrenceId, o.sequence.sequence.steps[index].occurrenceId);
    assert.deepEqual(findServerHeldFields(doc), []);
  }
  assert.deepEqual(o.deliveries[0].delivery.studio.options.map((x: any) => x.id), ["p1", "p2"]);
});

test("save follows C5: next revision, an identical retry is a replay, a changed body or stale base is refused with the stored work", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-s", occurrenceId: "occ-s" }));
  const empty = await load(o, 0);
  ok(empty);
  assert.deepEqual([empty.body.revision, empty.body.session, empty.body.receipt], [0, null, null]);

  const s1 = session({ quantities: { p1: 2, p2: 0 } });
  const first = await save(o, 0, 0, s1, { inputMode: "manipulate" });
  ok(first);
  const saved = lessonWorkSaveResponseSchema.parse(first.body);
  assert.equal(saved.revision, 1);
  assert.equal(saved.replayed, false);
  assert.equal(saved.receipt.status, "draft");
  assert.equal(saved.receipt.countsTowardMastery, false);
  assert.equal(saved.receipt.inputMode, "tap");

  const retry = await save(o, 0, 0, s1, { inputMode: "manipulate" });
  ok(retry);
  assert.equal(retry.body.replayed, true);
  assert.equal(retry.body.revision, 1);

  const changed = await save(o, 0, 0, session({ quantities: { p1: 9, p2: 9 } }));
  errorOf(changed, "stale_work_revision", 409);
  assert.equal(changed.body.current.revision, 1);
  assert.deepEqual(changed.body.current.session.work.quantities, { p1: 2, p2: 0 });
  assert.equal(changed.body.receipt.status, "conflict");

  errorOf(await save(o, 0, 7, s1), "stale_work_revision", 409);
  const after = await load(o, 0);
  assert.equal(after.body.revision, 1, "nothing was overwritten");
  assert.deepEqual(after.body.session.work.quantities, { p1: 2, p2: 0 });

  const [session1] = await rows(t, "lesson_sessions", { learner_id: fam.learnerId });
  assert.equal(session1.status, "IN_PROGRESS");
  const stepRows = await rows(t, "lesson_studio_step_work", { learner_id: fam.learnerId });
  assert.equal(stepRows.length, 1);
});

test("check scores the stored revision with the host key: independent first try; replay, a reused key with another body and a body that is not the saved work are refused", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-c", occurrenceId: "occ-c" }));
  ok(await save(o, 0, 0, session(MINT_BASIL), { inputMode: "manipulate" }));

  // The body must be the stored work: unsaved work is never scored.
  errorOf(await check(o, 0, "k-unsaved", 1, { quantities: { p1: 1, p2: 1 }, recordedCounts: true }), "stale_work_revision", 409);
  errorOf(await check(o, 0, "k-stale", 0, MINT_BASIL), "stale_work_revision", 409);

  const res = await check(o, 0, "k-1", 1, MINT_BASIL, { inputMode: "manipulate" });
  ok(res);
  const doc = lessonCheckResponseSchema.parse(res.body);
  assert.equal(doc.workReceipt.status, "independent");
  assert.equal(doc.workReceipt.countsTowardMastery, true);
  assert.equal(doc.workReceipt.assistance, "none");
  assert.equal(doc.workReceipt.evidence?.scorer, "aivo.studio-host-key/1");
  assert.equal(doc.check.status, "matched");
  assert.equal(studioDispositionOf(doc.workReceipt), "independent");
  assert.equal(doc.transferOffered, true);
  assert.equal(doc.check.message, o.deliveries[0].delivery.studio.feedback, "the cue is the step's reviewed feedback");
  assert.doesNotMatch(doc.check.message, /\b4\b|\b3\b|four|three/i);

  const replay = await check(o, 0, "k-1", 1, MINT_BASIL, { inputMode: "manipulate" });
  ok(replay);
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.workReceipt, doc.workReceipt);
  errorOf(await check(o, 0, "k-1", 1, MINT_BASIL, { inputMode: "manipulate", hintUsed: true }), "invalid_request", 400);

  const events = await rows(t, "lesson_shell_events", { learner_id: fam.learnerId, event_type: "studio_check" });
  assert.equal(events.length, 1, "one attempt for the key and its replay");

  const loaded = lessonWorkDocumentSchema.parse((await load(o, 0)).body);
  assert.equal(loaded.receipt?.status, "independent");
  assert.equal(loaded.session?.check?.status, "matched");
  assert.ok(loaded.session?.first && loaded.session?.last);

  // A save of the fresh task only keeps the checked work and its receipt.
  const transfer = await save(o, 0, 1, session(MINT_BASIL, { transferOpen: true, transferText: "Mint 2 cm, basil 5 cm: basil grew more." }), { inputMode: "manipulate" });
  ok(transfer);
  assert.equal(transfer.body.receipt.status, "draft");
  const reloaded = lessonWorkDocumentSchema.parse((await load(o, 0)).body);
  assert.equal(reloaded.revision, 2);
  assert.equal(reloaded.receipt?.status, "independent");
  assert.equal(reloaded.receipt?.revision, 1);
});

test("a hint, a revision after feedback, an unchanged starter and a step with no scorer: supported, revise, no attempt, pending review", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-v", occurrenceId: "occ-v" }));

  // Unrecorded counters are an unchanged starter: nothing to check, no attempt.
  ok(await save(o, 0, 0, session({ quantities: { p1: 4, p2: 3 }, recordedCounts: false })));
  const blank = await check(o, 0, "b-1", 1, { quantities: { p1: 4, p2: 3 }, recordedCounts: false });
  ok(blank);
  assert.equal(blank.body.check.status, "empty");
  assert.equal(blank.body.workReceipt.status, "draft");
  assert.equal((await rows(t, "lesson_shell_events", { learner_id: fam.learnerId, event_type: "studio_check" })).length, 0);

  // A wrong count: the attempt is recorded and the learner revises.
  ok(await save(o, 0, 1, session({ quantities: { p1: 10, p2: 11 }, recordedCounts: true })));
  const wrong = lessonCheckResponseSchema.parse((await check(o, 0, "w-1", 2, { quantities: { p1: 10, p2: 11 }, recordedCounts: true })).body);
  assert.equal(wrong.workReceipt.status, "submitted");
  assert.equal(wrong.check.status, "revise");
  assert.equal(wrong.transferOffered, false);

  // Revised after feedback: met, but supported.
  ok(await save(o, 0, 2, session(MINT_BASIL)));
  const revised = lessonCheckResponseSchema.parse((await check(o, 0, "w-2", 3, MINT_BASIL)).body);
  assert.equal(revised.workReceipt.status, "supported");
  assert.equal(revised.workReceipt.reasonCode, "revised_after_feedback");
  assert.equal(revised.workReceipt.revisedFrom?.attemptKey, "w-1");
  assert.equal(revised.check.status, "matched");

  // Step 2 (compose) has no registered definition: kept for review, never independent.
  ok(await save(o, 1, 0, session({ fields: { p1: "Mint", p2: "Mint grew 4 cm and basil 3 cm." } }), { inputMode: "type" }));
  const compose = lessonCheckResponseSchema.parse((await check(o, 1, "c-1", 1, { fields: { p1: "Mint", p2: "Mint grew 4 cm and basil 3 cm." } }, { inputMode: "type" })).body);
  assert.equal(compose.workReceipt.status, "submitted");
  assert.equal(compose.workReceipt.reasonCode, "adult_review_pending");
  assert.equal(compose.check.status, "review");
  assert.equal(studioDispositionOf(compose.workReceipt), "pending_review");
  assert.equal(compose.workReceipt.countsTowardMastery, false);

  // A hint on the first try: supported.
  const fam2 = await learner(t.h, { grade: "4" });
  const o2 = await open(fam2, growthAssignment(fam2, "growth-table", { assignmentId: "asg-v2", occurrenceId: "occ-v2" }));
  ok(await save(o2, 0, 0, session(MINT_BASIL, { hintUsed: true })));
  const hinted = lessonCheckResponseSchema.parse((await check(o2, 0, "h-1", 1, MINT_BASIL)).body);
  assert.equal(hinted.workReceipt.status, "supported");
  assert.equal(hinted.workReceipt.assistance, "cue");
});

test("a mode outside the approved plan is refused, and nothing is saved", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-m", occurrenceId: "occ-m" }));
  const res = await save(o, 0, 0, session(MINT_BASIL), { inputMode: "aac" });
  errorOf(res, "response_mode_not_permitted", 422);
  assert.deepEqual(res.body.permitted, o.deliveries[0].delivery.presentation.inputModes);
  assert.equal((await load(o, 0)).body.revision, 0);
  errorOf(await check(o, 0, "m-1", 0, emptyStudioWork(), { inputMode: "aac" }), "response_mode_not_permitted", 422);
});

test("observe: the learner's report waits for review; an adult's record is an observation, never independent; the learner cannot write the adult's record", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "K" });
  const o = await open(fam, kitAssignment(fam, "hat-retell", { assignmentId: "asg-o", occurrenceId: "occ-o" }));
  assert.equal(o.deliveries[1].delivery.studio.tool, "observe");
  ok(await save(o, 1, 0, session({ fields: { learnerReport: "I told it with my hands." }, support: "independent" }), {}, fam.learnerToken));
  const loaded = await load(o, 1, fam.learnerToken);
  assert.equal(loaded.body.session.work.support, "", "a learner never writes the observer's record");
  const report = lessonCheckResponseSchema.parse((await check(o, 1, "o-1", 1, { fields: { learnerReport: "I told it with my hands." } }, {}, fam.learnerToken)).body);
  assert.equal(report.workReceipt.status, "submitted");
  assert.equal(report.workReceipt.reasonCode, "adult_review_pending");

  ok(await save(o, 1, 1, session({ fields: { learnerReport: "I told it with my hands." }, support: "prompted", observation: "p1" }), {}, fam.parentToken));
  const observed = lessonCheckResponseSchema.parse((await check(o, 1, "o-2", 2, { fields: { learnerReport: "I told it with my hands." }, support: "prompted", observation: "p1" }, {}, fam.parentToken)).body);
  assert.equal(observed.workReceipt.status, "supported");
  assert.equal(observed.workReceipt.reasonCode, "assisted_observation");
  assert.equal(observed.workReceipt.countsTowardMastery, false);
  assert.equal(studioDispositionOf(observed.workReceipt), "observed");
  assert.equal(observed.check.status, "review");
});

test("a practice step is kept and never assessed", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const body = growthAssignment(fam, "growth-table", { assignmentId: "asg-p", occurrenceId: "occ-p" });
  body.plan.practiceStepIndexes = [0];
  const o = await open(fam, body);
  assert.equal(o.sequence.stepSummaries[0].evidence, "practice");
  ok(await save(o, 0, 0, session(MINT_BASIL)));
  const res = lessonCheckResponseSchema.parse((await check(o, 0, "p-1", 1, MINT_BASIL)).body);
  assert.equal(res.workReceipt.status, "unassessed");
  assert.equal(res.workReceipt.reasonCode, "practice_only");
  assert.equal(res.workReceipt.countsTowardMastery, false);
  assert.equal(studioDispositionOf(res.workReceipt), "practice");
});

test("foreign generations (another learner, another tenant) are not found; a malformed key is a client fault", { skip: SKIP }, async () => {
  const a = await learner(t.h, { grade: "4" });
  const o = await open(a, growthAssignment(a, "growth-table", { assignmentId: "asg-f", occurrenceId: "occ-f" }));
  const sibling = await siblingLearner(t.h, a, { grade: "4" });
  const other = await learner(t.h, { grade: "4" });
  for (const token of [sibling.learnerToken, other.parentToken, other.learnerToken]) {
    errorOf(await load(o, 0, token), "generation_not_found", 404);
    errorOf(await save(o, 0, 0, session(MINT_BASIL), {}, token), "generation_not_found", 404);
    errorOf(await call(t.h, token, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: o.sequence.sequence.steps[0] }), "generation_not_found", 404);
  }
  // A step request naming a generation that does not exist answers the same way.
  const fake = { ...o.sequence.sequence.steps[0], expectedGenerationId: "lsg_00000000000000000000000000000000" };
  errorOf(await call(t.h, a.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: fake }), "generation_not_found", 404);
  errorOf(await call(t.h, a.parentToken, "POST", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: "aivo-studio/1/x/y/z/%5B%5D" }), "invalid_request", 400);
  const anon = await t.h.app.inject({ method: "POST", url: `${BASE}/work`, payload: { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[0].stepKey } });
  assert.equal(anon.statusCode, 401);
});

test("a superseded generation: not found until the occurrence is reopened, then stale with the current generation; old work stays with it", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const body = growthAssignment(fam, "growth-table", { assignmentId: "asg-st", occurrenceId: "occ-st" });
  const o = await open(fam, body);
  ok(await save(o, 0, 0, session(MINT_BASIL)));
  // The host re-authorizes the assignment with another approved support.
  const re = await authorize(t, { ...body, plan: { ...body.plan, supports: [...(body.plan.supports ?? []), "Allow a short spoken explanation recorded by a partner."] } });
  ok(re);
  assert.equal(re.body.outcome, "reauthorized");
  errorOf(await load(o, 0), "generation_not_found", 404);
  const reopened = await prepareStudio(t, fam, { assignmentId: "asg-st", occurrenceId: "occ-st" });
  ok(reopened);
  assert.notEqual(reopened.body.generationId, o.sequence.generationId);
  const stale = await load(o, 0);
  errorOf(stale, "stale_generation", 409);
  assert.equal(stale.body.current.generationId, reopened.body.generationId);
  const staleSave = await save(o, 0, 1, session({ quantities: { p1: 1 } }));
  errorOf(staleSave, "stale_generation", 409);
  // The old work is still where it was saved.
  const sessions = await rows(t, "lesson_sessions", { learner_id: fam.learnerId });
  assert.equal(sessions.length, 2);
  const oldWork = await rows(t, "lesson_studio_step_work", { learner_id: fam.learnerId });
  assert.equal(oldWork.length, 1);
  assert.deepEqual(oldWork[0].session.work.quantities, { p1: 4, p2: 3 });
  // Prepare with the stale id the client holds is stale too.
  const holding = await prepareStudio(t, fam, { assignmentId: "asg-st", occurrenceId: "occ-st", expectedGenerationId: o.sequence.generationId });
  errorOf(holding, "stale_generation", 409);
});

test("an audio step carries its text equivalent; an alias unbound after publication holds the step", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "1" });
  const body = kitAssignment(fam, "rhythm-listen", { assignmentId: "asg-a", occurrenceId: "occ-a" });
  const o = await open(fam, body);
  const audio = o.deliveries[0].delivery.studio.audio;
  assert.equal(audio.length, 2);
  assert.ok(audio.every((clip: any) => typeof clip.text === "string" && clip.text.length > 0));
  // The alias is withdrawn from the resource map (no re-authorization).
  const { lessonStudioAssignments } = t.h.dbm;
  const [row] = await t.h.db.select().from(lessonStudioAssignments).where(t.h.orm.eq(lessonStudioAssignments.learnerId, fam.learnerId));
  const plan = { ...row.plan, resources: { audio: { beat_pair: { ...row.plan.resources.audio.beat_pair, status: "withdrawn" } } } };
  await t.h.db.update(lessonStudioAssignments).set({ plan }).where(t.h.orm.eq(lessonStudioAssignments.id, row.id));
  const held = await call(t.h, fam.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: o.sequence.sequence.steps[0] });
  errorOf(held, "asset_unavailable", 503);
  assert.equal(held.body.asset, "audio");
  assert.equal(held.body.occurrenceId, o.sequence.sequence.steps[0].occurrenceId);
  errorOf(await prepareStudio(t, fam, { assignmentId: "asg-a", occurrenceId: "occ-a" }), "asset_unavailable", 503);
});

test("with the unified gate on, a step whose generation has no WS9 verdict (reviewer unavailable) is refused, never served unverified", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const prepared = await authorizeAndPrepare(t, fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-gate", occurrenceId: "occ-gate" }));
  ok(prepared);
  const saved = process.env.AIVO_UNIFIED_ENVELOPE_GATES;
  process.env.AIVO_UNIFIED_ENVELOPE_GATES = "true";
  try {
    const res = await call(t.h, fam.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: prepared.body.sequence.steps[0] });
    assert.equal(res.status, 503, res.raw.slice(0, 400));
    assert.equal(res.body.code, "lesson_gate_failed");
    assert.ok(res.body.failedGates.length > 0);
  } finally {
    if (saved === undefined) delete process.env.AIVO_UNIFIED_ENVELOPE_GATES;
    else process.env.AIVO_UNIFIED_ENVELOPE_GATES = saved;
  }
});
