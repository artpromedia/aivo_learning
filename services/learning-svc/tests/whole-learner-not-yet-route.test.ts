/**
 * BH-02 — P8 whole-learner `not_yet` through the REAL `/answer` route (real
 * Postgres; DB-gated like every learning-svc suite: skips without
 * DATABASE_URL, REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * A scored whole-learner attempt the rule judges "not there yet" is KEPT
 * WORK, never a miss: the step stays current (advance false, the shell state
 * untouched — no attempt counted, no "wrong" phase, no hint rung charged),
 * zero mastery/stars, the step's own hints offered in order, a
 * `domain_item_responses` row whose result is `not_yet`, no calibration
 * attempt — and a replay under the same attempt key returns the same neutral
 * outcome verbatim. The accepted answer still grades correct afterwards.
 *
 * Fixture: an APPROVED COMP-ROUT@v1 item (server-only answer_key =
 * { payload }) under a run-unique key, bound by a whole-learner step written
 * straight into the stored shell as the session's current step. Life-skills
 * routines are not health/SEL content, so the P8 release gate (OFF) does not
 * withhold them; nothing here enables anything.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { stepSchema, type Step } from "@aivo/lesson-shell";
import { SCORER_VERSION } from "../src/services/domain-scorers.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any;
const realFetch = globalThis.fetch;
const RUN = `bh02${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`;
const insertedItemIds: string[] = [];

const ROUT_PAYLOAD = {
  mode: "sequence",
  steps: [
    { id: "wash", label: "Wash hands" },
    { id: "eat", label: "Eat breakfast" },
    { id: "pack", label: "Pack the bag" },
  ],
  mustPrecede: [["wash", "eat"], ["eat", "pack"]],
};
const ACCEPTED_ORDER = ["wash", "eat", "pack"];
const HINTS = ["What do you do before you eat?", "Think about what has to be clean first, then what comes last."];

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  if (insertedItemIds.length) {
    await db
      .update(dbmod.domainItems)
      .set({ status: "retired", retiredAt: new Date(), retireReason: "test cleanup" })
      .where(orm.inArray(dbmod.domainItems.id, insertedItemIds));
  }
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

interface Family { tenantId: string; learnerId: string; token: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `bh02-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `bh02-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `bh02-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "4" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.5, ela: 0.5 },
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: "4" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json() };
}

/** An APPROVED, auto-scored COMP-ROUT@v1 item whose server-only key is the validated payload. */
async function approvedRoutineItem() {
  const [row] = await db
    .insert(dbmod.domainItems)
    .values({
      itemKey: `test.bh02.${RUN}.comp-rout.${Math.random().toString(16).slice(2, 6)}`,
      version: 1,
      schema: "COMP-ROUT@v1",
      construct: "daily living",
      payload: ROUT_PAYLOAD,
      answerKey: { payload: ROUT_PAYLOAD },
      scoringMode: "auto",
      status: "approved",
      authoredBy: "test:bh02",
      reviewedBy: "test-reviewer",
      approvedAt: new Date(),
    })
    .returning();
  insertedItemIds.push(row.id);
  return row;
}

async function sessionWithRoutineStep(fam: Family, item: { itemKey: string; version: number }) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  assert.ok(sessionId, `no sessionId in ${JSON.stringify(prep.body)}`);
  const step: Step = stepSchema.parse({
    id: `bh02-rout-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "guided",
    prompt: "Put the morning routine in order.",
    hints: HINTS,
    masteryDelta: 8,
    purpose: "practice",
    constructId: "daily living",
    objectiveRole: "target",
    domainTask: {
      schema: "COMP-ROUT@v1",
      construct: "daily living",
      scored: true,
      payload: ROUT_PAYLOAD,
      itemRef: { itemKey: item.itemKey, version: item.version },
    },
  });
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return { sessionId, step };
}

const answer = (fam: Family, sessionId: string, step: Step, order: string[], clientEventId = `bh02-${randomUUID()}`) =>
  call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response: {},
    hintsUsed: 0,
    clientEventId,
    domainResponse: { schema: "COMP-ROUT@v1", value: { order } },
  });

async function shellState(sessionId: string) {
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell.state as { stepIndex: number; attempts: number; phase: string; hintLevel: number; hintsUsed: number; stars: number; masteryEst: number; applied: Record<string, string> };
}

async function responseRows(sessionId: string, stepId: string) {
  return db
    .select()
    .from(dbmod.domainItemResponses)
    .where(orm.and(orm.eq(dbmod.domainItemResponses.sessionId, sessionId), orm.eq(dbmod.domainItemResponses.stepId, stepId)))
    .orderBy(orm.asc(dbmod.domainItemResponses.createdAt));
}

async function eventRow(sessionId: string, clientEventId: string) {
  const [row] = await db
    .select()
    .from(dbmod.lessonShellEvents)
    .where(orm.and(orm.eq(dbmod.lessonShellEvents.lessonSessionId, sessionId), orm.eq(dbmod.lessonShellEvents.clientEventId, clientEventId)));
  return row ?? null;
}

function assertNeutral(body: any, expectedHint: string | null, stepIndex: number) {
  assert.equal(body.result, "recorded", JSON.stringify(body));
  assert.equal(body.advance, false);
  assert.equal(body.nextStepIndex, stepIndex);
  assert.equal(body.masteryDelta, 0);
  assert.equal(body.starsDelta, 0);
  assert.equal(body.validity, "unscored");
  assert.equal(body.reasonCode, "not_yet");
  assert.equal(body.countsTowardMastery, false);
  assert.equal(body.revealHint, expectedHint);
  assert.equal(body.revealAnotherWay, null);
  assert.equal(body.reveal ?? null, null);
  assert.equal(body.replacementSteps ?? null, null);
  assert.equal(body.completed, false);
  assert.doesNotMatch(String(body.feedback ?? ""), /wrong|incorrect|not right|try again/i);
}

test("BH-02 route: a not_yet attempt keeps the step current and the draft, scores nothing, offers the first hint, and replays verbatim", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedRoutineItem();
  const { sessionId, step } = await sessionWithRoutineStep(fam, item);
  const before = await shellState(sessionId);
  const key = `bh02-${randomUUID()}`;

  const ans = await answer(fam, sessionId, step, [...ACCEPTED_ORDER].reverse(), key);
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assertNeutral(ans.body, HINTS[0], before.stepIndex);
  assert.equal(ans.body.replayed, false);
  assert.equal(ans.body.receipt?.attemptKey, key);

  // The shell state is untouched: no attempt counted, no "wrong" phase, no
  // hint rung charged, nothing applied, nothing advanced, no star/mastery move.
  const after = await shellState(sessionId);
  assert.equal(after.stepIndex, before.stepIndex);
  assert.equal(after.attempts, before.attempts);
  assert.equal(after.hintLevel, before.hintLevel);
  assert.equal(after.hintsUsed, before.hintsUsed);
  assert.equal(after.stars, before.stars);
  assert.equal(after.masteryEst, before.masteryEst);
  assert.notEqual(after.phase, "wrong");
  assert.equal(after.applied[step.id], undefined);

  // One response row, result `not_yet` — never incorrect; the envelope is
  // kept verbatim as the learner's work; no calibration attempt moved.
  const rows = await responseRows(sessionId, step.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].result, "not_yet");
  assert.equal(rows[0].itemId, item.id);
  assert.equal(rows[0].scorerVersion, SCORER_VERSION);
  assert.deepEqual(rows[0].response, { schema: "COMP-ROUT@v1", value: { order: [...ACCEPTED_ORDER].reverse() } });
  const stats = await db.select().from(dbmod.domainItemStats).where(orm.eq(dbmod.domainItemStats.itemId, item.id));
  assert.equal(stats.length, 0, "a not_yet never counts as a calibration attempt");

  // The durable attempt + verdict rows never say incorrect.
  const attemptRow = await eventRow(sessionId, key);
  assert.equal(attemptRow?.eventType, "response_submitted");
  assert.equal((attemptRow?.payload as any)?.result, "recorded");
  assert.deepEqual((attemptRow?.payload as any)?.wholeLearner, { notYet: true });
  const verdictRow = await eventRow(sessionId, `${key}:verdict`);
  assert.equal(verdictRow?.eventType, "response_recorded");
  assert.equal((verdictRow?.payload as any)?.verdict?.reasonCode, "not_yet");

  // Replay under the same attempt key: the same neutral outcome, no second
  // row, no re-score, still not advancing.
  const replay = await answer(fam, sessionId, step, [...ACCEPTED_ORDER].reverse(), key);
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assertNeutral(replay.body, HINTS[0], before.stepIndex);
  assert.equal((await responseRows(sessionId, step.id)).length, 1);
  assert.equal((await shellState(sessionId)).stepIndex, before.stepIndex);
});

test("BH-02 route: repeated not_yet walks the step's own hints in order and the accepted order still grades correct", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedRoutineItem();
  const { sessionId, step } = await sessionWithRoutineStep(fam, item);
  const before = await shellState(sessionId);

  const first = await answer(fam, sessionId, step, ["eat", "wash", "pack"]);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assertNeutral(first.body, HINTS[0], before.stepIndex);
  const second = await answer(fam, sessionId, step, ["pack", "eat", "wash"]);
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assertNeutral(second.body, HINTS[1], before.stepIndex);
  // The ladder is capped at the last hint — never a verdict after it.
  const third = await answer(fam, sessionId, step, ["wash", "pack", "eat"]);
  assert.equal(third.status, 200, JSON.stringify(third.body));
  assertNeutral(third.body, HINTS[1], before.stepIndex);
  assert.equal((await shellState(sessionId)).attempts, before.attempts, "not_yet attempts are never counted");

  const correct = await answer(fam, sessionId, step, ACCEPTED_ORDER);
  assert.equal(correct.status, 200, JSON.stringify(correct.body));
  assert.equal(correct.body.result, "correct");
  assert.equal(correct.body.advance, true);
  assert.ok(correct.body.masteryDelta > 0, `expected a positive mastery delta, got ${correct.body.masteryDelta}`);
  assert.equal(correct.body.validity, "valid");
  assert.equal(correct.body.countsTowardMastery, true);

  const rows = await responseRows(sessionId, step.id);
  assert.deepEqual(rows.map((r: { result: string }) => r.result), ["not_yet", "not_yet", "not_yet", "correct"]);
  // Only the graded answer reached the item's calibration stats.
  const [stat] = await db.select().from(dbmod.domainItemStats).where(orm.eq(dbmod.domainItemStats.itemId, item.id));
  assert.equal(stat?.attempts, 1);
  assert.equal(stat?.correct, 1);
  const after = await shellState(sessionId);
  assert.equal(after.stepIndex, before.stepIndex + 1);
  assert.equal(after.applied[step.id] !== undefined, true);
});
