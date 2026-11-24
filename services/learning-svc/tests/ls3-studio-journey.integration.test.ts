/**
 * LS-3 stage 3: the server-held journey, completion and credit, resume
 * (after a restart, after the prompt or provider changed, after the approved
 * profile or access plan changed), and the Today resume target, through the
 * real routes over Postgres with ai-svc stubbed at the HTTP seam.
 *
 * LABEL: ci-local-synthetic. The lessons are the kit's authored examples;
 * learners and their work are synthetic. Nothing here measures a model.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { emptyStudioWork, lessonErrorSchema, lessonJourneyDocumentSchema, lessonWorkDocumentSchema } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, type Harness } from "./helpers/k12-7-harness.js";
import { BASE, aiAccepted, authorizeAndPrepare, bootLs3, call, growthAssignment, kitLesson, kitReplyFor, learner, prepareStudio, rows, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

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
  assert.ok(lessonErrorSchema.safeParse(res.body).success);
};

interface Opened {
  fam: Family;
  sequence: any;
  deliveries: any[];
}

async function deliveriesOf(app: Harness, token: string, sequence: any): Promise<any[]> {
  const out = [];
  for (const step of sequence.sequence.steps) {
    const res = await call(app, token, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: step });
    ok(res);
    out.push(res.body);
  }
  return out;
}

async function open(fam: Family, body: Record<string, any>): Promise<Opened> {
  const prepared = await authorizeAndPrepare(t, fam, body);
  ok(prepared);
  return { fam, sequence: prepared.body, deliveries: await deliveriesOf(t.h, fam.parentToken, prepared.body) };
}

const session = (work: Record<string, unknown>, over: Record<string, unknown> = {}) => ({ work: { ...emptyStudioWork(), ...work }, hintUsed: false, transferOpen: false, transferText: "", transferSaved: false, ...over });
const submitted = (work: Record<string, unknown>) => {
  const { sourceMarks: _s, ...rest } = { ...emptyStudioWork(), ...work } as any;
  return rest;
};

function saveAndCheck(o: Opened, step: number, baseRevision: number, work: Record<string, unknown>, attemptKey: string, app: Harness = t.h) {
  return (async () => {
    const saved = await call(app, o.fam.parentToken, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[step].stepKey, baseRevision, session: session(work) });
    ok(saved);
    const checked = await call(app, o.fam.parentToken, "POST", `${BASE}/check`, { contract: "aivo.lesson-check.v1", draftKey: o.deliveries[step].stepKey, attemptKey, baseRevision: saved.body.revision, work: submitted(work), hintUsed: false });
    ok(checked);
    return checked.body;
  })();
}

function journey(o: Opened, app: Harness = t.h) {
  return call(app, o.fam.parentToken, "POST", `${BASE}/journey`, { contract: "aivo.lesson-journey.v1", sequence: o.sequence.sequence });
}
function advance(o: Opened, step: number, app: Harness = t.h, checkStatus = "matched") {
  const d = o.deliveries[step];
  return call(app, o.fam.parentToken, "POST", `${BASE}/journey/advance`, {
    contract: "aivo.lesson-journey.v1",
    advance: { sequence: o.sequence.sequence, stepIndex: step, step: o.sequence.sequence.steps[step], studioId: d.delivery.studio.id, studioVersion: d.delivery.studio.version, draftKey: d.stepKey, checkStatus },
  });
}

const MINT_BASIL = { quantities: { p1: 4, p2: 3 }, recordedCounts: true };
const GAINS = { fields: { p1: "Mint", p2: "Mint gained 4 cm and basil gained 3 cm." } };

async function evidenceRows(fam: Family) {
  return rows(t, "adaptive_mastery_evidence", { learner_id: fam.learnerId });
}

test("a full sequence with real work on a scored objective: held without evidence, advanced on a checked attempt, completed once, credit only for the scored step", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-j", occurrenceId: "occ-j" }));
  const loaded = lessonJourneyDocumentSchema.parse((await journey(o)).body);
  assert.deepEqual(loaded.cursor, { stepIndex: 0, complete: false });
  assert.equal(loaded.outcome, "loaded");
  assert.equal(loaded.currentStep.occurrenceId, o.sequence.sequence.steps[0].occurrenceId);

  // Saved but never checked: held, the work stays.
  ok(await call(t.h, fam.parentToken, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[0].stepKey, baseRevision: 0, session: session(MINT_BASIL) }));
  const held = lessonJourneyDocumentSchema.parse((await advance(o, 0)).body);
  assert.equal(held.outcome, "held");
  assert.equal(held.heldReason, "evidence_not_verified");
  assert.deepEqual(held.cursor, { stepIndex: 0, complete: false });
  assert.equal(held.steps[0]!.state, "draft_saved");
  assert.equal((await call(t.h, fam.parentToken, "POST", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[0].stepKey })).body.revision, 1);

  // Stale cursor: an advance from a step the journey is not on.
  const stale = await advance(o, 1);
  errorOf(stale, "stale_cursor", 409);
  assert.deepEqual(stale.body.cursor, { stepIndex: 0, complete: false });

  const checked = await call(t.h, fam.parentToken, "POST", `${BASE}/check`, { contract: "aivo.lesson-check.v1", draftKey: o.deliveries[0].stepKey, attemptKey: "j-1", baseRevision: 1, work: submitted(MINT_BASIL), hintUsed: false });
  assert.equal(checked.body.workReceipt.status, "independent");
  const moved = lessonJourneyDocumentSchema.parse((await advance(o, 0)).body);
  assert.equal(moved.outcome, "advanced");
  assert.deepEqual(moved.cursor, { stepIndex: 1, complete: false });
  assert.equal(moved.steps[0]!.state, "submitted");
  assert.equal(moved.steps[0]!.checkStatus, "matched");
  const replay = lessonJourneyDocumentSchema.parse((await advance(o, 0)).body);
  assert.equal(replay.outcome, "replayed");
  assert.deepEqual(replay.cursor, { stepIndex: 1, complete: false });

  // Step 2: compose with no definition is review-pending; the screens advance on `review`.
  const compose = await saveAndCheck(o, 1, 0, GAINS, "j-2");
  assert.equal(compose.workReceipt.reasonCode, "adult_review_pending");
  const done = lessonJourneyDocumentSchema.parse((await advance(o, 1)).body);
  assert.deepEqual(done.cursor, { stepIndex: 1, complete: true });
  const again = lessonJourneyDocumentSchema.parse((await advance(o, 1)).body);
  assert.equal(again.outcome, "replayed");

  const [row] = await rows(t, "lesson_sessions", { learner_id: fam.learnerId });
  assert.equal(row.status, "COMPLETED");
  assert.ok(row.completed_at);
  assert.equal(row.xp_earned, 10, "one counted step");
  assert.deepEqual(row.mastery_after, { "obj-plant-growth": 100 });
  const evidence = await evidenceRows(fam);
  assert.equal(evidence.length, 1, "completion recorded once");
  assert.equal(evidence[0].skill_id, "obj-plant-growth");
  assert.equal(evidence[0].attempted, 1, "only the scored step is evidence; the review-pending step is not");
  assert.equal(evidence[0].correct, 1);
  assert.equal(evidence[0].outcome, "mastered_independent");
  assert.equal(evidence[0].source_surface, "lesson_studio");
  assert.equal((await rows(t, "lesson_shell_events", { learner_id: fam.learnerId, event_type: "studio_completion" })).length, 1);
  assert.equal((await rows(t, "lesson_shell_events", { learner_id: fam.learnerId, event_type: "studio_advance" })).length, 2);
});

test("practice-only and review-pending sequences complete with no evidence and no XP; an unchanged starter never advances", { skip: SKIP }, async () => {
  // Practice only.
  const famP = await learner(t.h, { grade: "4" });
  const bodyP = growthAssignment(famP, "growth-table", { assignmentId: "asg-jp", occurrenceId: "occ-jp" });
  bodyP.plan.practiceStepIndexes = [0, 1];
  const p = await open(famP, bodyP);
  assert.equal((await saveAndCheck(p, 0, 0, MINT_BASIL, "p-1")).workReceipt.reasonCode, "practice_only");
  ok(await advance(p, 0));
  assert.equal((await saveAndCheck(p, 1, 0, GAINS, "p-2")).workReceipt.reasonCode, "practice_only");
  assert.deepEqual(lessonJourneyDocumentSchema.parse((await advance(p, 1)).body).cursor, { stepIndex: 1, complete: true });
  const [rowP] = await rows(t, "lesson_sessions", { learner_id: famP.learnerId });
  assert.equal(rowP.status, "COMPLETED");
  assert.equal(rowP.xp_earned, 0);
  assert.deepEqual(rowP.mastery_after, {});
  assert.equal((await evidenceRows(famP)).length, 0);

  // Review pending only (no host key: nothing on this objective has a scorer).
  const famR = await learner(t.h, { grade: "4" });
  const r = await open(famR, growthAssignment(famR, "growth-table", { assignmentId: "asg-jr", occurrenceId: "occ-jr", scoring: null }));
  assert.equal((await saveAndCheck(r, 0, 0, MINT_BASIL, "r-1")).workReceipt.reasonCode, "adult_review_pending");
  ok(await advance(r, 0));
  assert.equal((await saveAndCheck(r, 1, 0, GAINS, "r-2")).workReceipt.reasonCode, "adult_review_pending");
  ok(await advance(r, 1));
  const [rowR] = await rows(t, "lesson_sessions", { learner_id: famR.learnerId });
  assert.equal(rowR.status, "COMPLETED");
  assert.equal(rowR.xp_earned, 0);
  assert.equal((await evidenceRows(famR)).length, 0);

  // An unchanged starter: the check records no attempt and the cursor is held.
  const famU = await learner(t.h, { grade: "4" });
  const u = await open(famU, growthAssignment(famU, "growth-table", { assignmentId: "asg-ju", occurrenceId: "occ-ju" }));
  const blank = await saveAndCheck(u, 0, 0, { quantities: {}, recordedCounts: false }, "u-1");
  assert.equal(blank.check.status, "empty");
  const heldU = lessonJourneyDocumentSchema.parse((await advance(u, 0)).body);
  assert.equal(heldU.outcome, "held");
  const [rowU] = await rows(t, "lesson_sessions", { learner_id: famU.learnerId });
  assert.notEqual(rowU.status, "COMPLETED");
  assert.equal((await evidenceRows(famU)).length, 0);
});

test("resume after a restart, mid-sequence and after completion, and after the prompt or provider changed: the original generation, no new model call", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-rs", occurrenceId: "occ-rs" }));
  await saveAndCheck(o, 0, 0, MINT_BASIL, "rs-1");
  ok(await advance(o, 0));
  // A draft on step 2, not checked.
  ok(await call(t.h, fam.parentToken, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[1].stepKey, baseRevision: 0, session: session({ fields: { p1: "Mint" } }) }));

  // The provider and its reply change; a new app is built over the same database.
  t.setAi(() => aiAccepted({ ...kitLesson("growth-table"), title: "A different lesson" }, { modelVersion: "another-model-2027", promptVersion: "lesson-studio/9.9.9" }));
  const calls = t.ai.length;
  const app2 = await bootHarness();
  try {
    const reopened = await call(app2, fam.parentToken, "POST", `${BASE}/prepare`, { learnerId: fam.learnerId, assignmentId: "asg-rs", occurrenceId: "occ-rs" });
    ok(reopened);
    assert.equal(reopened.body.generationId, o.sequence.generationId);
    assert.equal(reopened.body.contentSha256, o.sequence.contentSha256);
    assert.deepEqual(reopened.body.sequence, o.sequence.sequence, "the same step identities on every device and after a restart");
    const deliveries = await deliveriesOf(app2, fam.parentToken, reopened.body);
    assert.deepEqual(deliveries.map((d) => d.stepKey), o.deliveries.map((d) => d.stepKey));
    const j = lessonJourneyDocumentSchema.parse((await journey(o, app2)).body);
    assert.deepEqual(j.cursor, { stepIndex: 1, complete: false });
    assert.equal(j.steps[1]!.state, "draft_saved");
    const work = lessonWorkDocumentSchema.parse((await call(app2, fam.parentToken, "POST", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[0].stepKey })).body);
    assert.equal(work.receipt?.status, "independent");
    assert.equal(work.session?.check?.status, "matched");

    // Today: the target is the step the cursor is on, by its child occurrence.
    const today = await call(app2, fam.learnerToken, "GET", "/api/learning/lesson-shell/today-resume");
    ok(today);
    const entry = today.body.sessions.find((s: any) => s.assignmentId === "asg-rs");
    assert.ok(entry, JSON.stringify(today.body).slice(0, 400));
    assert.equal(entry.resume.stepId, o.sequence.sequence.steps[1].occurrenceId);
    assert.equal(entry.resume.workRevision, 1);
    assert.equal(entry.resume.contentChanged, false);
    assert.equal(entry.tutorId, "nova");

    // Finish on the rebuilt app, then rebuild again.
    const check2 = await call(app2, fam.parentToken, "POST", `${BASE}/check`, { contract: "aivo.lesson-check.v1", draftKey: o.deliveries[1].stepKey, attemptKey: "rs-2", baseRevision: 1, work: submitted({ fields: { p1: "Mint" } }), hintUsed: false });
    ok(check2);
    ok(await advance(o, 1, app2));
  } finally {
    await app2.app.close();
  }
  const app3 = await bootHarness();
  try {
    const j = lessonJourneyDocumentSchema.parse((await journey(o, app3)).body);
    assert.deepEqual(j.cursor, { stepIndex: 1, complete: true });
    const reopened = await call(app3, fam.parentToken, "POST", `${BASE}/prepare`, { learnerId: fam.learnerId, assignmentId: "asg-rs", occurrenceId: "occ-rs" });
    assert.equal(reopened.body.generationId, o.sequence.generationId);
    const today = await call(app3, fam.learnerToken, "GET", "/api/learning/lesson-shell/today-resume");
    assert.ok(!today.body.sessions.some((s: any) => s.assignmentId === "asg-rs"), "a completed journey is not resumed");
  } finally {
    await app3.app.close();
  }
  assert.equal(t.ai.length, calls, "no model call on any resume");
  assert.equal((await rows(t, "lesson_studio_generations", { learner_id: fam.learnerId })).length, 1);
  t.setAi((body) => kitReplyFor(body));
});

test("an access-plan revision between prepare and resume: profile_revision_changed, then a fresh generation on reopen; the old work stays with its revision", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-pr", occurrenceId: "occ-pr" }));
  await saveAndCheck(o, 0, 0, MINT_BASIL, "pr-1");
  // The approved accommodations change (read-aloud is now required).
  const { brainStates } = t.h.dbm;
  await t.h.db.update(brainStates).set({ activeAccommodations: ["read_aloud"] }).where(t.h.orm.eq(brainStates.learnerId, fam.learnerId));
  errorOf(await journey(o), "profile_revision_changed", 409);
  errorOf(await advance(o, 0), "profile_revision_changed", 409);
  errorOf(await call(t.h, fam.parentToken, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[0].stepKey, baseRevision: 1, session: session({ quantities: { p1: 1 } }) }), "profile_revision_changed", 409);
  // The saved work is still readable against the revision it was made under.
  const kept = lessonWorkDocumentSchema.parse((await call(t.h, fam.parentToken, "POST", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[0].stepKey })).body);
  assert.deepEqual(kept.session?.work.quantities, { p1: 4, p2: 3 });

  const today = await call(t.h, fam.learnerToken, "GET", "/api/learning/lesson-shell/today-resume");
  const entry = today.body.sessions.find((s: any) => s.assignmentId === "asg-pr");
  assert.equal(entry?.resume.contentChanged, true);

  const calls = t.ai.length;
  const reopened = await prepareStudio(t, fam, { assignmentId: "asg-pr", occurrenceId: "occ-pr" });
  ok(reopened);
  assert.notEqual(reopened.body.generationId, o.sequence.generationId);
  assert.notEqual(reopened.body.sequence.steps[0].profileRevision, o.sequence.sequence.steps[0].profileRevision);
  assert.equal(t.ai.length, calls + 1, "a fresh generation for the new approved presentation");
  const deliveries = await deliveriesOf(t.h, fam.parentToken, reopened.body);
  assert.equal(deliveries[0].delivery.presentation.readAloud, true);
  // The old generation is now superseded.
  const old = await journey(o);
  errorOf(old, "stale_generation", 409);
  assert.equal(old.body.current.generationId, reopened.body.generationId);
});

test("a missing or altered stored generation is never regenerated over", { skip: SKIP }, async () => {
  const famM = await learner(t.h, { grade: "4" });
  const m = await open(famM, growthAssignment(famM, "growth-table", { assignmentId: "asg-mi", occurrenceId: "occ-mi" }));
  const { lessonStudioGenerations } = t.h.dbm;
  const calls = t.ai.length;
  // Altered: the stored lesson no longer matches its content digest.
  const [gen] = await t.h.db.select().from(lessonStudioGenerations).where(t.h.orm.eq(lessonStudioGenerations.generationId, m.sequence.generationId));
  const record = structuredClone(gen.record);
  record.lesson.steps[0].hint = "Mint gained four centimetres.";
  await t.h.db.update(lessonStudioGenerations).set({ record }).where(t.h.orm.eq(lessonStudioGenerations.id, gen.id));
  errorOf(await prepareStudio(t, famM, { assignmentId: "asg-mi", occurrenceId: "occ-mi" }), "lesson_generation_withheld", 503);
  errorOf(await call(t.h, famM.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: m.sequence.sequence.steps[0] }), "lesson_generation_withheld", 503);
  // Missing: the row is gone.
  await t.h.db.delete(lessonStudioGenerations).where(t.h.orm.eq(lessonStudioGenerations.id, gen.id));
  errorOf(await prepareStudio(t, famM, { assignmentId: "asg-mi", occurrenceId: "occ-mi" }), "generation_not_found", 404);
  errorOf(await call(t.h, famM.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: m.sequence.sequence.steps[0] }), "generation_not_found", 404);
  assert.equal(t.ai.length, calls, "no regeneration");
});
