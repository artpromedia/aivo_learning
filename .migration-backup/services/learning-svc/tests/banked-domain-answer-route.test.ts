/**
 * BH-11 — banked domain scoring through the REAL `/answer` route
 * (real Postgres). DB-gated like every learning-svc suite (skips without
 * DATABASE_URL, REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * The answer body carries `domainResponse: { schema, value }`. The banked
 * scorer registry reads the bare VALUE (CHR-SEQ reads `value.order`), so the
 * route must hand the scorer the envelope's value — and only after the
 * envelope's declared schema matches the step's and the item's schema. A
 * mismatched envelope is never scored and never credited.
 *
 * Fixture: an APPROVED CHR-SEQ@v1 item under a run-unique key (a test
 * fixture of the scoring path, not a review claim; retired afterwards),
 * referenced by a domain-task step injected as the session's current step.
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
const RUN = `bh11${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`;
const insertedItemIds: string[] = [];

const EVENTS = ["evt.harvest", "evt.planting", "evt.watering"];
const KEYED_ORDER = ["evt.planting", "evt.watering", "evt.harvest"];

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
  const [t] = await db.insert(tenants).values({ name: `bh11-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `bh11-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `bh11-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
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

/** An APPROVED, auto-scored CHR-SEQ@v1 item under a run-unique key. */
async function approvedChrSeqItem() {
  const [row] = await db
    .insert(dbmod.domainItems)
    .values({
      itemKey: `test.bh11.${RUN}.chr-seq.${Math.random().toString(16).slice(2, 6)}`,
      version: 1,
      schema: "CHR-SEQ@v1",
      construct: "sequencing-events",
      payload: { events: EVENTS },
      answerKey: { order: KEYED_ORDER },
      scoringMode: "auto",
      status: "approved",
      authoredBy: "test:bh11",
      reviewedBy: "test-reviewer",
      approvedAt: new Date(),
    })
    .returning();
  insertedItemIds.push(row.id);
  return row;
}

/** Prepare a real lesson session, then make a banked CHR-SEQ step current. */
async function sessionWithBankedStep(fam: Family, item: { itemKey: string; version: number }) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  assert.ok(sessionId, `no sessionId in ${JSON.stringify(prep.body)}`);
  return { sessionId, step: await injectBankedStep(sessionId, item) };
}

/** Make a fresh banked CHR-SEQ step (new id) the session's current step. */
async function injectBankedStep(sessionId: string, item: { itemKey: string; version: number }): Promise<Step> {
  const step: Step = stepSchema.parse({
    id: `bh11-chr-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "order",
    title: "Put it in order",
    prompt: "Put the farming steps in order.",
    items: EVENTS.map((t) => ({ t })),
    answer: KEYED_ORDER.map((e) => EVENTS.indexOf(e)),
    hints: ["What has to happen first?"],
    masteryDelta: 8,
    purpose: "practice",
    constructId: "sequencing-events",
    objectiveRole: "target",
    domainTask: {
      schema: "CHR-SEQ@v1",
      construct: "sequencing-events",
      scored: true,
      payload: { events: EVENTS },
      itemRef: { itemKey: item.itemKey, version: item.version },
    },
  });
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return step;
}

const answer = (fam: Family, sessionId: string, step: Step, domainResponse: { schema: string; value: unknown }, clientEventId = `bh11-${randomUUID()}`) =>
  call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
    stepId: step.id,
    response: {},
    hintsUsed: 0,
    clientEventId,
    domainResponse,
  });

async function responseRows(sessionId: string, stepId: string) {
  return db
    .select()
    .from(dbmod.domainItemResponses)
    .where(orm.and(orm.eq(dbmod.domainItemResponses.sessionId, sessionId), orm.eq(dbmod.domainItemResponses.stepId, stepId)));
}

test("banked CHR-SEQ via /answer: the keyed order is correct, earns mastery, persists a correct row; replay is idempotent", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedChrSeqItem();
  const { sessionId, step } = await sessionWithBankedStep(fam, item);
  const envelope = { schema: step.domainTask!.schema, value: { order: KEYED_ORDER } };
  const key = `bh11-${randomUUID()}`;

  const ans = await answer(fam, sessionId, step, envelope, key);
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.result, "correct", JSON.stringify(ans.body));
  assert.ok(ans.body.masteryDelta > 0, `expected a positive mastery delta, got ${ans.body.masteryDelta}`);
  assert.equal(ans.body.validity, "valid");
  assert.equal(ans.body.countsTowardMastery, true);

  const rows = await responseRows(sessionId, step.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].result, "correct");
  assert.equal(rows[0].itemId, item.id);
  assert.equal(rows[0].scorerVersion, SCORER_VERSION);
  // The full submitted envelope is kept for audit.
  assert.deepEqual(rows[0].response, envelope);

  // Replay under the same attempt key: same verdict, no second row, no double credit.
  const replay = await answer(fam, sessionId, step, envelope, key);
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.result, "correct");
  assert.equal(replay.body.masteryDelta, ans.body.masteryDelta);
  assert.equal(replay.body.replayed, true);
  assert.equal((await responseRows(sessionId, step.id)).length, 1);
});

test("banked CHR-SEQ via /answer: a wrong order is incorrect, never credited", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedChrSeqItem();
  const { sessionId, step } = await sessionWithBankedStep(fam, item);

  const ans = await answer(fam, sessionId, step, { schema: step.domainTask!.schema, value: { order: [...KEYED_ORDER].reverse() } });
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.result, "incorrect", JSON.stringify(ans.body));
  assert.equal(ans.body.masteryDelta, 0);
  assert.equal(ans.body.validity, "valid");

  const rows = await responseRows(sessionId, step.id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].result, "incorrect");
});

test("banked CHR-SEQ via /answer: a schema-mismatched envelope is never scored or credited, even with the keyed value", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedChrSeqItem();
  const { sessionId, step } = await sessionWithBankedStep(fam, item);

  // The keyed order, declared under another schema (and an unversioned
  // spelling of the right one): neither may be read as a CHR-SEQ answer.
  for (const [i, schema] of ["ATL-MAP@v1", "CHR-SEQ"].entries()) {
    const current = i === 0 ? step : await injectBankedStep(sessionId, item);
    const envelope = { schema, value: { order: KEYED_ORDER } };
    const ans = await answer(fam, sessionId, current, envelope);
    assert.equal(ans.status, 200, JSON.stringify(ans.body));
    assert.notEqual(ans.body.result, "correct", `${schema}: ${JSON.stringify(ans.body)}`);
    assert.notEqual(ans.body.result, "incorrect", `${schema}: ${JSON.stringify(ans.body)}`);
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.countsTowardMastery, false);
    assert.equal(ans.body.reasonCode, "malformed");
    const rows = await responseRows(sessionId, current.id);
    assert.equal(rows.length, 1, schema);
    assert.equal(rows[0].result, "malformed", schema);
    assert.deepEqual(rows[0].response, envelope);
  }

  // The mismatch never touches the item's calibration stats.
  const stats = await db.select().from(dbmod.domainItemStats).where(orm.eq(dbmod.domainItemStats.itemId, item.id));
  assert.equal(stats.length, 0);
});
