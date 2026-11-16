/**
 * K12-7 case 6 — replay, version binding and session recovery through the
 * real lesson-shell client routes on real Postgres (synthetic learners).
 *
 * Already proven elsewhere and NOT repeated here: one durable completion
 * effect under duplicate deliveries (b11-completion-exactly-once B11-1/B11-2),
 * answer-key idempotency and concurrent writers (lesson-shell-c04-*), the
 * verdict receipt replay (lesson-shell-answer-receipts), profile-revision
 * reconciliation at the resume boundary (pv-supports P12/P13), the
 * assignment version ledger (d05-assignment-entry) and assignment replay
 * (r2-entry-integrity).
 *
 * Added here, on reviewed authored content:
 *   - a paused session resumes on EXACTLY the content it was served (template
 *     id, lesson version, digest, text) after the registered template moves to
 *     a newer version; a later session is served the newer version;
 *   - a stale retry cannot overwrite newer evidence: the same key replays the
 *     stored verdict, the same key with different input is a typed 409, and a
 *     NEW key on an already-resolved step returns the stored outcome without
 *     writing anything;
 *   - a newer assignment revision: the stale version is a typed 409 carrying
 *     the current version, the in-flight session is offered for resume, and a
 *     fresh start binds the new revision;
 *   - a permission change (consent withdrawn mid-session): resume is blocked
 *     with a typed state and no new session, the saved work is untouched, and
 *     restoring consent resumes the same session at the same step. An adult
 *     with no relationship to the learner gets 404.
 *     OPEN GAP PIN (trace D-9): the answer route does not re-check authority,
 *     so an already-open session still accepts and scores an answer while
 *     consent is withdrawn.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { correctAnswerFor, getTemplateById } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  answerStep,
  approveRevision,
  bootHarness,
  call,
  complete,
  prepare,
  runCorrect,
  seedFamily,
  seedTeacher,
  sessionCount,
  sessionRow,
  shellEvents,
  storedShell,
  wrongAnswerFor,
  writeReceipt,
  type Harness,
} from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const TEST_FILE = "services/learning-svc/tests/k12-7-replay-recovery.integration.test.ts";
const TEMPLATE_ID = "nova.balance-equations.v1";

let h: Harness;

before(async () => {
  if (SKIP) return;
  h = await bootHarness();
});
after(async () => {
  if (SKIP) return;
  await h.close();
});

test("pause/resume stays on the content version the session was served; a later session gets the newer version", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-replay" });
  const first = await prepare(h, fam, { tutorSlug: "nova" });
  assert.equal(first.body.status, "ready", first.raw.slice(0, 300));
  const sessionId = first.body.sessionId as string;
  const served = await storedShell(h, sessionId);
  assert.equal(served.templateId, TEMPLATE_ID);
  const pinBefore = served.servedContentPin;
  const teachBefore = served.lesson.steps.find((s: any) => s.id === "ba3").prompt as string;
  const getBefore = await call(h, fam.parentToken, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(getBefore.status, 200);

  await runCorrect(h, fam, sessionId, "ba4");
  const pause = await call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/pause`, {});
  assert.equal(pause.status, 200, pause.raw.slice(0, 200));
  assert.equal(pause.body.accepted, true);

  // A newer version of the SAME registered template (synthetic, in-process:
  // the version number and one teach line change). Restored in `finally`.
  const template = getTemplateById(TEMPLATE_ID) as any;
  assert.ok(template, "the template is registered");
  const teachStep = template.lesson.steps.find((s: any) => s.id === "ba3");
  const original = { version: template.version, prompt: teachStep.prompt };
  let later: Record<string, unknown> | null = null;
  let resumedObserved: Record<string, unknown> | null = null;
  try {
    template.version = original.version + 1;
    teachStep.prompt = `${original.prompt} Keep both sides equal at every step.`;

    const offer = await prepare(h, fam, { tutorSlug: "nova" });
    assert.equal(offer.body.status, "resume", "the saved session is offered, not replaced");
    assert.equal(offer.body.resume.sessionId, sessionId);

    const resumed = await prepare(h, fam, { tutorSlug: "nova", resumeSessionId: sessionId });
    assert.equal(resumed.body.status, "ready", resumed.raw.slice(0, 300));
    assert.equal(resumed.body.sessionId, sessionId);
    assert.equal(resumed.body.contentVersion, getBefore.body.contentVersion, "the resumed content version is the served one");
    assert.deepEqual(resumed.body.contentStatus, { serving: true, quarantined: false });
    const after = await storedShell(h, sessionId);
    assert.equal(after.lessonVersion, original.version, "the session keeps the lesson version it was served");
    assert.deepEqual(after.servedContentPin, pinBefore, "the served-content pin is unchanged");
    assert.equal(after.lesson.steps.find((s: any) => s.id === "ba3").prompt, teachBefore, "the stored lesson text is the served text");
    assert.equal(after.state.stepIndex, served.lesson.steps.findIndex((s: any) => s.id === "ba4"), "resume lands on the saved step");
    assert.equal(resumed.body.lesson.steps.find((s: any) => s.id === "ba3").prompt, teachBefore, "the client receives the served text, not the newer text");
    resumedObserved = { contentVersion: resumed.body.contentVersion, lessonVersion: after.lessonVersion, pin: after.servedContentPin, stepIndex: after.state.stepIndex };

    // A later session (another learner, same cell) is served the newer version.
    const other = await seedFamily(h, { grade: "6", label: "k127-replay" });
    const next = await prepare(h, other, { tutorSlug: "nova" });
    assert.equal(next.body.status, "ready", next.raw.slice(0, 300));
    const nextShell = await storedShell(h, next.body.sessionId);
    assert.equal(nextShell.templateId, TEMPLATE_ID);
    assert.equal(nextShell.lessonVersion, original.version + 1, "a later session uses the newer version");
    assert.equal(nextShell.servedContentPin.lessonVersion, original.version + 1);
    assert.notEqual(nextShell.servedContentPin.lessonDigest, pinBefore.lessonDigest, "its pinned digest is the newer content's");
    assert.notEqual(nextShell.lesson.steps.find((s: any) => s.id === "ba3").prompt, teachBefore);
    const nextGet = await call(h, other.parentToken, "GET", `/api/learning/lesson-shell/${next.body.sessionId}`);
    assert.notEqual(nextGet.body.contentVersion, getBefore.body.contentVersion);
    later = { contentVersion: nextGet.body.contentVersion, lessonVersion: nextShell.lessonVersion, pin: nextShell.servedContentPin };
  } finally {
    template.version = original.version;
    teachStep.prompt = original.prompt;
  }
  writeReceipt("case6-pause-resume-content-version", "learning-svc", TEST_FILE, {
    templateId: TEMPLATE_ID,
    served: { contentVersion: getBefore.body.contentVersion, lessonVersion: served.lessonVersion, pin: pinBefore },
    registryMovedTo: { lessonVersion: original.version + 1, note: "synthetic in-process newer version of the registered template (one teach line changed)" },
    resumedSession: resumedObserved,
    laterSession: later,
  });
});

test("a stale retry cannot overwrite newer evidence: replay is verbatim, key reuse is a typed 409, a late answer on a resolved step writes nothing", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-replay" });
  const prep = await prepare(h, fam, { tutorSlug: "nova" });
  const sessionId = prep.body.sessionId as string;
  await runCorrect(h, fam, sessionId, "ba4");
  let shell = await storedShell(h, sessionId);
  const stepA = shell.lesson.steps[shell.state.stepIndex];
  assert.equal(stepA.id, "ba4");

  const first = await answerStep(h, fam, sessionId, stepA, correctAnswerFor(stepA), { clientEventId: "k127-key-a" });
  assert.equal(first.status, 200, first.raw.slice(0, 300));
  assert.equal(first.body.result, "correct");
  assert.equal(first.body.replayed, false);
  shell = await storedShell(h, sessionId);
  const stepB = shell.lesson.steps[shell.state.stepIndex];
  const second = await answerStep(h, fam, sessionId, stepB, correctAnswerFor(stepB), { clientEventId: "k127-key-b" });
  assert.equal(second.status, 200, second.raw.slice(0, 300));
  const stateAfterNewer = (await storedShell(h, sessionId)).state;
  const eventsAfterNewer = (await shellEvents(h, sessionId)).length;

  // 1. The same key again (a lost response retried late): the stored verdict, nothing new.
  const replay = await answerStep(h, fam, sessionId, stepA, correctAnswerFor(stepA), { clientEventId: "k127-key-a" });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, first.body.result);
  assert.deepEqual(replay.body.receipt, first.body.receipt, "the replay cites the same verdict receipt");

  // 2. The same key with DIFFERENT input is refused, typed.
  const reused = await answerStep(h, fam, sessionId, stepA, wrongAnswerFor(stepA), { clientEventId: "k127-key-a" });
  assert.equal(reused.status, 409);
  assert.equal(reused.body.error, "idempotency_key_reused");

  // 3. A NEW key carrying a wrong answer for the already-resolved step: the
  //    stored outcome is returned; the newer evidence is not touched.
  const late = await answerStep(h, fam, sessionId, stepA, wrongAnswerFor(stepA), { clientEventId: "k127-key-late" });
  assert.equal(late.status, 200, late.raw.slice(0, 300));
  assert.equal(late.body.result, "correct", "the resolved step answers with its stored outcome, not a re-score");

  const stateAfter = (await storedShell(h, sessionId)).state;
  assert.equal(stateAfter.stepIndex, stateAfterNewer.stepIndex, "the cursor did not move back");
  assert.deepEqual(stateAfter.outcomes, stateAfterNewer.outcomes, "no outcome was added, removed or changed");
  assert.equal(stateAfter.masteryEst, stateAfterNewer.masteryEst, "no credit moved");
  const events = await shellEvents(h, sessionId);
  assert.equal(events.length, eventsAfterNewer, "no event row was written by the replay, the refused reuse or the late answer");
  assert.equal(events.filter((e: any) => e.eventType === "response_submitted" && e.stepId === "ba4").length, 1, "exactly one attempt row for the step");
  assert.equal(events.filter((e: any) => String(e.clientEventId).startsWith("k127-key-late")).length, 0);
  writeReceipt("case6-stale-retry-cannot-overwrite", "learning-svc", TEST_FILE, {
    step: "ba4",
    first: { result: first.body.result, replayed: first.body.replayed },
    newerStepAnswered: stepB.id,
    sameKeyReplay: { http: replay.status, replayed: replay.body.replayed, result: replay.body.result },
    sameKeyDifferentInput: { http: reused.status, error: reused.body.error },
    lateNewKeyOnResolvedStep: { http: late.status, result: late.body.result },
    durable: { outcomesUnchanged: true, attemptRowsForStep: 1, eventRowsAdded: 0 },
  });
});

test("a newer assignment revision: the stale version is a typed 409; the in-flight session is offered for resume; a fresh start binds the new revision", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-replay" });
  const teacher = await seedTeacher(h, fam);
  const objective = { standardCode: "6.EE.B.5", skillIds: ["ccss-math.6.EE.B.5"], objectiveText: "Solve one-variable equations", targetGrade: "6" };
  const created = await call(h, teacher.teacherToken, "POST", "/api/learning/assignments", { title: "Equations", subject: "Math", learnerIds: [fam.learnerId], objectiveSnapshot: objective });
  assert.equal(created.status, 201, created.raw.slice(0, 300));
  const start = (version: number, extra: Record<string, unknown> = {}) =>
    prepare(h, fam, { tutorSlug: "nova", entrySource: "teacher_assigned", assignmentId: created.body.id, assignmentVersion: version, ...extra });

  const v1 = await start(1);
  assert.equal(v1.body.status, "ready", v1.raw.slice(0, 300));
  assert.equal(v1.body.entry.assignmentVersion, 1);
  await runCorrect(h, fam, v1.body.sessionId, "ba4");

  const patched = await call(h, teacher.teacherToken, "PATCH", `/api/learning/assignments/${created.body.id}`, {
    objectiveSnapshot: { ...objective, objectiveText: "Solve one-variable equations (revised wording)" },
    changeReason: "clarified wording",
  });
  assert.equal(patched.status, 200, patched.raw.slice(0, 300));
  assert.equal(patched.body.version, 2);

  const stale = await start(1);
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, "assignment_changed");
  assert.equal(stale.body.currentVersion, 2, "the refusal tells the client which revision is current");

  const current = await start(2);
  assert.equal(current.body.status, "resume", "the in-flight session is offered, not silently replaced");
  assert.equal(current.body.resume.sessionId, v1.body.sessionId);
  assert.equal(current.body.resume.assignmentVersion, 1, "D-14: resume offer reports the saved session's assignment revision");
  const inFlight = await storedShell(h, v1.body.sessionId);
  assert.equal(inFlight.entry.assignmentVersion, 1, "the saved session stays bound to the revision it was started under");
  assert.equal(inFlight.state.stepIndex, inFlight.lesson.steps.findIndex((s: any) => s.id === "ba4"), "its progress is intact");

  const fresh = await start(2, { startFresh: true });
  assert.equal(fresh.body.status, "ready", fresh.raw.slice(0, 300));
  assert.notEqual(fresh.body.sessionId, v1.body.sessionId);
  assert.equal(fresh.body.entry.assignmentVersion, 2);
  assert.equal(fresh.body.entry.objective.objectiveText, "Solve one-variable equations (revised wording)");
  assert.equal((await sessionRow(h, v1.body.sessionId)).status, "ABANDONED", "the older session is archived, never overwritten");

  const withdrawn = await call(h, teacher.teacherToken, "POST", `/api/learning/assignments/${created.body.id}/withdraw`, {});
  assert.ok(withdrawn.status < 300, withdrawn.raw.slice(0, 200));
  const afterWithdraw = await start(2);
  assert.equal(afterWithdraw.status, 409);
  assert.equal(afterWithdraw.body.code, "assignment_withdrawn");
  writeReceipt("case6-assignment-revision-recovery", "learning-svc", TEST_FILE, {
    startUnderRevision1: { status: v1.body.status, entryVersion: v1.body.entry.assignmentVersion },
    staleStartAfterRevision2: { http: stale.status, code: stale.body.code, currentVersion: stale.body.currentVersion },
    startUnderRevision2: { status: current.body.status, offersSessionBoundToRevision: inFlight.entry.assignmentVersion, resumeAssignmentVersion: current.body.resume?.assignmentVersion ?? null },
    freshStartUnderRevision2: { status: fresh.body.status, entryVersion: fresh.body.entry.assignmentVersion, olderSessionStatus: "ABANDONED" },
    afterWithdraw: { http: afterWithdraw.status, code: afterWithdraw.body.code },
  });
});

test("a permission change mid-session: withdrawn consent blocks resume, /answer, and /complete (work kept); restored consent resumes the same step; an unrelated adult gets 404", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "6", label: "k127-replay" });
  await approveRevision(h, fam);
  const prep = await prepare(h, fam, { tutorSlug: "nova" });
  const sessionId = prep.body.sessionId as string;
  await runCorrect(h, fam, sessionId, "ba4");
  await call(h, fam.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/pause`, {});
  const saved = await storedShell(h, sessionId);

  const [consent] = await h.db
    .insert(h.dbm.consents)
    .values({ tenantId: fam.tenantId, subjectId: fam.learnerId, consentType: "child_data_collection", granted: false } as any)
    .returning();
  const sessionsBefore = await sessionCount(h, fam.learnerId);
  const blocked = await prepare(h, fam, { tutorSlug: "nova", resumeSessionId: sessionId });
  assert.equal(blocked.body.status, "missing_brain");
  assert.equal(blocked.body.stateContext.reason, "consent_withdrawn");
  assert.equal(blocked.body.sessionId, undefined, "no session is served");
  assert.equal(await sessionCount(h, fam.learnerId), sessionsBefore, "no new session is created");
  const whileBlocked = await storedShell(h, sessionId);
  assert.deepEqual(whileBlocked.state.outcomes, saved.state.outcomes, "the saved work is untouched");
  assert.equal(whileBlocked.state.stepIndex, saved.state.stepIndex);

  // D-9 fixed: both /answer and /complete re-check authority and refuse with 409 authority_withdrawn while consent is withdrawn.
  const cur = whileBlocked.lesson.steps[whileBlocked.state.stepIndex];
  const answeredWhileWithdrawn = await answerStep(h, fam, sessionId, cur, correctAnswerFor(cur));
  assert.equal(answeredWhileWithdrawn.status, 409, "D-9: /answer is gated on withdrawn authority");
  assert.equal(answeredWhileWithdrawn.body.code, "authority_withdrawn");
  const completedWhileWithdrawn = await complete(h, fam, sessionId);
  assert.equal(completedWhileWithdrawn.status, 409, "D-9: /complete is gated on withdrawn authority");
  assert.equal(completedWhileWithdrawn.body.code, "authority_withdrawn");
  const afterBlockedCalls = await storedShell(h, sessionId);
  assert.deepEqual(afterBlockedCalls.state.outcomes, saved.state.outcomes, "the saved outcomes stay untouched after blocked /answer and /complete");
  assert.equal(afterBlockedCalls.state.stepIndex, saved.state.stepIndex, "stepIndex stays untouched after blocked /answer and /complete");

  await h.db.delete(h.dbm.consents).where(h.orm.eq(h.dbm.consents.id, consent.id));
  const resumed = await prepare(h, fam, { tutorSlug: "nova", resumeSessionId: sessionId });
  assert.equal(resumed.body.status, "ready", resumed.raw.slice(0, 300));
  assert.equal(resumed.body.sessionId, sessionId, "the SAME session resumes");
  assert.equal(resumed.body.reconciliation.profileRevisionChanged, false);
  assert.equal(resumed.body.stepIndex, (await storedShell(h, sessionId)).state.stepIndex);

  const stranger = await seedFamily(h, { grade: "6", label: "k127-replay" });
  const foreign = await call(h, stranger.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
  assert.equal(foreign.status, 404, "an adult with no relationship to the learner cannot see or resume the session");
  const foreignAnswer = await call(h, stranger.parentToken, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: cur.id, response: correctAnswerFor(cur), hintsUsed: 0, inputMode: "tap", clientEventId: "k127-foreign" });
  assert.ok(foreignAnswer.status === 403 || foreignAnswer.status === 404, `a stranger's answer is refused (got ${foreignAnswer.status})`);
  writeReceipt("case6-permission-change-recovery", "learning-svc", TEST_FILE, {
    consentWithdrawn: {
      resume: { status: blocked.body.status, stateContext: blocked.body.stateContext, newSessions: 0 },
      savedWorkUntouched: true,
      answerOnOpenSession: { http: answeredWhileWithdrawn.status, code: answeredWhileWithdrawn.body.code },
      completeOnOpenSession: { http: completedWhileWithdrawn.status, code: completedWhileWithdrawn.body.code },
    },
    consentRestored: { status: resumed.body.status, sameSession: true, reconciliation: resumed.body.reconciliation },
    unrelatedAdult: { prepare: foreign.status, answer: foreignAnswer.status },
  });
});
