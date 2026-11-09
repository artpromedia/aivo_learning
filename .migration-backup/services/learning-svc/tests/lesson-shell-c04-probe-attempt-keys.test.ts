/**
 * C04 verifier probes — the attempt-key namespace and replay fidelity of the
 * mounted answer route on a REAL Postgres.
 *
 *   1. an attempt key that ends in a reserved sibling suffix (`:verdict`,
 *      `:scaffold`, `:stage`, `:adjust`) is NOT an attempt key: accepted, it
 *      pre-empts the (session, client_event_id) slot a LATER attempt's
 *      verdict/sibling row needs, so that attempt's receipt names a
 *      `response_submitted` row (which the tutor's resolver refuses) and its
 *      replay reports the wrong verdict. The route must refuse it (400).
 *   2. a key that collides with an EXISTING sibling row (`<key>:scaffold`)
 *      must be refused as a client defect, never answered with a
 *      `retryable: true` 500 that no retry can ever satisfy.
 *   3. two concurrent deliveries of one key with DIFFERENT inputs: exactly
 *      one commits, the other is refused (409), one attempt row.
 *   4. a late replay (the step was re-answered under another key since)
 *      returns the ORIGINAL verdict and receipt, never the later one.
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
  const [t] = await db.insert(tenants).values({ name: `c04p-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Probe Parent", email: `c04p-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Pia Probe", email: `c04p-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Pia Probe", gradeLevel: "3" } as any)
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

test("an attempt key ending in a reserved sibling suffix is refused (400) — it would pre-empt a later attempt's verdict row", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, wrongIdx, correctIdx } = await walkToScoredChoice(fam, sessionId, "rs");

  // Wrong #1 under the key "Z:verdict": if accepted, the attempt row now
  // occupies client_event_id "Z:verdict" — the slot the verdict row of a
  // later attempt keyed "Z" must take.
  const w1 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "Z:verdict" });
  if (w1.status === 200) {
    // Demonstrate the consequence so the failure is self-explanatory.
    const c = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "Z" });
    const replay = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "Z" });
    const rows = await eventRows(sessionId);
    const receiptRow = rows.find((r) => r.id === c.body.receipt?.receiptId);
    assert.fail(
      `reserved-suffix key accepted: later attempt "Z" scored ${c.body.result} but its receipt names a ${receiptRow?.eventType} row ` +
        `(receipt.eventType=${c.body.receipt?.eventType}); its replay reports result=${replay.body.result} advance=${replay.body.advance}`,
    );
  }
  assert.equal(w1.status, 400, JSON.stringify(w1.body));
  assert.equal((await eventRows(sessionId)).some((r) => r.clientEventId === "Z:verdict"), false, "nothing recorded under the reserved key");
});

test("a key colliding with an existing sibling row (<key>:scaffold) is refused as a client defect, never a retryable 500", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, wrongIdx } = await walkToScoredChoice(fam, sessionId, "col");

  const w1 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "X" });
  assert.equal(w1.status, 200, JSON.stringify(w1.body));
  assert.equal(w1.body.result, "incorrect");
  assert.ok((await eventRows(sessionId)).some((r) => r.clientEventId === "X:scaffold"), "wrong #1 wrote the auto-hint scaffold row");

  const collided = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "X:scaffold" });
  assert.ok(
    collided.status === 400 || collided.status === 409,
    `a colliding key is a client defect (400/409), got ${collided.status} ${JSON.stringify(collided.body)}`,
  );
  assert.notEqual(collided.body.retryable, true, "a retry of a colliding key can never succeed; do not promise one");
  assert.equal((await storedShell(sessionId)).state.attempts, 1, "the collision recorded no attempt");
});

test("concurrent deliveries of one key with DIFFERENT inputs: exactly one commits, the other is refused, one attempt row", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx, wrongIdx } = await walkToScoredChoice(fam, sessionId, "cd");
  const key = "cd-key";

  const [a, b] = await Promise.all([
    answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key }),
    answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409], `${JSON.stringify(a.body)} / ${JSON.stringify(b.body)}`);
  const refused = a.status === 409 ? a : b;
  const committed = a.status === 200 ? a : b;
  assert.equal(refused.body.error, "idempotency_key_reused");
  assert.ok(committed.body.receipt?.receiptId, "the committed delivery carries its receipt");

  const rows = await eventRows(sessionId);
  assert.equal(rows.filter((r) => r.clientEventId === key).length, 1, "one attempt row");
  assert.equal(rows.filter((r) => r.clientEventId === `${key}:verdict`).length, 1, "one verdict row");
  const attemptRow = rows.find((r) => r.clientEventId === key)!;
  assert.equal(attemptRow.payload.result, committed.body.result, "the durable attempt row is the one that answered 200");
});

test("late replay after the step was re-answered under another key returns the ORIGINAL verdict and receipt", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx, wrongIdx } = await walkToScoredChoice(fam, sessionId, "late");

  const w1 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "late-w1" });
  assert.equal(w1.body.result, "incorrect", JSON.stringify(w1.body));
  const c = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "late-c" });
  assert.equal(c.body.result, "correct", JSON.stringify(c.body));
  const shellAfter = await storedShell(sessionId);

  // The lost wrong #1 response arrives late (the client already moved on).
  const replay = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "late-w1" });
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "incorrect", "the ORIGINAL verdict, not the later correct one");
  assert.equal(replay.body.advance, false);
  assert.equal(replay.body.revealHint, w1.body.revealHint);
  assert.equal(replay.body.feedback, w1.body.feedback);
  assert.deepEqual(replay.body.receipt, w1.body.receipt, "the ORIGINAL receipt");
  assert.notEqual(replay.body.receipt.receiptId, c.body.receipt.receiptId);

  const shell = await storedShell(sessionId);
  assert.deepEqual(shell.state, shellAfter.state, "a late replay changes nothing");
  assert.equal((await eventRows(sessionId)).filter((r) => r.clientEventId === "late-w1").length, 1);
});
