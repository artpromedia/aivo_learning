/**
 * C04 verifier probes (round 3) — a replay is the ORIGINAL verdict, and
 * only rows the answer commit wrote may feed it. Mounted routes, REAL
 * Postgres.
 *
 *   1. The response-method route logs a CLIENT-SUPPLIED clientEventId
 *      without the attempt-key namespace rule the answer and event routes
 *      enforce (400 on `:`). A key `K:adjust` posted there lands as a
 *      `response_method_changed` row in the slot the runtime reserves for
 *      attempt K's `difficulty_adjusted` row. The replay of K looks that
 *      slot up by key only, so it hands the client a continuation
 *      (`replacementSteps`) that the original verdict never carried — not
 *      a verbatim replay. The contract: a replay's replacementSteps equal
 *      the original's, and no foreign row may occupy an attempt's slot.
 *   2. Defence in depth (positive): a `K:verdict` planted the same way
 *      before attempt K makes K a 409 attempt_key_collision with nothing
 *      scored — never a verdict whose receipt names a foreign row.
 *   3. Positive: a CHANGED answer after a lost correct response (a new key
 *      on a step already applied under another key) replays the ORIGINAL
 *      verdict with the ORIGINAL receipt and never scores a second attempt.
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
  const [t] = await db.insert(tenants).values({ name: `c04rs-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Probe Parent", email: `c04rs-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Rin Replay", email: `c04rs-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Rin Replay", gradeLevel: "3" } as any)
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

async function eventRows(sessionId: string): Promise<Array<{ id: string; eventType: string; stepId: string | null; clientEventId: string | null }>> {
  const { lessonShellEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db
    .select({ id: lessonShellEvents.id, eventType: lessonShellEvents.eventType, stepId: lessonShellEvents.stepId, clientEventId: lessonShellEvents.clientEventId })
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

test("a client key posted to the response-method route cannot occupy an attempt's `:adjust` slot; the replay's replacementSteps equal the original's", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "adj");
  const key = "adj-K";

  const original = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(original.status, 200, JSON.stringify(original.body));
  assert.equal(original.body.result, "correct");
  assert.equal(original.body.replacementSteps, null, "a first correct answer plans no continuation");

  // A buggy/crafted client posts a response-method change under the key the
  // runtime reserves for attempt K's difficulty_adjusted row.
  const planted = await setMethod(fam, sessionId, { method: "voice", clientEventId: `${key}:adjust` });
  const slotRows = (await eventRows(sessionId)).filter((r) => r.clientEventId === `${key}:adjust`);

  // The lost-response retry: verbatim replay, no continuation invented.
  const replay = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.receipt, original.body.receipt, "same canonical receipt");
  assert.deepEqual(
    replay.body.replacementSteps,
    original.body.replacementSteps,
    `the replay fabricated a continuation the original never carried (replacementSteps=${
      Array.isArray(replay.body.replacementSteps) ? `${replay.body.replacementSteps.length} steps` : String(replay.body.replacementSteps)
    }): the response-method route answered ${planted.status} to clientEventId "${key}:adjust" and the slot now holds ${JSON.stringify(
      slotRows.map((r) => r.eventType),
    )}, and the replay's :adjust lookup trusts any row under the key`,
  );
  assert.equal((await storedShell(sessionId)).state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "one outcome");
  // Root cause, independently: a writer that takes a client key must apply
  // the attempt-key namespace rule (no ':') the answer and event routes apply.
  assert.ok(
    planted.status === 400 || slotRows.every((r) => r.eventType === "difficulty_adjusted"),
    `the response-method route let a client key occupy attempt ${key}'s :adjust slot: status ${planted.status}, ` +
      `slot rows ${JSON.stringify(slotRows.map((r) => r.eventType))} — the attempt-key namespace rule (no ':') is not enforced on this writer`,
  );
});

test("a client key posted to the response-method route under `K:verdict` before attempt K: K is refused 409 with nothing scored, never a verdict naming a foreign row", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx } = await walkToScoredChoice(fam, sessionId, "pv");
  const key = "pv-K";

  const planted = await setMethod(fam, sessionId, { method: "type", clientEventId: `${key}:verdict` });
  const slot = (await eventRows(sessionId)).find((r) => r.clientEventId === `${key}:verdict`);
  // Attempt-bearing state after the (legitimate) method change, before attempt K.
  const attemptState = (st: any) => ({ applied: st.applied, outcomes: st.outcomes.length, stars: st.stars, attempts: st.attempts, stepIndex: st.stepIndex });
  const before = attemptState((await storedShell(sessionId)).state);
  if (planted.status === 400 || !slot) {
    // The writer refuses the reserved key: nothing to collide with — the
    // attempt lands normally with its own verdict row.
    const r = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.receipt?.eventType, "answer_correct");
    return;
  }
  const r = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.error, "attempt_key_collision");
  assert.notEqual(r.body.retryable, true);
  assert.deepEqual(attemptState((await storedShell(sessionId)).state), before, "nothing scored or applied");
  assert.equal((await eventRows(sessionId)).some((x) => x.clientEventId === key), false, "no attempt row under the colliding key");
  // A fresh key lands with a receipt naming a real verdict row.
  const fresh = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: `${key}-2` });
  assert.equal(fresh.status, 200, JSON.stringify(fresh.body));
  assert.equal(fresh.body.receipt?.eventType, "answer_correct");
  assert.equal(fresh.body.receipt?.clientEventId, `${key}-2:verdict`);
});

test("a CHANGED answer after a lost correct response (new key on an applied step) replays the ORIGINAL verdict and receipt, never a second attempt", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prep = await prepare(fam);
  assert.equal(prep.body.status, "ready", JSON.stringify(prep.body));
  const sessionId = prep.body.sessionId;
  const { step, correctIdx, wrongIdx } = await walkToScoredChoice(fam, sessionId, "chg");

  const original = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "chg-K1" });
  assert.equal(original.status, 200, JSON.stringify(original.body));
  assert.equal(original.body.result, "correct");
  const stars = (await storedShell(sessionId)).state.stars;

  // The response was lost; the learner changed their mind and submitted a
  // DIFFERENT response — the hook mints a new key for a new attempt.
  const changed = await answer(fam, sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "chg-K2" });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  assert.equal(changed.body.replayed, true, "the step was already accepted: replay, never a re-score");
  assert.equal(changed.body.result, "correct", "the ORIGINAL verdict");
  assert.deepEqual(changed.body.receipt, original.body.receipt, "the ORIGINAL receipt (attempt K1), not one for K2");
  assert.equal(changed.body.receipt.attemptKey, "chg-K1");

  const shell = await storedShell(sessionId);
  assert.equal(shell.state.stars, stars, "no second credit");
  assert.equal(shell.state.outcomes.filter((o: any) => o.stepId === step.id).length, 1, "one outcome");
  const rows = await eventRows(sessionId);
  assert.equal(rows.filter((r) => r.stepId === step.id && r.eventType === "response_submitted" && !r.clientEventId?.endsWith(":verdict")).length, 1, "one attempt row");
  assert.equal(rows.some((r) => r.clientEventId === "chg-K2" || r.clientEventId === "chg-K2:verdict"), false, "nothing recorded under K2");
});
