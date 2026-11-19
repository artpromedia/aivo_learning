/**
 * P8 shareWithAdult is learner INTENT, not delivery (BH-04).
 *
 * One pure case: sharing is private by default on every schema that offers
 * it. Three real-Postgres cases (DB-gated like every learning-svc suite)
 * drive the REAL `/answer` route and the outbox drain: a tick records ONE
 * durable request keyed by the attempt (deduplicated on replay, audited)
 * that the drain delivers only to the adults who hold read authority for
 * the learner — through comms-svc's idempotent in-app notice — moving it
 * pending → retrying → delivered; no learner-visible copy or API response
 * claims delivery before the row is `delivered`; and with the box unticked
 * nothing adult-visible exists beyond mandatory safeguarding (BH-03).
 * Nothing here serves P8 content to a client or enables the health/SEL
 * release gate.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { stepSchema, WHOLE_LEARNER_VALUE_SCHEMAS, type Step } from "@aivo/lesson-shell";
import {
  WHOLE_LEARNER_SHARE_EVENT_TYPE,
  WHOLE_LEARNER_SHARE_TARGET_PATH,
  learningOutboxDeliverer,
  wholeLearnerShareEventKey,
  wholeLearnerShareIdempotencyKey,
} from "../src/services/whole-learner-share.js";
import { WHOLE_LEARNER_SAFETY_EVENT_TYPE } from "../src/services/whole-learner-safety.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { leadOutboxDrain } from "./helpers/outbox-drain-lead.js";

test("BH-04: sharing is private by default on every schema that offers it", () => {
  assert.equal(WHOLE_LEARNER_VALUE_SCHEMAS["HAR-CHECK@v1"].parse({ optionId: "calm" }).shareWithAdult, false);
  assert.equal(WHOLE_LEARNER_VALUE_SCHEMAS["VIG-FEEL@v1"].parse({ optionId: "rest" }).shareWithAdult, false);
  assert.equal(WHOLE_LEARNER_VALUE_SCHEMAS["HAR-GOAL@v1"].parse({ goal: "g", steps: [], obstacle: "o", ifThenPlan: "i", checkBack: "c" }).shareWithAdult, false);
  assert.equal(WHOLE_LEARNER_VALUE_SCHEMAS["MUSE-CRIT@v1"].parse({ describe: "d", analyze: "a", interpret: "i", judge: "j", provenance: [] }).shareWithAdult, false);
});

// ---------------------------------------------------------------------------
// Route + drain cases (real Postgres).
// ---------------------------------------------------------------------------

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any;
const realFetch = globalThis.fetch;
const RUN = `bh04${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`;
const insertedItemIds: string[] = [];
const ENV = ["COMMS_SVC_URL", "INTERNAL_SERVICE_KEY", "INTERNAL_SERVICE_TOKEN"] as const;
const envWas: Record<string, string | undefined> = {};

const CRIT_PAYLOAD = {
  works: [
    { id: "a", description: "Synthetic arrangement of two parallel lines", provenance: ["Sketch", "Arrange"] },
    { id: "b", description: "Synthetic arrangement of overlapping circles", provenance: ["Sketch", "Layer"] },
  ],
  prompts: ["Describe", "Analyze", "Interpret", "Judge"],
};
const PRIVATE_WORDS = "I prefer the quiet one";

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
  for (const k of ENV) {
    envWas[k] = process.env[k];
    delete process.env[k];
  }
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  for (const k of ENV) {
    if (envWas[k] === undefined) delete process.env[k];
    else process.env[k] = envWas[k];
  }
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

interface Family { tenantId: string; learnerId: string; parentId: string; token: string; learnerToken: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `bh04-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", email: `bh04-p-${stamp}@t.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "K", email: `bh04-l-${stamp}@t.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "K", gradeLevel: "7" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: { math: 0.5, ela: 0.5 },
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: { grade_band: "7" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return {
    tenantId: t.id,
    learnerId: learner.id,
    parentId: parent.id,
    token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: t.id, role: "LEARNER", learnerId: learner.id }),
  };
}

/** A second adult user in the family's tenant holding a co-parent seat of the given status. */
async function coParent(fam: Family, status: string) {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [user] = await db.insert(dbmod.users).values({ tenantId: fam.tenantId, name: "C", email: `bh04-c-${stamp}@t.local`, role: "PARENT" } as any).returning();
  await db.insert(dbmod.learnerParents).values({ tenantId: fam.tenantId, learnerId: fam.learnerId, userId: user.id, status, invitedBy: fam.parentId } as any);
  return user.id as string;
}

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json(), text: res.body as string };
}

async function approvedCritiqueItem() {
  const [row] = await db
    .insert(dbmod.domainItems)
    .values({
      itemKey: `test.bh04.${RUN}.muse-crit.${Math.random().toString(16).slice(2, 6)}`,
      version: 1,
      schema: "MUSE-CRIT@v1",
      construct: "critique",
      payload: CRIT_PAYLOAD,
      answerKey: { payload: CRIT_PAYLOAD },
      scoringMode: "auto",
      status: "approved",
      authoredBy: "test:bh04",
      reviewedBy: "test-reviewer",
      approvedAt: new Date(),
    })
    .returning();
  insertedItemIds.push(row.id);
  return row;
}

async function sessionWithCritiqueStep(fam: Family, item: { itemKey: string; version: number }) {
  const prep = await call(fam.token, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  const sessionId = (prep.body.sessionId ?? prep.body.session?.id) as string;
  assert.ok(sessionId, `no sessionId in ${JSON.stringify(prep.body)}`);
  const step: Step = stepSchema.parse({
    id: `bh04-crit-${randomUUID().slice(0, 8)}`,
    stage: "practice",
    kind: "guided",
    prompt: "Compare the two works.",
    purpose: "practice",
    constructId: "critique",
    objectiveRole: "target",
    domainTask: { schema: "MUSE-CRIT@v1", construct: "critique", scored: false, payload: CRIT_PAYLOAD, itemRef: { itemKey: item.itemKey, version: item.version } },
  });
  const [row] = await db.select().from(dbmod.lessonSessions).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await db.update(dbmod.lessonSessions).set({ sessionData: data }).where(orm.eq(dbmod.lessonSessions.id, sessionId));
  return { sessionId, step };
}

const critique = (shareWithAdult: boolean, judge = PRIVATE_WORDS) => ({ describe: "Lines and circles", analyze: "Different overlaps", interpret: "A meeting", judge, provenance: ["Sketch"], shareWithAdult });

const answer = (fam: Family, sessionId: string, step: Step, value: unknown, clientEventId = `bh04-${randomUUID()}`) =>
  call(fam.token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response: {}, hintsUsed: 0, clientEventId, domainResponse: { schema: "MUSE-CRIT@v1", value } });

const shareRows = (sessionId: string) =>
  db.select().from(dbmod.wholeLearnerShareRequests).where(orm.eq(dbmod.wholeLearnerShareRequests.lessonSessionId, sessionId));
const outboxRows = (eventType: string, learnerId: string) =>
  db.select().from(dbmod.adaptiveEventOutbox).where(orm.and(orm.eq(dbmod.adaptiveEventOutbox.eventType, eventType), orm.eq(dbmod.adaptiveEventOutbox.learnerId, learnerId)));
const audits = (eventType: string, resourceId: string) =>
  db.select().from(dbmod.auditEvents).where(orm.and(orm.eq(dbmod.auditEvents.eventType, eventType), orm.eq(dbmod.auditEvents.resourceId, resourceId)));

/** Capture every comms-svc call; answer each with the given status. */
function stubComms(status: () => number) {
  const calls: Array<{ url: string; key: string | undefined; body: any }> = [];
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), key: init?.headers?.["x-internal-key"], body: init?.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ status: "created" }), { status: status() });
  }) as typeof fetch;
  return calls;
}

const drain = (key: string) => dbmod.drainAdaptiveOutboxOnce(db, { sourceService: "learning-svc", idempotencyKeys: [key], deliver: learningOutboxDeliverer(db) });

test("BH-04: shareWithAdult=true enqueues ONE delivery to the adults authorized for this learner (resolveLearnerAccess guardian), deduplicated by attempt key, audited, with retrying/delivered states", { skip: SKIP }, async (t) => {
  // No drain worker may claim this learner's row or deliver anyone's through the comms stub.
  t.after(await leadOutboxDrain(db));
  const fam = await seedFamily();
  const accepted = await coParent(fam, "ACCEPTED");
  await coParent(fam, "PENDING");
  await coParent(fam, "REVOKED");
  const item = await approvedCritiqueItem();
  const { sessionId, step } = await sessionWithCritiqueStep(fam, item);
  const key = `bh04-${randomUUID()}`;

  const ans = await answer(fam, sessionId, step, critique(true), key);
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.result, "recorded");
  assert.equal(ans.body.wholeLearnerShare?.state, "pending");
  const requestId = ans.body.wholeLearnerShare.requestId as string;

  // One request row keyed by the attempt, one delivery outbox row, one audit.
  let rows = await shareRows(sessionId);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, requestId);
  assert.equal(rows[0].attemptKey, key);
  assert.equal(rows[0].state, "pending");
  assert.equal(rows[0].schema, "MUSE-CRIT@v1");
  assert.ok(rows[0].responseId, "bound to the persisted response row");
  assert.equal((rows[0].summary as any).value.judge, PRIVATE_WORDS);
  let outbox = await outboxRows(WHOLE_LEARNER_SHARE_EVENT_TYPE, fam.learnerId);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].idempotencyKey, wholeLearnerShareIdempotencyKey(requestId));
  assert.equal(outbox[0].audience, "comms-svc");
  assert.equal(outbox[0].targetPath, WHOLE_LEARNER_SHARE_TARGET_PATH);
  assert.equal(JSON.stringify(outbox[0].payload).includes(PRIVATE_WORDS), false, "the outbox row carries identity, never the words");
  assert.equal((await audits("WHOLE_LEARNER_SHARE_REQUESTED", sessionId)).length, 1);

  // Replays of the same attempt key never ask twice.
  const replay = await answer(fam, sessionId, step, critique(true), key);
  assert.equal(replay.status, 200, JSON.stringify(replay.body));
  assert.equal(replay.body.replayed, true);
  assert.equal((await shareRows(sessionId)).length, 1);
  assert.equal((await outboxRows(WHOLE_LEARNER_SHARE_EVENT_TYPE, fam.learnerId)).length, 1);

  // Delivery 1: comms-svc is down → the request is `retrying`, the outbox
  // row is scheduled for retry, nothing claims delivery.
  process.env.COMMS_SVC_URL = "http://comms.test";
  process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
  stubComms(() => 503);
  let stats = await drain(outbox[0].idempotencyKey);
  assert.equal(stats.claimed, 1);
  assert.equal(stats.retried, 1);
  assert.equal(stats.deadLettered, 0);
  rows = await shareRows(sessionId);
  assert.equal(rows[0].state, "retrying");
  assert.equal(rows[0].attempts, 1);
  assert.equal(rows[0].lastError, "comms_http_503");
  assert.deepEqual(rows[0].deliveredTo, []);
  assert.equal(rows[0].deliveredAt, null);

  // Delivery 2: comms-svc accepts → exactly one in-app notice per adult who
  // holds guardian read authority (the parent and the ACCEPTED co-parent;
  // never the PENDING or REVOKED seats), through the x-internal-key
  // envelope, with a stable eventKey and no learner words; the request is
  // `delivered` to exactly those adults and audited.
  await db.update(dbmod.adaptiveEventOutbox).set({ nextAttemptAt: new Date(Date.now() - 1000) }).where(orm.eq(dbmod.adaptiveEventOutbox.id, outbox[0].id));
  const calls = stubComms(() => 200);
  stats = await drain(outbox[0].idempotencyKey);
  assert.equal(stats.delivered, 1);
  assert.deepEqual(calls.map((c) => c.body.parentId).sort(), [fam.parentId, accepted].sort());
  for (const c of calls) {
    assert.equal(c.url, `http://comms.test${WHOLE_LEARNER_SHARE_TARGET_PATH}`);
    assert.equal(c.key, "test-internal-key");
    assert.equal(c.body.learnerId, fam.learnerId);
    assert.equal(c.body.eventKey, wholeLearnerShareEventKey(requestId, c.body.parentId));
    assert.equal(c.body.category, "learner_sharing");
    assert.equal(c.body.template, "whole_learner_reflection_shared");
    assert.equal(JSON.stringify(c.body).includes(PRIVATE_WORDS), false);
  }
  rows = await shareRows(sessionId);
  assert.equal(rows[0].state, "delivered");
  assert.deepEqual([...rows[0].deliveredTo].sort(), [fam.parentId, accepted].sort());
  assert.ok(rows[0].deliveredAt);
  assert.equal(rows[0].lastError, null);
  assert.equal((await audits("WHOLE_LEARNER_SHARE_DELIVERED", requestId)).length, 1);
  outbox = await outboxRows(WHOLE_LEARNER_SHARE_EVENT_TYPE, fam.learnerId);
  assert.equal(outbox[0].status, "delivered");

  // A redelivery after `delivered` is a no-op: no further comms call.
  const again = stubComms(() => 200);
  const direct = await learningOutboxDeliverer(db)({
    id: outbox[0].id, tenantId: outbox[0].tenantId, learnerId: outbox[0].learnerId, eventType: outbox[0].eventType, payload: outbox[0].payload,
    audience: outbox[0].audience, targetPath: outbox[0].targetPath, correlationId: null, causationId: null, idempotencyKey: outbox[0].idempotencyKey, attempts: outbox[0].attempts,
  });
  assert.deepEqual(direct, { ok: true });
  assert.equal(again.length, 0);
});

test("BH-04: no learner copy or API response claims delivery until the delivery row is `delivered`", { skip: SKIP }, async (t) => {
  t.after(await leadOutboxDrain(db));
  const fam = await seedFamily();
  const item = await approvedCritiqueItem();
  const { sessionId, step } = await sessionWithCritiqueStep(fam, item);

  const ans = await answer(fam, sessionId, step, critique(true));
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.wholeLearnerShare.state, "pending");
  assert.notEqual(ans.body.wholeLearnerShare.state, "delivered");
  assert.doesNotMatch(JSON.stringify(ans.body), /"delivered"|shared with|has been shared/i);
  // The learner's own read of the session never carries a delivery claim.
  const learnerRead = await call(fam.learnerToken, "GET", `/api/learning/lesson-shell/${sessionId}`);
  assert.equal(learnerRead.status, 200, learnerRead.text);
  assert.doesNotMatch(learnerRead.text, /"delivered"|shared with|has been shared/i);

  // No adult holds read authority (the guardian relationship is gone):
  // the request fails closed — nothing is delivered to anyone, and the
  // failure is a dead letter, audited, never a silent "shared".
  await db.update(dbmod.learners).set({ parentId: (await db.insert(dbmod.users).values({ tenantId: fam.tenantId, name: "X", email: `bh04-x-${randomUUID()}@t.local`, role: "PARENT" } as any).returning())[0].id }).where(orm.eq(dbmod.learners.id, fam.learnerId));
  // That new parent is a guardian; detach it too by pointing the learner at a user in ANOTHER tenant.
  const [foreignTenant] = await db.insert(dbmod.tenants).values({ name: `bh04-foreign-${randomUUID()}`, type: "B2C_FAMILY" } as any).returning();
  const [foreignParent] = await db.insert(dbmod.users).values({ tenantId: foreignTenant.id, name: "F", email: `bh04-f-${randomUUID()}@t.local`, role: "PARENT" } as any).returning();
  await db.update(dbmod.learners).set({ parentId: foreignParent.id }).where(orm.eq(dbmod.learners.id, fam.learnerId));
  process.env.COMMS_SVC_URL = "http://comms.test";
  process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
  const calls = stubComms(() => 200);
  const [outbox] = await outboxRows(WHOLE_LEARNER_SHARE_EVENT_TYPE, fam.learnerId);
  const stats = await drain(outbox.idempotencyKey);
  assert.equal(stats.deadLettered, 1);
  assert.equal(calls.length, 0, "no notice to an adult without read authority");
  const [row] = await shareRows(sessionId);
  assert.equal(row.state, "failed");
  assert.equal(row.lastError, "no_authorized_adult");
  assert.deepEqual(row.deliveredTo, []);
  assert.equal((await audits("WHOLE_LEARNER_SHARE_FAILED", row.id)).length, 1);
});

test("BH-04: shareWithAdult=false stores nothing adult-visible beyond existing mandatory safeguarding (BH-03)", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const item = await approvedCritiqueItem();
  const { sessionId, step } = await sessionWithCritiqueStep(fam, item);

  // A private reflection: no request, no delivery row, no notice, no claim.
  const quiet = await answer(fam, sessionId, step, critique(false));
  assert.equal(quiet.status, 200, JSON.stringify(quiet.body));
  assert.equal(quiet.body.wholeLearnerShare ?? null, null);
  assert.equal((await shareRows(sessionId)).length, 0);
  assert.equal((await outboxRows(WHOLE_LEARNER_SHARE_EVENT_TYPE, fam.learnerId)).length, 0);
  assert.equal((await audits("WHOLE_LEARNER_SHARE_REQUESTED", sessionId)).length, 0);

  // A private reflection that matches the safety route: safeguarding
  // escalates (mandatory, BH-03) — still no share request, no adult notice.
  const { sessionId: s2, step: step2 } = await sessionWithCritiqueStep(fam, item);
  const flagged = await answer(fam, s2, step2, critique(false, "I feel scared and alone"));
  assert.equal(flagged.status, 200, JSON.stringify(flagged.body));
  assert.equal(flagged.body.wholeLearnerShare ?? null, null);
  assert.equal((await shareRows(s2)).length, 0);
  assert.equal((await outboxRows(WHOLE_LEARNER_SHARE_EVENT_TYPE, fam.learnerId)).length, 0);
  assert.equal((await outboxRows(WHOLE_LEARNER_SAFETY_EVENT_TYPE, fam.learnerId)).length, 1, "mandatory safeguarding is independent of sharing");
});
