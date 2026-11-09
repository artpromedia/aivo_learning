/**
 * C04 verifier probes (round 1) — the durable answer commit against the
 * OTHER writers of the same session row, on a REAL Postgres.
 *
 *   1. The answer commit locks the session row (SELECT … FOR UPDATE) so two
 *      answers serialize — but the support-event route (hint_requested,
 *      break_started, …) still does an UNLOCKED read-modify-write of the
 *      whole `session_data`. If its read lands before an answer commits and
 *      its write after, the committed attempt's STATE is overwritten while
 *      the attempt row + verdict receipt survive: the receipt names a
 *      verdict the state no longer knows, the cursor is back on the step,
 *      and the next answer records a SECOND independent attempt. The
 *      contract says one attempt, one receipt, state and receipt agree.
 *      (Realistic: the client's durable event outbox flushes hint/break
 *      events asynchronously — on reconnect, on an interval — while the
 *      learner answers.)
 *   2. An attempt key that already names an ENGAGEMENT event row (a
 *      hint_requested posted under that key) is not a committed attempt.
 *      The replay lookup must treat it as a client-defect refusal (4xx,
 *      never `retryable: true`), like the sibling-row collision fix 1
 *      handles in `recordShellEventStrict`.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";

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
  const [t] = await db.insert(tenants).values({ name: `c04cw-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Probe Parent", email: `c04cw-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Cal Concurrent", email: `c04cw-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Cal Concurrent", gradeLevel: "3" } as any)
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

async function prepare(fam: Family) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova" },
  });
  return { status: res.statusCode, body: res.json() };
}

async function answer(fam: Family, sessionId: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/answer`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

async function event(fam: Family, sessionId: string, payload: Record<string, unknown>) {
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${sessionId}/event`,
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload,
  });
  return { status: res.statusCode, body: res.json() };
}

async function storedShell(sessionId: string): Promise<{ lesson: any; state: any }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell;
}

async function eventRows(sessionId: string): Promise<Array<{ id: string; eventType: string; stepId: string | null; clientEventId: string | null; payload: any }>> {
  const { lessonShellEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db
    .select({
      id: lessonShellEvents.id,
      eventType: lessonShellEvents.eventType,
      stepId: lessonShellEvents.stepId,
      clientEventId: lessonShellEvents.clientEventId,
      payload: lessonShellEvents.payload,
    })
    .from(lessonShellEvents)
    .where(eq(lessonShellEvents.lessonSessionId, sessionId));
}

async function walkToScoredChoice(fam: Family, sessionId: string, keyPrefix: string): Promise<{ step: any; correctIdx: number; wrongIdx: number }> {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps as any[]) {
    const correctIdx = (step.choices ?? []).findIndex((c: any) => c.correct === true);
    const scored = !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2;
    if (scored) {
      const wrongIdx = step.choices.findIndex((_: any, i: number) => i !== correctIdx);
      return { step, correctIdx, wrongIdx };
    }
    const r = await answer(fam, sessionId, {
      stepId: step.id,
      response: correctAnswerFor(step as Step),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `${keyPrefix}-walk-${step.id}`,
    });
    assert.equal(r.status, 200, `walk ${step.id}: ${JSON.stringify(r.body)}`);
  }
  assert.fail("no scored choice step in the served lesson");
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

test("a support event that reads the session before an answer commits and writes after it must not erase the committed attempt (state and receipt stay one record)", { skip: SKIP }, async () => {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "lu");
  const before = await storedShell(sessionId);
  assert.equal(before.lesson.steps[before.state.stepIndex].id, step.id);

  // A third party holds the session row lock (stands in for "an answer
  // commit already in flight"): the answer below queues on FOR UPDATE, the
  // support event's unlocked READ sees the pre-answer state, and its UPDATE
  // queues behind the answer. Release → answer commits → event write lands
  // on top of it with the state it read before the answer.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  const holder = db.transaction(async (tx: any) => {
    await tx.select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.id, sessionId)).for("update");
    await held;
  });
  await sleep(100);
  const answerP = answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "lu-c" });
  await sleep(200);
  const eventP = event(fam, sessionId, { eventType: "hint_requested", stepId: step.id, clientEventId: "lu-hint" });
  await sleep(200);
  release();
  await holder;
  const [a, e] = await Promise.all([answerP, eventP]);

  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.result, "correct");
  assert.ok(a.body.receipt?.receiptId, "the answer committed and returned its receipt");
  assert.equal(e.status, 200, JSON.stringify(e.body));

  const rows = await eventRows(sessionId);
  assert.equal(rows.filter((r) => r.clientEventId === "lu-c").length, 1, "the attempt row is durable");
  assert.equal(rows.filter((r) => r.clientEventId === "lu-c:verdict").length, 1, "the verdict receipt row is durable");

  const after = await storedShell(sessionId);
  const outcomes = after.state.outcomes.filter((o: any) => o.stepId === step.id);

  // Downstream evidence, gathered BEFORE the contract assertions so a
  // failure explains its consequence: (i) the client that got the 200
  // moves on and answers the NEXT step; (ii) a same-key retry of the
  // committed attempt; (iii) after a reload the learner re-answers this step
  // under a NEW key — under the contract that is a replay, never a second
  // independent attempt.
  const nextStep = after.lesson.steps[before.state.stepIndex + 1];
  const onward = await answer(fam, sessionId, { stepId: nextStep.id, response: correctAnswerFor(nextStep as Step), hintsUsed: 0, inputMode: "tap", clientEventId: "lu-next" });
  const sameKey = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "lu-c" });
  const again = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "lu-c2" });
  const attempts = (await eventRows(sessionId)).filter((r) => r.stepId === step.id && r.eventType === "response_submitted" && !r.clientEventId?.endsWith(":verdict"));
  const verdicts = (await eventRows(sessionId)).filter((r) => r.stepId === step.id && r.clientEventId?.endsWith(":verdict"));
  const evidence =
    `applied[${step.id}]=${JSON.stringify(after.state.applied[step.id])}, outcomes for the step=${outcomes.length}, ` +
    `stepIndex=${after.state.stepIndex} (was ${before.state.stepIndex}, should have advanced), stars=${after.state.stars} (answer said ${a.body.stars}) ` +
    `— while attempt row + verdict receipt ${a.body.receipt.receiptId} survive; then: next-step answer → ${onward.status} ${JSON.stringify(onward.body.error ?? onward.body.result)}, ` +
    `same-key retry → ${sameKey.status} result=${sameKey.body.result} replayed=${sameKey.body.replayed}, ` +
    `new key on the step → ${again.status} replayed=${again.body.replayed} receipt=${again.body.receipt?.receiptId}; ` +
    `independent attempt rows=${attempts.length}, verdict receipts=${verdicts.length}`;

  assert.equal(after.state.applied[step.id], "lu-c", `the committed attempt's STATE was overwritten by the concurrent support event: ${evidence}`);
  assert.equal(outcomes.length, 1, `exactly one outcome for the step: ${evidence}`);
  assert.equal(after.state.stars, a.body.stars, "the credit the answer reported is the credit the state holds");
  assert.equal(onward.status, 200, `the client that received the verdict can continue: ${evidence}`);
  assert.equal(sameKey.body.replayed, true);
  assert.equal(again.body.replayed, true, `the step was already committed: replay, not a second attempt: ${evidence}`);
  assert.equal(attempts.length, 1, `only one independent attempt is recorded: ${evidence}`);
  assert.equal(verdicts.length, 1, `one verdict receipt per attempt: ${evidence}`);
});

test("an attempt key that already names an engagement event row is refused as a client defect (4xx), never a retryable 500 no retry can satisfy", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "ek");
  const before = await storedShell(sessionId);

  const hint = await event(fam, sessionId, { eventType: "hint_requested", stepId: step.id, clientEventId: "eng-key" });
  assert.equal(hint.status, 200, JSON.stringify(hint.body));
  assert.ok((await eventRows(sessionId)).some((r) => r.clientEventId === "eng-key" && r.eventType === "hint_requested"));

  const collided = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "eng-key" });
  assert.ok(
    collided.status === 400 || collided.status === 409,
    `a key that names a non-attempt row is a client defect (400/409), got ${collided.status} ${JSON.stringify(collided.body)}`,
  );
  assert.notEqual(collided.body.retryable, true, "no retry of this key can ever land; do not promise one");
  const shell = await storedShell(sessionId);
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 0, "nothing scored");
  assert.equal(shell.state.stars, before.state.stars);
  // Same key, same refusal (deterministic), and a fresh key lands.
  const again = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "eng-key" });
  assert.equal(again.status, collided.status);
  const fresh = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "eng-key2" });
  assert.equal(fresh.status, 200, JSON.stringify(fresh.body));
  assert.equal(fresh.body.replayed, false);
  assert.ok(fresh.body.receipt?.receiptId);
});
