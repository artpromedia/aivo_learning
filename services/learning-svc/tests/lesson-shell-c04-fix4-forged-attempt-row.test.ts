/**
 * C04 fix 4 (learning-svc) — defence in depth behind the wire refusal of
 * runtime-owned event types: a `response_submitted` row under an attempt
 * key that the RUNTIME did not write (no server `inputDigest`, and the
 * state does not name the key as applied) is never a committed attempt.
 * The answer route refuses the key as a namespace collision (409
 * attempt_key_collision, retryable: false) — never a "repaired" verdict
 * from the row's client-controlled `payload.result`, never a retryable 500
 * no retry can satisfy — and a fresh key then commits the honest verdict.
 * A genuine pre-C04 attempt row (state names the key, digest absent) still
 * replays with its receipt repaired from the server-owned stored outcome.
 *
 * The rows are planted DIRECTLY in `lesson_shell_events` (the `/event`
 * route now refuses these types at the wire — verify-3 probe), i.e. this is
 * the path a pre-fix row, or a direct write, would take.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, ANSWER_KEY_COLLISION, type Step } from "@aivo/lesson-shell";
import { answerInputDigest } from "../src/lib/lesson-shell-answer-persistence.js";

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
  const [t] = await db.insert(tenants).values({ name: `c04f4-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Fix4 Parent", email: `c04f4-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Fen Fixed", email: `c04f4-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Fen Fixed", gradeLevel: "3" } as any)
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

async function sessionRow(sessionId: string): Promise<any> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return row;
}
async function storedShell(sessionId: string): Promise<{ lesson: any; state: any }> {
  return ((await sessionRow(sessionId)).sessionData as any).lessonShell;
}

interface Row {
  id: string;
  eventType: string;
  stepId: string | null;
  clientEventId: string | null;
  payload: any;
}
async function eventRows(sessionId: string): Promise<Row[]> {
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

/** Plant a row the runtime did not write (what a pre-fix `/event` post, or a direct write, leaves behind). */
async function plantRow(fam: Family, sessionId: string, args: { eventType: string; stepId: string; clientEventId: string; payload: Record<string, unknown> }) {
  const { lessonShellEvents } = await import("@aivo/db");
  const row = await sessionRow(sessionId);
  await db.insert(lessonShellEvents).values({
    lessonSessionId: sessionId,
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    tutorSlug: (row.sessionData as any).lessonShell.tutorSlug ?? "nova",
    eventType: args.eventType,
    stepId: args.stepId,
    clientEventId: args.clientEventId,
    payload: args.payload,
  });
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

test("a planted response_submitted row asserting 'correct' is a key collision (409, not retryable): no verdict is repaired from it, state untouched, and a fresh key then commits the honest verdict", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const { step, wrongIdx } = await walkToScoredChoice(fam, sessionId, "f4a");
  const before = await storedShell(sessionId);

  const K = "planted-K";
  await plantRow(fam, sessionId, { eventType: "response_submitted", stepId: step.id, clientEventId: K, payload: { result: "correct" } });
  const rowsBefore = await eventRows(sessionId);

  const wrong = { choiceIndex: wrongIdx };
  const r = await answer(fam, sessionId, { stepId: step.id, response: wrong, hintsUsed: 0, inputMode: "tap", clientEventId: K });
  const rowsAfter = await eventRows(sessionId);
  const after = await storedShell(sessionId);
  const evidence = `answer(${K}, wrong) → ${r.status} ${JSON.stringify(r.body)}; rows ${rowsBefore.length}→${rowsAfter.length}`;

  assert.equal(r.status, 409, evidence);
  assert.equal(r.body.error, ANSWER_KEY_COLLISION, evidence);
  assert.equal(r.body.retryable, false, evidence);
  assert.equal(r.body.attemptKey, K, evidence);
  assert.equal(rowsAfter.find((x) => x.clientEventId === `${K}:verdict`) ?? null, null, `a verdict was repaired from a planted row — ${evidence}`);
  assert.equal(rowsAfter.length, rowsBefore.length, `rows written on a refused key — ${evidence}`);
  assert.equal(after.state.applied[step.id], undefined, evidence);
  assert.equal(after.state.outcomes.filter((o: any) => o.stepId === step.id).length, 0, evidence);
  assert.equal(after.state.stars, before.state.stars, evidence);
  assert.equal(after.state.stepIndex, before.state.stepIndex, evidence);

  // The same refusal on every retry of K — never a 500 the client would keep retrying.
  const again = await answer(fam, sessionId, { stepId: step.id, response: wrong, hintsUsed: 0, inputMode: "tap", clientEventId: K });
  assert.equal(again.status, 409, JSON.stringify(again.body));
  assert.equal(again.body.error, ANSWER_KEY_COLLISION);

  // The client mints a fresh key (what the shipped hook does on this code) and the honest verdict lands.
  const K2 = "planted-K2";
  const fresh = await answer(fam, sessionId, { stepId: step.id, response: wrong, hintsUsed: 0, inputMode: "tap", clientEventId: K2 });
  assert.equal(fresh.status, 200, JSON.stringify(fresh.body));
  assert.equal(fresh.body.result, "incorrect");
  assert.equal(fresh.body.replayed, false);
  assert.equal(fresh.body.receipt?.eventType, "answer_incorrect");
  const finalRows = await eventRows(sessionId);
  const verdict2 = finalRows.find((x) => x.clientEventId === `${K2}:verdict`);
  assert.ok(verdict2 && verdict2.id === fresh.body.receipt.receiptId, "the receipt names the scored verdict row");
  assert.equal(verdict2!.payload?.inputDigest, answerInputDigest(step.id, wrong));
  assert.equal(typeof finalRows.find((x) => x.clientEventId === K2)?.payload?.inputDigest, "string", "the runtime's attempt row carries the server digest");
});

test("a planted response_submitted row WITHOUT payload.result is the same key collision (409), never a retryable 500 on every retry", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "f4b");
  const before = await storedShell(sessionId);

  const K = "planted-empty-K";
  await plantRow(fam, sessionId, { eventType: "response_submitted", stepId: step.id, clientEventId: K, payload: {} });
  const rowsBefore = await eventRows(sessionId);
  for (let i = 0; i < 2; i++) {
    const r = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: K });
    assert.equal(r.status, 409, `retry ${i}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error, ANSWER_KEY_COLLISION, `retry ${i}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.retryable, false);
  }
  const after = await storedShell(sessionId);
  assert.equal((await eventRows(sessionId)).length, rowsBefore.length);
  assert.equal(after.state.applied[step.id], undefined);
  assert.equal(after.state.stepIndex, before.state.stepIndex);
});

test("a genuine pre-C04 attempt row (state names the key, no digest, verdict row lost) still replays verbatim with its receipt repaired from the stored outcome", { skip: SKIP }, async () => {
  const { lessonShellEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId as string;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "f4c");

  const K = "legacy-K";
  const right = { choiceIndex: correctIdx };
  const original = await answer(fam, sessionId, { stepId: step.id, response: right, hintsUsed: 0, inputMode: "tap", clientEventId: K });
  assert.equal(original.status, 200, JSON.stringify(original.body));
  assert.equal(original.body.result, "correct");
  const committed = await storedShell(sessionId);
  assert.equal(committed.state.applied[step.id], K, "the state names the key");

  // Make the durable rows look like a pre-C04 best-effort commit: the
  // attempt row without the server digest, the verdict row lost.
  const attemptRow = (await eventRows(sessionId)).find((x) => x.clientEventId === K)!;
  const { inputDigest: _dropped, ...legacyPayload } = attemptRow.payload as Record<string, unknown>;
  await db.update(lessonShellEvents).set({ payload: legacyPayload }).where(eq(lessonShellEvents.id, attemptRow.id));
  await db.delete(lessonShellEvents).where(and(eq(lessonShellEvents.lessonSessionId, sessionId), eq(lessonShellEvents.clientEventId, `${K}:verdict`)));
  assert.equal((await eventRows(sessionId)).find((x) => x.clientEventId === `${K}:verdict`) ?? null, null);

  const replay = await answer(fam, sessionId, { stepId: step.id, response: right, hintsUsed: 0, inputMode: "tap", clientEventId: K });
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "correct");
  assert.equal(replay.body.receipt?.eventType, "answer_correct");
  const rows = await eventRows(sessionId);
  const repaired = rows.find((x) => x.clientEventId === `${K}:verdict`);
  assert.ok(repaired, "the verdict receipt row was repaired");
  assert.equal(repaired!.payload?.repaired, true);
  assert.equal(repaired!.payload?.inputDigest, answerInputDigest(step.id, right), "repaired from the server-owned stored outcome");
  assert.equal(replay.body.receipt.receiptId, repaired!.id);
  assert.equal(rows.filter((x) => x.clientEventId === K).length, 1, "one attempt row");
  const after = await storedShell(sessionId);
  assert.equal(after.state.stars, committed.state.stars, "a replay never re-scores");
  assert.equal(after.state.outcomes.length, committed.state.outcomes.length);

  // The reused key with DIFFERENT input is still refused against the stored outcome.
  const wrongIdx = step.choices.findIndex((_: any, i: number) => i !== correctIdx);
  const reused = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: K });
  assert.equal(reused.status, 409, JSON.stringify(reused.body));
  assert.equal(reused.body.error, "idempotency_key_reused");
});
