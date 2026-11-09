/**
 * C04 — durable answer receipts and recoverable retries (learning-svc).
 *
 * Mounted answer route against a REAL Postgres. Proves:
 *   1. every answer response (original AND replay) carries the canonical
 *      receipt, the receipt resolves to the verdict row the tutor agent's
 *      resolver reads (`lesson_shell_events` row `<key>:verdict`, same id),
 *      and a replay of the same attempt key re-scores nothing: one attempt
 *      row, one outcome, stars credited once;
 *   2. a reused attempt key with a DIFFERENT response is refused (409
 *      idempotency_key_reused) and records nothing;
 *   3. fault injection between the state write and the event writes: the
 *      request fails honestly (500 answer_not_saved), NOTHING is persisted
 *      (state, attempt row, receipt all rolled back), and the retry with the
 *      SAME key commits exactly once — for a correct, an incorrect and a
 *      support (solve-together) step;
 *   4. lost HTTP response → retry replays the ORIGINAL verdict verbatim
 *      (result, hint, another-way, reveal, deltas) under the same receipt,
 *      including across a pause → resume restart;
 *   5. two concurrent deliveries of the same attempt serialize on the
 *      session row: both get the same receipt, one attempt is recorded.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type AnswerReceipt, type Step } from "@aivo/lesson-shell";
import {
  clearAnswerPersistenceFaults,
  injectAnswerPersistenceFault,
  type AnswerFaultPoint,
} from "../src/lib/lesson-shell-answer-persistence.js";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family {
  tenantId: string;
  learnerId: string;
  parentToken: string;
}

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `c04-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Receipt Parent", email: `c04-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Rae Receipt", email: `c04-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Rae Receipt", gradeLevel: "3" } as any)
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

async function prepare(fam: Family, body: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova", ...body },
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

async function eventRows(sessionId: string, stepId?: string): Promise<Array<{ id: string; eventType: string; clientEventId: string | null; payload: any }>> {
  const { lessonShellEvents } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  return db
    .select({
      id: lessonShellEvents.id,
      eventType: lessonShellEvents.eventType,
      clientEventId: lessonShellEvents.clientEventId,
      payload: lessonShellEvents.payload,
    })
    .from(lessonShellEvents)
    .where(
      stepId
        ? and(eq(lessonShellEvents.lessonSessionId, sessionId), eq(lessonShellEvents.stepId, stepId))
        : eq(lessonShellEvents.lessonSessionId, sessionId),
    );
}

/**
 * The tutor agent's receipt resolution (tutor-svc receipt-observation.ts
 * `resolveLessonShellVerdict`): the `:verdict` row for (session, step,
 * clientEventId) scoped to the learner + tenant. Returns that row's id.
 */
async function resolveReceiptLikeTutor(fam: Family, receipt: AnswerReceipt): Promise<{ id: string; eventType: string } | null> {
  const { lessonShellEvents } = await import("@aivo/db");
  const { and, eq, inArray } = await import("drizzle-orm");
  const [row] = await db
    .select({ id: lessonShellEvents.id, eventType: lessonShellEvents.eventType })
    .from(lessonShellEvents)
    .where(
      and(
        eq(lessonShellEvents.lessonSessionId, receipt.lessonSessionId),
        eq(lessonShellEvents.stepId, receipt.stepId),
        eq(lessonShellEvents.clientEventId, receipt.clientEventId),
        eq(lessonShellEvents.learnerId, fam.learnerId),
        eq(lessonShellEvents.tenantId, fam.tenantId),
        inArray(lessonShellEvents.eventType, ["answer_correct", "answer_incorrect", "scaffold_applied", "response_submitted"]),
      ),
    )
    .limit(1);
  return row ? { id: String(row.id), eventType: row.eventType } : null;
}

/** Walk the stored lesson to the first scored (keyed, non-scene) choice step, answering everything before it correctly. */
async function walkToScoredChoice(fam: Family, sessionId: string, keyPrefix: string): Promise<{ step: any; index: number; correctIdx: number; wrongIdx: number }> {
  const { lesson } = await storedShell(sessionId);
  for (const [index, step] of (lesson.steps as any[]).entries()) {
    const correctIdx = (step.choices ?? []).findIndex((c: any) => c.correct === true);
    const scored = !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2;
    if (scored) {
      const wrongIdx = step.choices.findIndex((_: any, i: number) => i !== correctIdx);
      return { step, index, correctIdx, wrongIdx };
    }
    const r = await answer(fam, sessionId, {
      stepId: step.id,
      response: correctAnswerFor(step as Step),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `${keyPrefix}-walk-${step.id}`,
    });
    assert.equal(r.status, 200, `walk ${step.id}: ${JSON.stringify(r.body)}`);
    assert.ok(r.body.receipt?.receiptId, `walk ${step.id} carries a receipt`);
  }
  assert.fail("no scored choice step in the served lesson");
}

function assertReceiptShape(receipt: unknown, sessionId: string, stepId: string, attemptKey: string): asserts receipt is AnswerReceipt {
  const r = receipt as AnswerReceipt;
  assert.ok(r && typeof r === "object", "receipt present");
  assert.equal(r.kind, "lesson_shell_step");
  assert.equal(r.lessonSessionId, sessionId);
  assert.equal(r.stepId, stepId);
  assert.equal(r.attemptKey, attemptKey);
  assert.equal(r.clientEventId, `${attemptKey}:verdict`);
  assert.match(r.receiptId, /^[0-9a-f-]{36}$/);
  assert.ok(!Number.isNaN(Date.parse(r.recordedAt)), "recordedAt is a timestamp");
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
afterEach(() => clearAnswerPersistenceFaults());

test("original and replayed responses carry the same canonical receipt; the receipt resolves like the tutor does; one attempt recorded", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "r1");
  const key = "r1-correct";

  const first = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.result, "correct");
  assert.equal(first.body.replayed, false);
  assertReceiptShape(first.body.receipt, sessionId, step.id, key);
  assert.equal(first.body.receipt.eventType, "answer_correct");
  const starsAfter = first.body.stars;
  const masteryAfter = first.body.masteryEst;

  // The receipt resolves to the verdict row, by the tutor agent's own query.
  const resolved = await resolveReceiptLikeTutor(fam, first.body.receipt);
  assert.ok(resolved, "receipt resolves");
  assert.equal(resolved!.id, first.body.receipt.receiptId, "canonical receipt id IS the verdict row id");
  assert.equal(resolved!.eventType, "answer_correct");

  // Replay of the same attempt: the same receipt, nothing re-scored.
  const replay = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "correct");
  assert.equal(replay.body.feedback, first.body.feedback, "the ORIGINAL feedback is replayed");
  assert.equal(replay.body.masteryDelta, first.body.masteryDelta);
  assert.equal(replay.body.stars, starsAfter, "replay must not double-award stars");
  assert.equal(replay.body.masteryEst, masteryAfter, "replay must not move mastery");
  assert.deepEqual(replay.body.receipt, first.body.receipt, "the replay carries the SAME canonical receipt");

  const rows = await eventRows(sessionId, step.id);
  assert.equal(rows.filter((r) => r.eventType === "response_submitted" && r.clientEventId === key).length, 1, "exactly one attempt row");
  assert.equal(rows.filter((r) => r.clientEventId === `${key}:verdict`).length, 1, "exactly one verdict row");
  const shell = await storedShell(sessionId);
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "exactly one outcome");
  assert.equal(shell.state.applied[step.id], key);
  assert.equal(shell.state.stars, starsAfter);

  // A reused key with a DIFFERENT response is refused and records nothing.
  const otherIdx = step.choices.findIndex((_: any, i: number) => i !== correctIdx);
  const reused = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: otherIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(reused.status, 409, JSON.stringify(reused.body));
  assert.equal(reused.body.error, "idempotency_key_reused");
  assert.equal((await eventRows(sessionId, step.id)).length, rows.length, "the refusal recorded nothing");
  assert.equal((await storedShell(sessionId)).state.stars, starsAfter);
});

for (const scenario of [
  { name: "correct", fault: "after_state_write" as AnswerFaultPoint, expect: "correct" },
  { name: "incorrect (wrong #1)", fault: "after_attempt_event" as AnswerFaultPoint, expect: "incorrect" },
  { name: "support (wrong #2)", fault: "after_verdict_event" as AnswerFaultPoint, expect: "support" },
  { name: "correct (before commit)", fault: "before_commit" as AnswerFaultPoint, expect: "correct" },
]) {
  test(`fault injection (${scenario.fault}) on a ${scenario.name} step: nothing persists, the same-key retry commits exactly once`, { skip: SKIP }, async () => {
    const fam = await seedFamily();
    const prep = await prepare(fam);
    assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
    const sessionId = prep.body.sessionId;
    const { step, correctIdx, wrongIdx } = await walkToScoredChoice(fam, sessionId, `f-${scenario.fault}`);

    let hintsUsed = 0;
    if (scenario.expect === "support") {
      // Wrong #1 lands normally first; the fault hits the solve-together attempt.
      const w1 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "f-w1" });
      assert.equal(w1.body.result, "incorrect", JSON.stringify(w1.body));
      hintsUsed = 1;
    }
    const before = await storedShell(sessionId);
    const rowsBefore = await eventRows(sessionId);
    const response = { choiceIndex: scenario.expect === "correct" ? correctIdx : wrongIdx };
    const key = `f-${scenario.fault}-attempt`;

    injectAnswerPersistenceFault(scenario.fault);
    const failed = await answer(fam, sessionId, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId: key });
    assert.equal(failed.status, 500, JSON.stringify(failed.body));
    assert.equal(failed.body.error, "answer_not_saved");
    assert.equal(failed.body.retryable, true);
    assert.equal(failed.body.attemptKey, key, "the failure names the key to resend");
    assert.equal(failed.body.receipt, undefined, "no receipt for work that was not recorded");

    // Nothing persisted: state identical, no rows for the key.
    const after = await storedShell(sessionId);
    assert.deepEqual(after.state, before.state, "state rolled back with the failed events");
    const rowsAfter = await eventRows(sessionId);
    assert.equal(rowsAfter.length, rowsBefore.length, "no event row survived the rollback");
    assert.equal(rowsAfter.some((r) => r.clientEventId === key || r.clientEventId === `${key}:verdict`), false);

    // The retry with the SAME key commits once.
    const retry = await answer(fam, sessionId, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId: key });
    assert.equal(retry.status, 200, JSON.stringify(retry.body));
    assert.equal(retry.body.result, scenario.expect);
    assert.equal(retry.body.replayed, false, "the retry is the FIRST commit of this attempt");
    assertReceiptShape(retry.body.receipt, sessionId, step.id, key);
    const resolved = await resolveReceiptLikeTutor(fam, retry.body.receipt);
    assert.equal(resolved?.id, retry.body.receipt.receiptId, "the retry's receipt resolves");
    if (scenario.expect === "support") {
      assert.ok(retry.body.reveal, "solve-together reveals");
      assert.ok(retry.body.revealAnotherWay);
      assert.equal(retry.body.receipt.eventType, "scaffold_applied");
    }
    if (scenario.expect === "incorrect") {
      assert.ok(retry.body.revealHint, "wrong #1 auto-reveals hint 1");
      assert.equal(retry.body.advance, false);
      assert.equal(retry.body.receipt.eventType, "answer_incorrect");
    }

    const rows = await eventRows(sessionId, step.id);
    assert.equal(rows.filter((r) => r.eventType === "response_submitted" && r.clientEventId === key).length, 1, "one attempt row");
    assert.equal(rows.filter((r) => r.clientEventId === `${key}:verdict`).length, 1, "one verdict row");
    const shell = await storedShell(sessionId);
    if (scenario.expect === "incorrect") {
      assert.equal(shell.state.attempts, 1, "one independent attempt recorded (not two)");
      assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 0);
    } else {
      assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "one outcome");
      assert.equal(shell.state.applied[step.id], key);
      assert.equal(shell.state.stars, before.state.stars + retry.body.starsDelta, "credit applied exactly once");
    }

    // And a second delivery of the committed attempt replays it.
    const replay = await answer(fam, sessionId, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId: key });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.replayed, true);
    assert.deepEqual(replay.body.receipt, retry.body.receipt);
    assert.equal((await storedShell(sessionId)).state.stars, shell.state.stars);
  });
}

test("lost response: the retry replays the original verdict verbatim for incorrect, support and correct, across a pause/resume restart", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx, wrongIdx } = await walkToScoredChoice(fam, sessionId, "lost");

  // Wrong #1 — the response is "lost"; the retry must replay incorrect + the hint.
  const w1 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "lost-w1" });
  assert.equal(w1.body.result, "incorrect");
  const w1Retry = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "lost-w1" });
  assert.equal(w1Retry.status, 200, JSON.stringify(w1Retry.body));
  assert.equal(w1Retry.body.replayed, true);
  assert.equal(w1Retry.body.result, "incorrect");
  assert.equal(w1Retry.body.advance, false);
  assert.equal(w1Retry.body.revealHint, w1.body.revealHint, "the auto-revealed hint replays");
  assert.equal(w1Retry.body.feedback, w1.body.feedback);
  assert.deepEqual(w1Retry.body.receipt, w1.body.receipt);
  assert.equal((await storedShell(sessionId)).state.attempts, 1, "still one attempt on the step");

  // Wrong #2 — solve-together; lost; then the learner closes the app: pause → resume → retry.
  const w2 = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "lost-w2" });
  assert.equal(w2.body.result, "support", JSON.stringify(w2.body));
  assert.ok(w2.body.reveal);
  const pause = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/pause`, headers: { authorization: `Bearer ${fam.parentToken}` }, payload: {} });
  assert.equal(pause.statusCode, 200);
  const resumed = await prepare(fam, { resumeSessionId: sessionId });
  assert.equal(resumed.body.status, "ready", JSON.stringify(resumed.body));
  assert.equal(resumed.body.sessionId, sessionId);
  assert.equal(resumed.body.stepIndex, (await storedShell(sessionId)).state.stepIndex, "resume lands after the committed answer");
  const w2Retry = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "lost-w2" });
  assert.equal(w2Retry.status, 200, JSON.stringify(w2Retry.body));
  assert.equal(w2Retry.body.replayed, true);
  assert.equal(w2Retry.body.result, "support");
  assert.deepEqual(w2Retry.body.reveal, w2.body.reveal, "the solve-together reveal replays");
  assert.equal(w2Retry.body.revealAnotherWay, w2.body.revealAnotherWay);
  assert.equal(w2Retry.body.masteryDelta, w2.body.masteryDelta);
  assert.deepEqual(w2Retry.body.receipt, w2.body.receipt);
  assert.equal(w2Retry.body.receipt.eventType, "scaffold_applied");
  const resolved = await resolveReceiptLikeTutor(fam, w2Retry.body.receipt);
  assert.equal(resolved?.id, w2.body.receipt.receiptId);
  const shell = await storedShell(sessionId);
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "one outcome for the step after two deliveries");
  const rows = await eventRows(sessionId, step.id);
  assert.equal(rows.filter((r) => r.eventType === "response_submitted" && !r.clientEventId?.endsWith(":verdict")).length, 2, "two attempts (w1, w2), never a third");

  // Correct on the next step — lost, retried: replay is correct with the same receipt.
  const next = shell.lesson.steps[shell.state.stepIndex];
  const c = await answer(fam, sessionId, { stepId: next.id, response: correctAnswerFor(next as Step), hintsUsed: 0, inputMode: "tap", clientEventId: "lost-c" });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  const cRetry = await answer(fam, sessionId, { stepId: next.id, response: correctAnswerFor(next as Step), hintsUsed: 0, inputMode: "tap", clientEventId: "lost-c" });
  assert.equal(cRetry.body.replayed, true);
  assert.equal(cRetry.body.result, c.body.result);
  assert.deepEqual(cRetry.body.receipt, c.body.receipt);
  assert.equal(cRetry.body.stars, c.body.stars);
  void correctIdx;
});

test("two concurrent deliveries of the same attempt serialize: same receipt, one attempt row, credit once", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "cc");
  const before = await storedShell(sessionId);
  const payload = { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "cc-key" };

  const [a, b] = await Promise.all([answer(fam, sessionId, payload), answer(fam, sessionId, payload)]);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(a.body.result, "correct");
  assert.equal(b.body.result, "correct");
  assert.deepEqual(a.body.receipt, b.body.receipt, "one canonical receipt for both deliveries");
  assert.deepEqual([a.body.replayed, b.body.replayed].sort(), [false, true], "exactly one delivery committed, the other replayed");

  const rows = await eventRows(sessionId, step.id);
  assert.equal(rows.filter((r) => r.eventType === "response_submitted" && r.clientEventId === "cc-key").length, 1);
  assert.equal(rows.filter((r) => r.clientEventId === "cc-key:verdict").length, 1);
  const shell = await storedShell(sessionId);
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 1);
  assert.equal(shell.state.stars, before.state.stars + a.body.starsDelta, "stars credited once");
});

test("fix 1: attempt-key namespace — a reserved key is refused at the wire (400) and a pre-empted receipt slot is a 409 attempt_key_collision, never a retryable 500", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx, wrongIdx } = await walkToScoredChoice(fam, sessionId, "ns");
  const before = await storedShell(sessionId);

  // (a) The wire schema refuses every key that could occupy a runtime slot —
  //     answer AND support-event routes — before anything is written.
  for (const key of ["Z:verdict", "X:scaffold", "k:stage", "k:adjust", "plain:colon", "with space"]) {
    const r = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    assert.equal(r.status, 400, `${key}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error, "invalid_answer");
    const ev = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/event`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { eventType: "hint_requested", stepId: step.id, clientEventId: key },
    });
    assert.equal(ev.statusCode, 400, `event ${key}: ${ev.body}`);
  }
  assert.deepEqual((await storedShell(sessionId)).state, before.state, "nothing applied");
  assert.equal((await eventRows(sessionId, step.id)).length, 0, "nothing recorded");

  // (b) Defence in depth: the `<key>:verdict` slot is already taken by a
  //     DIFFERENT event (a row that predates the namespace rule). The commit
  //     must abort as a client-defect 409 — no attempt, no state change, no
  //     `retryable: true` promise — and a fresh key must then land normally.
  const { lessonShellEvents } = await import("@aivo/db");
  await db.insert(lessonShellEvents).values({
    lessonSessionId: sessionId, tenantId: fam.tenantId, learnerId: fam.learnerId, tutorSlug: "nova",
    eventType: "hint_requested", stepId: step.id, payload: {}, clientEventId: "D:verdict",
  });
  const collided = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "D" });
  assert.equal(collided.status, 409, JSON.stringify(collided.body));
  assert.equal(collided.body.error, "attempt_key_collision");
  assert.equal(collided.body.retryable, false);
  assert.equal(collided.body.attemptKey, "D");
  assert.equal(collided.body.slot, "D:verdict");
  assert.deepEqual((await storedShell(sessionId)).state, before.state, "the aborted commit changed nothing");
  const rows = await eventRows(sessionId, step.id);
  assert.equal(rows.some((r) => r.clientEventId === "D"), false, "no attempt row under the colliding key");
  assert.equal(rows.find((r) => r.clientEventId === "D:verdict")!.eventType, "hint_requested", "the pre-existing row is untouched");
  // The same delivery again is the same refusal (deterministic, not flapping).
  const again = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "D" });
  assert.equal(again.status, 409);

  const fresh = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "D2" });
  assert.equal(fresh.status, 200, JSON.stringify(fresh.body));
  assert.equal(fresh.body.result, "correct");
  assert.equal(fresh.body.replayed, false);
  assertReceiptShape(fresh.body.receipt, sessionId, step.id, "D2");
  assert.equal(fresh.body.receipt.eventType, "answer_correct");
  const resolved = await resolveReceiptLikeTutor(fam, fresh.body.receipt);
  assert.equal(resolved?.id, fresh.body.receipt.receiptId, "the fresh receipt resolves to its verdict row");
  const shell = await storedShell(sessionId);
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "exactly one attempt recorded");
  assert.equal(shell.state.stars, before.state.stars + fresh.body.starsDelta, "credit once");
});
