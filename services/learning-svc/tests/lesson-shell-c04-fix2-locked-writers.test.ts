/**
 * C04 fix 2 — every writer of `session_data.lessonShell` is serialized
 * against the durable answer commit (real Postgres, mounted routes).
 *
 * The verifier's round-1 probe (lesson-shell-c04-probe-concurrent-writers)
 * proved the support-EVENT route erased a committed attempt when its
 * unlocked read landed before the answer and its write after. This suite
 * covers the OTHER writers the fix moved under `withLockedShell`:
 *
 *   1. pause + response-method racing an in-flight answer commit: the
 *      committed attempt (state, credit, cursor) survives AND each writer's
 *      own effect lands; the saved session resumes on the advanced step and
 *      the learner can continue; one attempt row, one receipt.
 *   2. resume (prepare with resumeSessionId) racing a hint event: both
 *      effects survive whichever lands first.
 *   3. completion racing a hint event keeps the hint in the final state;
 *      a completion whose outcomes went stale while it was being built
 *      (an answer committed in between) is refused 409 session_changed
 *      (retryable) and the retry completes from the current state.
 *
 * Mechanism: a third transaction holds the session row lock so every
 * writer queues on `SELECT … FOR UPDATE` in arrival order; the unlocked
 * pre-reads of the later writers see the pre-answer state exactly as in
 * the field (an outbox flush while the learner answers).
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, RESPONSE_METHODS, type Step } from "@aivo/lesson-shell";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `c04lw-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Lock Parent", email: `c04lw-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Lou Locked", email: `c04lw-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Lou Locked", gradeLevel: "3" } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "3" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0.1, subjectThetas: { math: 0.1 } } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

async function call(fam: Family, method: "POST", url: string, payload: Record<string, unknown> = {}) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.parentToken}` }, payload });
  return { status: res.statusCode, body: res.json() };
}

const prepare = (fam: Family, body: Record<string, unknown> = {}) =>
  call(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", ...body });
const answer = (fam: Family, sessionId: string, payload: Record<string, unknown>) =>
  call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, payload);
const event = (fam: Family, sessionId: string, payload: Record<string, unknown>) =>
  call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/event`, payload);
const pause = (fam: Family, sessionId: string) => call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/pause`, {});
const setMethod = (fam: Family, sessionId: string, method: string) =>
  call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/response-method`, { method });
const complete = (fam: Family, sessionId: string) => call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/complete`, {});

async function storedRow(sessionId: string): Promise<{ status: string; shell: { lesson: any; state: any } }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return { status: row.status, shell: (row.sessionData as any).lessonShell };
}

async function eventRows(sessionId: string): Promise<Array<{ id: string; eventType: string; stepId: string | null; clientEventId: string | null }>> {
  const { lessonShellEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db
    .select({ id: lessonShellEvents.id, eventType: lessonShellEvents.eventType, stepId: lessonShellEvents.stepId, clientEventId: lessonShellEvents.clientEventId })
    .from(lessonShellEvents)
    .where(eq(lessonShellEvents.lessonSessionId, sessionId));
}

async function walkToScoredChoice(fam: Family, sessionId: string, keyPrefix: string): Promise<{ step: any; correctIdx: number }> {
  const { shell } = await storedRow(sessionId);
  // From the CURRENT cursor: steps already answered are never revisited.
  for (const step of (shell.lesson.steps as any[]).slice(shell.state.stepIndex)) {
    const correctIdx = (step.choices ?? []).findIndex((c: any) => c.correct === true);
    // A scored choice step WITH hint rungs (a hint_requested on it walks the
    // I'm-stuck ladder and bumps hintsUsed; a step without rungs only ticks).
    const scored =
      !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2 && (step.hints?.length ?? 0) > 0;
    if (scored) return { step, correctIdx };
    const r = await answer(fam, sessionId, { stepId: step.id, response: correctAnswerFor(step as Step), hintsUsed: 0, inputMode: "tap", clientEventId: `${keyPrefix}-walk-${step.id}` });
    assert.equal(r.status, 200, `walk ${step.id}: ${JSON.stringify(r.body)}`);
  }
  assert.fail("no scored choice step in the served lesson");
}

/** Hold the session row lock in a third transaction until `release()`. */
async function holdRowLock(sessionId: string): Promise<{ release: () => Promise<void> }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const holder = db.transaction(async (tx: any) => {
    await tx.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.id, sessionId)).for("update");
    await held;
  });
  await sleep(100);
  return {
    release: async () => {
      release();
      await holder;
    },
  };
}

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("pause and response-method that read before an answer commits and write after keep the committed attempt AND their own effect; the saved session resumes on the advanced step", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "pm");
  const before = await storedRow(sessionId);
  assert.equal(before.shell.lesson.steps[before.shell.state.stepIndex].id, step.id);
  const method = RESPONSE_METHODS.find((m) => m !== before.shell.state.responseMethod)!;

  const lock = await holdRowLock(sessionId);
  const answerP = answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "pm-c" });
  await sleep(200);
  const methodP = setMethod(fam, sessionId, method); // unlocked pre-read sees the pre-answer state
  await sleep(200);
  const pauseP = pause(fam, sessionId); // same
  await sleep(200);
  await lock.release();
  const [a, m, p] = await Promise.all([answerP, methodP, pauseP]);

  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.result, "correct");
  assert.ok(a.body.receipt?.receiptId);
  assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.equal(p.status, 200, JSON.stringify(p.body));

  const after = await storedRow(sessionId);
  const st = after.shell.state;
  const evidence = `applied[${step.id}]=${JSON.stringify(st.applied[step.id])} outcomes=${st.outcomes.filter((o: any) => o.stepId === step.id).length} stepIndex=${st.stepIndex} (was ${before.shell.state.stepIndex}) stars=${st.stars} (answer said ${a.body.stars}) paused=${st.paused} responseMethod=${st.responseMethod}`;
  // The committed attempt survives every concurrent writer …
  assert.equal(st.applied[step.id], "pm-c", `state forgot the committed attempt: ${evidence}`);
  assert.equal(st.outcomes.filter((o: any) => o.stepId === step.id).length, 1, evidence);
  assert.equal(st.stars, a.body.stars, evidence);
  assert.equal(st.stepIndex, before.shell.state.stepIndex + 1, `cursor did not advance: ${evidence}`);
  // … and each writer's own effect landed on top of it.
  assert.equal(st.responseMethod, method, `response method lost: ${evidence}`);
  assert.equal(st.paused, true, `pause lost: ${evidence}`);
  assert.ok(st.pausedAt, evidence);

  const rows = await eventRows(sessionId);
  assert.equal(rows.filter((r) => r.clientEventId === "pm-c").length, 1, "one attempt row");
  assert.equal(rows.filter((r) => r.clientEventId === "pm-c:verdict").length, 1, "one verdict receipt");

  // The saved session resumes on the ADVANCED step and the learner continues.
  const resumed = await prepare(fam, { resumeSessionId: sessionId });
  assert.equal(resumed.body.status, "ready", JSON.stringify(resumed.body));
  assert.equal(resumed.body.sessionId, sessionId);
  assert.equal(resumed.body.stepIndex, before.shell.state.stepIndex + 1);
  const resumedRow = await storedRow(sessionId);
  assert.equal(resumedRow.shell.state.paused, false);
  assert.equal(resumedRow.shell.state.responseMethod, method, "resume keeps the method chosen under the race");
  const nextStep = resumedRow.shell.lesson.steps[resumedRow.shell.state.stepIndex];
  const onward = await answer(fam, sessionId, { stepId: nextStep.id, response: correctAnswerFor(nextStep as Step), hintsUsed: 0, inputMode: "tap", clientEventId: "pm-next" });
  assert.equal(onward.status, 200, `the learner can continue: ${JSON.stringify(onward.body)}`);
  // A same-key retry of the raced attempt is a replay, never a second attempt.
  const replay = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "pm-c" });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.receipt.receiptId, a.body.receipt.receiptId);
  const attempts = (await eventRows(sessionId)).filter((r) => r.stepId === step.id && r.eventType === "response_submitted" && !r.clientEventId?.endsWith(":verdict"));
  assert.equal(attempts.length, 1, "only one independent attempt recorded for the raced step");
});

test("resume (prepare resumeSessionId) racing a hint event: both effects survive whichever lands first", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step } = await walkToScoredChoice(fam, sessionId, "rh");
  const paused = await pause(fam, sessionId);
  assert.equal(paused.status, 200);
  const before = await storedRow(sessionId);
  assert.equal(before.shell.state.paused, true);
  assert.equal(before.shell.state.hintsUsed, 0);

  const lock = await holdRowLock(sessionId);
  const resumeP = prepare(fam, { resumeSessionId: sessionId }); // its resume write queues on the lock
  await sleep(300);
  const hintP = event(fam, sessionId, { eventType: "hint_requested", stepId: step.id, clientEventId: "rh-hint" });
  await sleep(200);
  await lock.release();
  const [r, h] = await Promise.all([resumeP, hintP]);

  assert.equal(r.body.status, "ready", JSON.stringify(r.body));
  assert.equal(r.body.sessionId, sessionId);
  assert.equal(h.status, 200, JSON.stringify(h.body));
  assert.ok(h.body.support, "the hint ladder answered");

  const after = await storedRow(sessionId);
  const st = after.shell.state;
  const evidence = `paused=${st.paused} pausedAt=${st.pausedAt} hintsUsed=${st.hintsUsed} hintLevel=${st.hintLevel}`;
  assert.equal(st.paused, false, `the resume was lost: ${evidence}`);
  assert.equal(st.pausedAt, null, evidence);
  assert.equal(st.hintsUsed, 1, `the hint was lost: ${evidence}`);
  assert.ok(st.hintLevel >= 1, evidence);
  assert.equal(after.status, "IN_PROGRESS");
  // Everything answered on the walk is still applied.
  for (const s of before.shell.lesson.steps.slice(0, before.shell.state.stepIndex)) {
    assert.equal(st.applied[s.id], before.shell.state.applied[s.id]);
  }
});

test("completion racing a hint event keeps the hint in the final state; a completion whose outcomes went stale is refused 409 session_changed and the retry completes from current state", { skip: SKIP }, async () => {
  // A. hint lands while the completion is being built → final state has both.
  {
    const fam = await seedFamily();
    const prep = await prepare(fam);
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
    const sessionId = prep.body.sessionId;
    const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "ch");
    const a = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "ch-c" });
    assert.equal(a.status, 200, JSON.stringify(a.body));
    // Move on to the next step that has hint rungs (the hint below must walk the ladder).
    const { step: hintStep } = await walkToScoredChoice(fam, sessionId, "ch2");

    const lock = await holdRowLock(sessionId);
    const completeP = complete(fam, sessionId); // unlocked pre-reads, then its claim queues on the lock
    await sleep(400);
    const hintP = event(fam, sessionId, { eventType: "hint_requested", stepId: hintStep.id, clientEventId: "ch-hint" });
    await sleep(200);
    await lock.release();
    const [c, h] = await Promise.all([completeP, hintP]);

    assert.equal(c.status, 200, JSON.stringify(c.body));
    assert.equal(c.body.status, "COMPLETED");
    assert.equal(h.status, 200, JSON.stringify(h.body));
    const after = await storedRow(sessionId);
    assert.equal(after.status, "COMPLETED");
    assert.ok(after.shell.state.completedAt, "completion stamped");
    assert.equal(after.shell.state.hintsUsed, 1, "the hint that raced the completion is in the final state");
    assert.equal(after.shell.state.applied[step.id], "ch-c", "the committed attempt is in the final state");
    assert.equal(after.shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 1);
  }

  // B. an answer commits while the completion is being built → the claim is
  //    stale (its summary counted N outcomes, the state holds N+1): refused
  //    honestly, retryable; the retry completes from the current state.
  {
    const fam = await seedFamily();
    const prep = await prepare(fam);
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
    const sessionId = prep.body.sessionId;
    const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "cs");
    const before = await storedRow(sessionId);
    const outcomesBefore = before.shell.state.outcomes.length;

    const lock = await holdRowLock(sessionId);
    const answerP = answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "cs-c" });
    await sleep(300);
    const completeP = complete(fam, sessionId); // pre-reads N outcomes, claim queues behind the answer
    await sleep(400);
    await lock.release();
    const [a, c] = await Promise.all([answerP, completeP]);

    assert.equal(a.status, 200, JSON.stringify(a.body));
    assert.equal(a.body.result, "correct");
    assert.equal(c.status, 409, `stale completion must be refused, got ${c.status} ${JSON.stringify(c.body)}`);
    assert.equal(c.body.error, "session_changed");
    assert.equal(c.body.retryable, true);
    const mid = await storedRow(sessionId);
    assert.equal(mid.status, "IN_PROGRESS", "a refused completion claims nothing");
    assert.equal(mid.shell.state.completedAt ?? null, null);
    assert.equal(mid.shell.state.applied[step.id], "cs-c");
    assert.equal(mid.shell.state.outcomes.length, outcomesBefore + 1);

    const retry = await complete(fam, sessionId);
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    assert.equal(retry.body.status, "COMPLETED");
    const done = await storedRow(sessionId);
    assert.equal(done.status, "COMPLETED");
    assert.ok(done.shell.state.completedAt);
    assert.equal(done.shell.state.outcomes.length, outcomesBefore + 1, "the completed state holds the attempt that raced the first completion");
    assert.equal(done.shell.state.applied[step.id], "cs-c");
    // Idempotent: a further completion replays without touching the state.
    const again = await complete(fam, sessionId);
    assert.equal(again.status, 200);
    assert.equal(again.body.status, "COMPLETED");
    assert.deepEqual((await storedRow(sessionId)).shell.state, done.shell.state);
  }
});
