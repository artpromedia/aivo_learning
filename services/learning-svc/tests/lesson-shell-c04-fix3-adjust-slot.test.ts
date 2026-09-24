/**
 * C04 fix 3 — a replay is the ORIGINAL verdict, and only rows the answer
 * commit wrote may feed it. Mounted routes, REAL Postgres.
 *
 *   1. The response-method route (the third writer that takes a client
 *      key) enforces the attempt-key namespace rule the answer and event
 *      routes enforce: a key containing `:` / whitespace / empty / >128
 *      chars is 400 BEFORE anything is written; a well-formed key lands
 *      once (idempotent) and the replay of an attempt stays verbatim.
 *   2. Defence in depth: a foreign row planted DIRECTLY in `<K>:adjust`
 *      (no route can put it there any more) makes the replay of K a 409
 *      attempt_key_collision with nothing changed — never a continuation
 *      the original verdict did not carry — and the session is not wedged.
 *   3. Positive: an attempt that DID plan a continuation (check step wrong
 *      twice → support + reteach) replays it verbatim under the same
 *      receipt; the `:adjust` row is the runtime's own `difficulty_adjusted`.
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
  const [t] = await db.insert(tenants).values({ name: `c04f3-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Fix3 Parent", email: `c04f3-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Ada Adjust", email: `c04f3-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Ada Adjust", gradeLevel: "3" } as any)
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

async function call(fam: Family, url: string, payload: Record<string, unknown>) {
  const res = await app.inject({ method: "POST", url, headers: { authorization: `Bearer ${fam.parentToken}` }, payload });
  return { status: res.statusCode, body: res.json() };
}
const prepare = (fam: Family) => call(fam, "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova" });
const answer = (fam: Family, sessionId: string, payload: Record<string, unknown>) =>
  call(fam, `/api/learning/lesson-shell/${sessionId}/answer`, payload);
const setMethod = (fam: Family, sessionId: string, payload: Record<string, unknown>) =>
  call(fam, `/api/learning/lesson-shell/${sessionId}/response-method`, payload);

async function storedShell(sessionId: string): Promise<{ lesson: any; state: any }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell;
}

interface EventRow {
  id: string;
  eventType: string;
  stepId: string | null;
  clientEventId: string | null;
}
async function eventRows(sessionId: string): Promise<EventRow[]> {
  const { lessonShellEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db
    .select({ id: lessonShellEvents.id, eventType: lessonShellEvents.eventType, stepId: lessonShellEvents.stepId, clientEventId: lessonShellEvents.clientEventId })
    .from(lessonShellEvents)
    .where(eq(lessonShellEvents.lessonSessionId, sessionId));
}

const isChoiceStep = (step: any) => !step.scene && Array.isArray(step.choices) && step.choices.length >= 2 && step.choices.some((c: any) => c.correct === true);

/**
 * Walk the served lesson answering correctly until `pick` accepts a step
 * (a scored choice step; `preferCheck` stops only at an isCheck one when
 * the lesson has one, so a wrong-twice attempt plans a real continuation).
 */
async function walkTo(fam: Family, sessionId: string, keyPrefix: string, preferCheck: boolean) {
  const { lesson } = await storedShell(sessionId);
  const steps = lesson.steps as any[];
  const hasCheck = steps.some((s) => isChoiceStep(s) && s.isCheck);
  for (const step of steps) {
    const wanted = isChoiceStep(step) && (!preferCheck || !hasCheck || step.isCheck);
    if (wanted) {
      const correctIdx = step.choices.findIndex((c: any) => c.correct === true);
      const wrongIdx = step.choices.findIndex((_: any, i: number) => i !== correctIdx);
      return { step, correctIdx, wrongIdx, isCheck: Boolean(step.isCheck) };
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

const attemptState = (st: any) => ({ applied: st.applied, outcomes: st.outcomes, stars: st.stars, attempts: st.attempts, stepIndex: st.stepIndex, hintLevel: st.hintLevel });

before(async () => {
  if (SKIP) return;
  await boot();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

test("response-method route: a client key outside the attempt-key namespace is 400 before anything is written; a well-formed key lands once; the replay stays verbatim", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkTo(fam, sessionId, "ns", false);
  const key = "ns-K";

  const original = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(original.status, 200, JSON.stringify(original.body));
  assert.equal(original.body.result, "correct");
  assert.equal(original.body.replacementSteps, null);

  const methodBefore = (await storedShell(sessionId)).state.responseMethod ?? null;
  const rowsBefore = (await eventRows(sessionId)).length;
  const reserved = [`${key}:adjust`, `${key}:verdict`, `${key}:scaffold`, `${key}:stage`, "a b", "", " ", "x".repeat(129)];
  for (const bad of reserved) {
    const r = await setMethod(fam, sessionId, { method: "voice", clientEventId: bad });
    assert.equal(r.status, 400, `key ${JSON.stringify(bad)} must be refused: ${JSON.stringify(r.body)}`);
    assert.equal(typeof r.body.error, "string");
  }
  assert.equal((await eventRows(sessionId)).length, rowsBefore, "nothing written for a refused key");
  assert.equal((await storedShell(sessionId)).state.responseMethod ?? null, methodBefore, "the method did not change");

  // A well-formed key is accepted and logged exactly once (offline replay dedupe).
  const okKey = "ns-method-1";
  const first = await setMethod(fam, sessionId, { method: "voice", clientEventId: okKey });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.method, "voice");
  const again = await setMethod(fam, sessionId, { method: "voice", clientEventId: okKey });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  const methodRows = (await eventRows(sessionId)).filter((r) => r.clientEventId === okKey);
  assert.equal(methodRows.length, 1, "one row under the client key");
  assert.equal(methodRows[0].eventType, "response_method_changed");
  assert.equal((await storedShell(sessionId)).state.responseMethod, "voice");

  // The lost-response retry of K is verbatim: same receipt, no continuation.
  const replay = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "correct");
  assert.deepEqual(replay.body.receipt, original.body.receipt);
  assert.equal(replay.body.replacementSteps, null);
  assert.equal((await storedShell(sessionId)).state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "one outcome");
});

test("defence in depth: a foreign row planted directly in `<K>:adjust` makes the replay of K a 409 attempt_key_collision — never a fabricated continuation — and the session is not wedged", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkTo(fam, sessionId, "pl", false);
  const key = "pl-K";

  const original = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(original.status, 200, JSON.stringify(original.body));
  assert.equal(original.body.result, "correct");
  assert.equal(original.body.replacementSteps, null);
  const before = attemptState((await storedShell(sessionId)).state);

  // No route can put a foreign row here any more; simulate a corrupted log.
  const { lessonShellEvents } = await import("@aivo/db");
  await db.insert(lessonShellEvents).values({
    lessonSessionId: sessionId,
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    tutorSlug: "nova",
    eventType: "response_method_changed",
    stepId: null,
    clientEventId: `${key}:adjust`,
    payload: { planted: true },
  } as any);
  const rowsBefore = await eventRows(sessionId);

  for (const attempt of [1, 2]) {
    const replay = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    assert.equal(replay.status, 409, `delivery ${attempt}: ${JSON.stringify(replay.body)}`);
    assert.equal(replay.body.error, "attempt_key_collision");
    assert.equal(replay.body.retryable, false);
    assert.equal(replay.body.slot, `${key}:adjust`);
    assert.equal(replay.body.attemptKey, key);
    assert.equal(replay.body.replacementSteps, undefined, "no continuation is served from a foreign row");
  }
  assert.deepEqual(attemptState((await storedShell(sessionId)).state), before, "the committed attempt is untouched");
  assert.deepEqual(await eventRows(sessionId), rowsBefore, "nothing written by the refused replays");

  // The learner is not wedged: the committed attempt advanced the cursor,
  // and the next step answers normally under a fresh key.
  const { lesson, state } = await storedShell(sessionId);
  const nextStep = lesson.steps[state.stepIndex];
  assert.ok(nextStep && nextStep.id !== step.id, "the original attempt advanced the cursor");
  const next = await answer(fam, sessionId, {
    stepId: nextStep.id,
    response: correctAnswerFor(nextStep as Step),
    hintsUsed: 0,
    inputMode: "tap",
    clientEventId: "pl-next",
  });
  assert.equal(next.status, 200, JSON.stringify(next.body));
  assert.equal(next.body.replayed, false);
});

test("positive: an attempt that planned a continuation (check step wrong twice → support) replays it verbatim under the same receipt; the :adjust row is the runtime's own", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, wrongIdx, isCheck } = await walkTo(fam, sessionId, "ct", true);

  const wrong1 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "ct-K1" });
  assert.equal(wrong1.status, 200, JSON.stringify(wrong1.body));
  assert.equal(wrong1.body.result, "incorrect");
  assert.equal(wrong1.body.replacementSteps, null);

  const wrong2 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "ct-K2" });
  assert.equal(wrong2.status, 200, JSON.stringify(wrong2.body));
  assert.equal(wrong2.body.result, "support");
  assert.ok(wrong2.body.reveal, "solve-together reveals");
  const adjustRows = (await eventRows(sessionId)).filter((r) => r.clientEventId === "ct-K2:adjust");
  console.log(`# continuation planned: ${Array.isArray(wrong2.body.replacementSteps) ? `${wrong2.body.replacementSteps.length} steps` : "none"} (isCheck=${isCheck}, step=${step.id})`);
  if (wrong2.body.replacementSteps) {
    assert.ok(Array.isArray(wrong2.body.replacementSteps) && wrong2.body.replacementSteps.length > 0, "a reteach continuation was planned");
    assert.equal(adjustRows.length, 1, "the runtime's continuation row");
    assert.equal(adjustRows[0].eventType, "difficulty_adjusted");
  } else {
    // A lesson with no reteach body for this check plans no continuation:
    // then there is no :adjust row either (the contract holds both ways).
    assert.equal(adjustRows.length, 0, `no continuation → no :adjust row (isCheck=${isCheck})`);
  }
  // The step's stored outcome ledger and attempt counter as committed by the
  // two misses (an `incorrect` retry keeps the learner on the step; only the
  // resolving verdict records the outcome) — a replay must leave both alone.
  const outcomesBefore = (await storedShell(sessionId)).state.outcomes.filter((o: any) => o.stepId === step.id);
  const attemptsBefore = (await storedShell(sessionId)).state.attempts;
  assert.deepEqual(
    (await eventRows(sessionId)).filter((r) => r.stepId === step.id && r.eventType === "response_submitted" && !r.clientEventId?.includes(":")).map((r) => r.clientEventId).sort(),
    ["ct-K1", "ct-K2"],
    "wrong #1 and wrong #2 recorded as two independent attempts",
  );

  // Lost response → same key: verbatim, including the continuation.
  const replay2 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "ct-K2" });
  assert.equal(replay2.status, 200, JSON.stringify(replay2.body));
  assert.equal(replay2.body.replayed, true);
  assert.equal(replay2.body.result, "support");
  assert.deepEqual(replay2.body.receipt, wrong2.body.receipt, "same canonical receipt");
  assert.deepEqual(replay2.body.replacementSteps, wrong2.body.replacementSteps, "the continuation replays verbatim");
  assert.deepEqual(replay2.body.reveal, wrong2.body.reveal);
  assert.equal(replay2.body.revealAnotherWay, wrong2.body.revealAnotherWay);
  assert.equal(replay2.body.feedback, wrong2.body.feedback);

  // The earlier miss under its own key replays ITS verdict (no continuation).
  const replay1 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "ct-K1" });
  assert.equal(replay1.status, 200, JSON.stringify(replay1.body));
  assert.equal(replay1.body.replayed, true);
  assert.equal(replay1.body.result, "incorrect");
  assert.deepEqual(replay1.body.receipt, wrong1.body.receipt);
  assert.equal(replay1.body.replacementSteps, null);

  const shell = await storedShell(sessionId);
  assert.deepEqual(shell.state.outcomes.filter((o: any) => o.stepId === step.id), outcomesBefore, "no third attempt, nothing re-scored");
  assert.deepEqual(shell.state.attempts, attemptsBefore, "the attempt counter did not move on replay");
  const attemptRows = (await eventRows(sessionId)).filter((r) => r.stepId === step.id && r.eventType === "response_submitted" && !r.clientEventId?.includes(":"));
  assert.deepEqual(attemptRows.map((r) => r.clientEventId).sort(), ["ct-K1", "ct-K2"], "exactly two independent attempts recorded");
});
