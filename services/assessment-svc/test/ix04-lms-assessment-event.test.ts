/**
 * IX04 — assessment-svc producer of the LMS activity event (contract §D).
 *
 *   - POST /api/assessments/:id/complete enqueues `assessment.completed`
 *     (audience integration-svc, /internal/lms/events, key
 *     lms:assessment.completed:<attemptId>) in the SAME transaction as the
 *     COMPLETED flip: an outbox failure leaves the attempt IN_PROGRESS and no
 *     row; a repeated complete adds no second row;
 *   - masteryScore = correct / responses across domainScores, basis
 *     assessment_fraction_correct; skillMastery for scoped skills that are
 *     scored domains — ONLY for server-scored attempts; the generic route's
 *     client-asserted correctness posts completion only (review fix), and a
 *     zero-response attempt enqueues nothing;
 *   - activity.assessmentId = metadata.assessmentKey when it is a
 *     server-defined `skill-check:<subject>` AND the attempt is
 *     server-scored, else the attempt type; a client-scored attempt that
 *     claims a skill check (by key or type) enqueues nothing;
 *   - any 5xx / 408 / 429 / network failure retries, other 4xx dead-letter;
 *   - the payload is allowlisted — attempt metadata carrying xp, chapter
 *     results, accommodations, names… never reaches it;
 *   - the drain routes integration-svc with the tenant header and fails
 *     closed in production without INTEGRATION_SVC_URL.
 *
 * Unit cases run anywhere; DB cases need AIVO_TEST_DATABASE_URL/DATABASE_URL.
 */
import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import Fastify from "fastify";
import { getTableName, sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import {
  LMS_ACTIVITY_KEYS,
  LMS_PAYLOAD_KEYS,
  attemptFractionCorrect,
  buildLmsActivityEventPayload,
  emitAssessmentCompletedLmsEvent,
  findForbiddenLmsField,
  isServerDefinedAssessmentKey,
  lmsAssessmentActivityId,
} from "../src/services/lms-activity-event.js";
import { deliverAssessmentOutboxRow } from "../src/services/outbox-delivery.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const ATTEMPT = "33333333-3333-4333-8333-333333333333";

const POLLUTION = {
  accommodations: ["extended_time"],
  functioningLevel: "EMERGING",
  iepGoals: ["g1"],
  section504: true,
  disability: "x",
  sensoryProfile: { noise: "low" },
  deliveryBand: "2",
  gradeBand: "4",
  gradeLevel: "4",
  name: "Maya Example",
  email: "maya@example.test",
  notes: "free text",
  answer: "42",
  xpEarned: 30,
  stars: 3,
  problemsCorrect: 4,
  chapterResults: [{ domain: "math", correct: 3, total: 4 }],
  totalCorrect: 3,
};
const FORBIDDEN_NAMES = Object.keys(POLLUTION).filter((k) => !["chapterResults", "totalCorrect"].includes(k));

function allKeys(value: unknown, out: string[] = [], path = ""): string[] {
  if (!value || typeof value !== "object") return out;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (path === "" && k === "skillMastery") continue;
    out.push(k);
    allKeys(v, out, path ? `${path}.${k}` : k);
  }
  return out;
}

function assertClean(payload: any) {
  assert.equal(findForbiddenLmsField(payload), null, JSON.stringify(payload));
  const keys = allKeys(payload);
  for (const k of [...FORBIDDEN_NAMES, "chapterResults", "totalCorrect", "domainScores", "metadata", "type", "mode"]) {
    assert.ok(!keys.includes(k), `${k} leaked: ${JSON.stringify(payload)}`);
  }
  for (const k of Object.keys(payload)) assert.ok((LMS_PAYLOAD_KEYS as readonly string[]).includes(k), `unexpected ${k}`);
  for (const k of Object.keys(payload.activity ?? {})) {
    assert.ok((LMS_ACTIVITY_KEYS as readonly string[]).includes(k), `unexpected activity.${k}`);
  }
}

function fakeTx() {
  const inserted: Array<Record<string, any>> = [];
  return {
    inserted,
    tx: {
      insert: () => ({
        values: (v: Record<string, any>) => ({
          onConflictDoNothing: () => ({
            returning: async () => {
              inserted.push(v);
              return [{ id: "row-1" }];
            },
          }),
        }),
      }),
      select: () => ({}),
      update: () => ({}),
    },
  };
}

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const k of ["INTEGRATION_SVC_URL", "NODE_ENV", "INTERNAL_SERVICE_TOKEN"]) {
    if (originalEnv[k] === undefined) delete process.env[k];
    else process.env[k] = originalEnv[k];
  }
});

// ---------------------------------------------------------------------------
// Unit
// ---------------------------------------------------------------------------

test("IX04 assessment event (server-scored attempt): scaled score + per-skill mastery from domainScores; polluted metadata never survives", async () => {
  const { tx, inserted } = fakeTx();
  await emitAssessmentCompletedLmsEvent(tx as any, {
    id: ATTEMPT,
    tenantId: TENANT,
    learnerId: LEARNER,
    type: "skill_check",
    completedAt: new Date("2026-10-25T12:00:00.000Z"),
    domainScores: { "math.frac": { correct: 3, total: 4 }, general: { correct: 1, total: 4 } },
    metadata: { ...POLLUTION, assessmentKey: "skill-check:math", skillIds: ["math.frac", "math.none"], lmsAssignmentId: "44444444-4444-4444-8444-444444444444" },
    responseCount: 8,
    correctnessSource: "server",
  });
  assert.equal(inserted.length, 1);
  const row = inserted[0]!;
  assert.equal(row.audience, "integration-svc");
  assert.equal(row.targetPath, "/internal/lms/events");
  assert.equal(row.eventType, "assessment.completed");
  assert.equal(row.aggregateType, "assessment_attempt");
  assert.equal(row.sourceService, "assessment-svc");
  assert.equal(row.idempotencyKey, `lms:assessment.completed:${ATTEMPT}`);
  assert.deepEqual(row.payload, {
    schema: "aivo.lms-activity-event/1",
    eventType: "assessment.completed",
    sourceEventId: ATTEMPT,
    tenantId: TENANT,
    learnerId: LEARNER,
    occurredAt: "2026-10-25T12:00:00.000Z",
    activity: {
      skillIds: ["math.frac", "math.none"],
      assessmentId: "skill-check:math",
      lmsAssignmentId: "44444444-4444-4444-8444-444444444444",
    },
    completion: "completed",
    masteryScore: 0.5,
    skillMastery: { "math.frac": 0.75 },
    masteryBasis: "assessment_fraction_correct",
  });
  assertClean(row.payload);
});

test("IX04 assessment event: zero-response attempts enqueue nothing — not even completion credit", async () => {
  const { tx, inserted } = fakeTx();
  for (const responseCount of [0, Number.NaN, undefined as unknown as number]) {
    const r = await emitAssessmentCompletedLmsEvent(tx as any, {
      id: ATTEMPT, tenantId: TENANT, learnerId: LEARNER, type: "skill-check:math",
      domainScores: {}, metadata: { assessmentKey: "skill-check:math" }, responseCount, correctnessSource: "server",
    });
    assert.equal(r.enqueued, false);
  }
  assert.equal(inserted.length, 0);
  assert.equal(attemptFractionCorrect({ a: { correct: 5, total: 2 } }), 1, "correct is capped at total");
  assert.equal(attemptFractionCorrect(null), undefined);
});

test("IX04 assessment event: client-asserted correctness posts completion ONLY (default and explicit), even at 100% correct", async () => {
  for (const correctnessSource of [undefined, "client"] as const) {
    const { tx, inserted } = fakeTx();
    await emitAssessmentCompletedLmsEvent(tx as any, {
      id: ATTEMPT, tenantId: TENANT, learnerId: LEARNER, type: "unit_quiz",
      domainScores: { "math.frac": { correct: 4, total: 4 } },
      metadata: { skillIds: ["math.frac"] },
      responseCount: 4,
      ...(correctnessSource ? { correctnessSource } : {}),
    });
    assert.equal(inserted.length, 1);
    const p = inserted[0]!.payload;
    for (const k of ["masteryScore", "skillMastery", "masteryBasis"]) assert.equal(k in p, false, `${correctnessSource}:${k}`);
    assert.equal(p.activity.assessmentId, "unit_quiz");
    assertClean(p);
  }
});

test("IX04 assessment event: a client-scored attempt claiming a server-defined skill check (by key or by type) enqueues NOTHING", async () => {
  const claims = [
    { type: "anything", metadata: { assessmentKey: "skill-check:math" } },
    { type: "skill-check:math", metadata: {} },
    { type: "skill-check:Not Valid", metadata: {} },
  ];
  for (const correctnessSource of [undefined, "client"] as const) {
    for (const claim of claims) {
      const { tx, inserted } = fakeTx();
      const r = await emitAssessmentCompletedLmsEvent(tx as any, {
        id: ATTEMPT, tenantId: TENANT, learnerId: LEARNER, ...claim,
        domainScores: { general: { correct: 1, total: 1 } }, responseCount: 1,
        ...(correctnessSource ? { correctnessSource } : {}),
      });
      assert.equal(r.enqueued, false, `${correctnessSource}:${JSON.stringify(claim)}`);
      assert.equal(inserted.length, 0);
    }
  }
  assert.equal(lmsAssessmentActivityId({ type: "skill-check:math", metadata: {}, correctnessSource: "server" }), "skill-check:math");
  assert.equal(lmsAssessmentActivityId({ type: "x", metadata: { assessmentKey: "skill-check:math" }, correctnessSource: "server" }), "skill-check:math");
  assert.equal(lmsAssessmentActivityId({ type: "skill-check:Bad Key", metadata: {}, correctnessSource: "server" }), null);
  assert.equal(lmsAssessmentActivityId({ type: "baseline", metadata: { assessmentKey: "tutor:x" } }), "baseline");
});

test("IX04 assessment event: only a server-defined skill-check key is an activity id; anything else falls back to the attempt type", async () => {
  assert.equal(isServerDefinedAssessmentKey("skill-check:math"), true);
  assert.equal(isServerDefinedAssessmentKey("skill-check:physical-education"), true);
  for (const bad of ["tutor:math-tutor", "math.frac", "skill-check:", "skill-check:Math Club", "skill-check:../x", 7, null]) {
    assert.equal(isServerDefinedAssessmentKey(bad), false, String(bad));
  }
  const { tx, inserted } = fakeTx();
  await emitAssessmentCompletedLmsEvent(tx as any, {
    id: ATTEMPT, tenantId: TENANT, learnerId: LEARNER, type: "baseline",
    domainScores: { general: { correct: 1, total: 1 } }, metadata: { assessmentKey: "tutor:math-tutor" }, responseCount: 1,
  });
  assert.deepEqual(inserted[0]!.payload.activity, { assessmentId: "baseline" });
  assertClean(inserted[0]!.payload);
});

test("IX04 builder: homework type strips mastery fields; forbidden top-level input never survives", () => {
  const p = buildLmsActivityEventPayload({
    ...(POLLUTION as any),
    eventType: "homework.session.completed",
    sourceEventId: ATTEMPT,
    tenantId: TENANT,
    learnerId: LEARNER,
    occurredAt: new Date(),
    masteryScore: 0.9,
    skillMastery: { s: 0.9 },
    masteryBasis: "assessment_fraction_correct",
  } as any)!;
  for (const k of ["masteryScore", "skillMastery", "masteryBasis"]) assert.equal(k in p, false, k);
  assertClean(p);
});

function lmsRow(payload: unknown) {
  return {
    id: "o-1", tenantId: TENANT, learnerId: LEARNER, eventType: "assessment.completed", payload,
    audience: "integration-svc", targetPath: "/internal/lms/events", correlationId: null, causationId: null,
    idempotencyKey: `lms:assessment.completed:${ATTEMPT}`, attempts: 0, maxAttempts: 8,
  } as any;
}

test("IX04 deliver: integration-svc rows POST the bare payload with tenant + service headers; 503 retries; 422 dead-letters; prod without URL fails closed", async () => {
  process.env.INTEGRATION_SVC_URL = "http://integration.test:3068";
  process.env.INTERNAL_SERVICE_TOKEN = "ix04-test-token";
  const payload = buildLmsActivityEventPayload({ eventType: "assessment.completed", sourceEventId: ATTEMPT, tenantId: TENANT, learnerId: LEARNER, occurredAt: new Date(), masteryScore: 0.5, masteryBasis: "assessment_fraction_correct" })!;
  let seen: any = null;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen = { url: String(url), headers: init.headers, body: JSON.parse(String(init.body)) };
    return new Response(JSON.stringify({ matched: 1, recorded: 1 }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  assert.deepEqual(await deliverAssessmentOutboxRow(lmsRow(payload)), { ok: true });
  assert.equal(seen.url, "http://integration.test:3068/internal/lms/events");
  assert.equal(seen.headers["x-tenant-id"], TENANT);
  assert.equal(seen.headers["x-aivo-audience"], "integration-svc");
  assert.equal(seen.headers["x-idempotency-key"], `lms:assessment.completed:${ATTEMPT}`);
  assert.ok(seen.headers["x-service-token"]);
  assert.deepEqual(seen.body, payload);

  globalThis.fetch = (async () => new Response("{}", { status: 503 })) as unknown as typeof fetch;
  const r503 = await deliverAssessmentOutboxRow(lmsRow(payload));
  assert.equal(r503.ok, false);
  assert.equal((r503 as any).retryable, true);
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "forbidden_field" }), { status: 422 })) as unknown as typeof fetch;
  const r422 = await deliverAssessmentOutboxRow(lmsRow(payload));
  assert.equal(r422.ok, false);
  assert.equal((r422 as any).retryable, false);
  // Any intake 5xx (the shared client alone dead-letters 500/501/505), 408
  // and network failures retry; other 4xx dead-letter.
  for (const status of [500, 501, 505, 408, 429]) {
    globalThis.fetch = (async () => new Response("{}", { status })) as unknown as typeof fetch;
    const r = await deliverAssessmentOutboxRow(lmsRow(payload));
    assert.equal(r.ok, false);
    assert.equal((r as any).retryable, true, `status ${status} must retry`);
  }
  for (const status of [400, 401, 404]) {
    globalThis.fetch = (async () => new Response("{}", { status })) as unknown as typeof fetch;
    const r = await deliverAssessmentOutboxRow(lmsRow(payload));
    assert.equal((r as any).retryable, false, `status ${status} dead-letters`);
  }
  globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
  const rNet = await deliverAssessmentOutboxRow(lmsRow(payload));
  assert.equal((rNet as any).retryable, true, "network failure retries");

  delete process.env.INTEGRATION_SVC_URL;
  process.env.NODE_ENV = "production";
  let called = false;
  globalThis.fetch = (async () => { called = true; return new Response("{}"); }) as unknown as typeof fetch;
  assert.deepEqual(await deliverAssessmentOutboxRow(lmsRow(payload)), {
    ok: false, error: "unroutable_audience:integration-svc", retryable: false,
  });
  assert.equal(called, false);
});

// ---------------------------------------------------------------------------
// Real Postgres
// ---------------------------------------------------------------------------

let app: FastifyInstance;
let failingApp: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
const tenantId = randomUUID();
const ids = { learner: "", parent: "" };
let parentToken = "";

/** The real db, except every transaction's outbox insert throws. */
function outboxFailingDb(real: any): any {
  const wrapTx = (tx: any) =>
    new Proxy(tx, {
      get(target, prop) {
        if (prop === "insert") {
          return (table: any) => {
            if (getTableName(table) === "adaptive_event_outbox") throw new Error("synthetic outbox failure");
            return target.insert(table);
          };
        }
        const v = target[prop];
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
  return new Proxy(real, {
    get(target, prop) {
      if (prop === "transaction") return (fn: (tx: any) => Promise<unknown>) => target.transaction((tx: any) => fn(wrapTx(tx)));
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, learners } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const { registerAssessmentRoutes } = await import("../src/routes/assessments.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();
  failingApp = Fastify({ logger: false });
  failingApp.decorate("db", outboxFailingDb(db));
  await registerAssessmentRoutes(failingApp);
  await failingApp.ready();

  await db.insert(tenants).values({ id: tenantId, name: "IX04 Assess", type: "B2C_FAMILY" } as any);
  const mk = async (role: string, label: string) => {
    const [u] = await db.insert(users).values({ tenantId, name: `IX04 ${label}`, role, email: `ix04a-${label}-${randomUUID()}@test.local` } as any).returning();
    return u.id as string;
  };
  ids.parent = await mk("PARENT", "parent");
  const kid = await mk("LEARNER", "kid");
  const [learner] = await db.insert(learners).values({ tenantId, userId: kid, parentId: ids.parent, name: "IX04 Kid", gradeLevel: "3" } as any).returning();
  ids.learner = learner.id;
  parentToken = await signJWT({ sub: ids.parent, role: "PARENT", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${ids.learner}`);
  await db.execute(sql`DELETE FROM assessment_responses WHERE attempt_id IN (SELECT id FROM assessment_attempts WHERE learner_id = ${ids.learner})`);
  await db.execute(sql`DELETE FROM assessment_attempts WHERE learner_id = ${ids.learner}`);
  await db.execute(sql`DELETE FROM learners WHERE id = ${ids.learner}`);
  await db.execute(sql`DELETE FROM users WHERE tenant_id = ${tenantId}`);
  await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`);
  await app?.close();
  await failingApp?.close();
  if (teardown) await teardown();
});

const post = (target: FastifyInstance, url: string, payload: unknown) =>
  target.inject({ method: "POST", url, headers: { authorization: `Bearer ${parentToken}` }, payload: payload as any });

async function rows(query: ReturnType<typeof sql>): Promise<any[]> {
  const result: any = await db.execute(query);
  return Array.isArray(result) ? result : result.rows;
}

const lmsRowsFor = (attemptId: string) =>
  rows(sql`SELECT * FROM adaptive_event_outbox WHERE idempotency_key = ${`lms:assessment.completed:${attemptId}`}`);

test("IX04 DB: complete commits the attempt and its LMS row together; an outbox failure commits neither; a replay adds nothing", { skip: SKIP }, async () => {
  const lmsAssignmentId = randomUUID();
  const start = await post(app, "/api/assessments", {
    learnerId: ids.learner,
    type: "skill_check",
    mode: "STANDARD",
    skillIds: ["math.frac"],
    lmsAssignmentId,
  });
  assert.equal(start.statusCode, 201, start.body);
  const attemptId = start.json().id as string;
  for (const [i, [domain, correct]] of ([["math.frac", 1], ["math.frac", 1], ["math.frac", 0], ["general", 1]] as const).entries()) {
    const r = await post(app, `/api/assessments/${attemptId}/responses`, { questionId: `q-${i}`, domain, response: { answer: "x" }, correct });
    assert.equal(r.statusCode, 200, r.body);
  }

  // Outbox insert fails inside the completion tx → the COMPLETED flip rolls back.
  const crash = await post(failingApp, `/api/assessments/${attemptId}/complete`, {});
  assert.equal(crash.statusCode, 500, crash.body);
  const [stillOpen] = await rows(sql`SELECT status FROM assessment_attempts WHERE id = ${attemptId}`);
  assert.equal(stillOpen.status, "IN_PROGRESS", "no COMPLETED attempt without its LMS event");
  assert.equal((await lmsRowsFor(attemptId)).length, 0);

  const done = await post(app, `/api/assessments/${attemptId}/complete`, {});
  assert.equal(done.statusCode, 200, done.body);
  const [completed] = await rows(sql`SELECT status FROM assessment_attempts WHERE id = ${attemptId}`);
  assert.equal(completed.status, "COMPLETED");
  const lms = await lmsRowsFor(attemptId);
  assert.equal(lms.length, 1);
  const row = lms[0];
  assert.equal(row.audience, "integration-svc");
  assert.equal(row.target_path, "/internal/lms/events");
  assert.equal(row.source_service, "assessment-svc");
  assert.equal(row.tenant_id, tenantId);
  assert.equal(row.learner_id, ids.learner);
  const p = row.payload;
  assert.equal(p.eventType, "assessment.completed");
  assert.equal(p.sourceEventId, attemptId);
  assert.deepEqual(p.activity, { skillIds: ["math.frac"], assessmentId: "skill_check", lmsAssignmentId });
  // The responses route stores the caller's own `correct` flag, so the
  // event is completion ONLY — a learner-asserted 3/4 never becomes a score.
  for (const k of ["masteryScore", "skillMastery", "masteryBasis"]) assert.equal(k in p, false, k);
  assert.deepEqual(Object.keys(p).sort(), ["activity", "completion", "eventType", "learnerId", "occurredAt", "schema", "sourceEventId", "tenantId"]);
  assertClean(p);

  const again = await post(app, `/api/assessments/${attemptId}/complete`, {});
  assert.equal(again.statusCode, 200, again.body);
  assert.equal((await lmsRowsFor(attemptId)).length, 1, "idempotent per attempt");
});

test("IX04 DB: start → complete with no response completes the attempt but enqueues no LMS row", { skip: SKIP }, async () => {
  const start = await post(app, "/api/assessments", {
    learnerId: ids.learner, type: "anything", mode: "STANDARD", assessmentKey: "skill-check:math",
  });
  assert.equal(start.statusCode, 201, start.body);
  const attemptId = start.json().id as string;
  const done = await post(app, `/api/assessments/${attemptId}/complete`, {});
  assert.equal(done.statusCode, 200, done.body);
  const [completed] = await rows(sql`SELECT status FROM assessment_attempts WHERE id = ${attemptId}`);
  assert.equal(completed.status, "COMPLETED");
  assert.equal((await lmsRowsFor(attemptId)).length, 0, "no work → nothing posts, not even completion credit");
});

test("IX04 DB: a client-scored attempt claiming a skill check (key or type) completes with responses but enqueues no LMS row", { skip: SKIP }, async () => {
  for (const startBody of [
    { type: "anything", assessmentKey: "skill-check:math" },
    { type: "skill-check:math" },
  ]) {
    const start = await post(app, "/api/assessments", { learnerId: ids.learner, mode: "STANDARD", ...startBody });
    assert.equal(start.statusCode, 201, start.body);
    const attemptId = start.json().id as string;
    const r = await post(app, `/api/assessments/${attemptId}/responses`, { questionId: "q-1", domain: "general", response: { answer: "x" }, correct: 1 });
    assert.equal(r.statusCode, 200, r.body);
    const done = await post(app, `/api/assessments/${attemptId}/complete`, {});
    assert.equal(done.statusCode, 200, done.body);
    const [completed] = await rows(sql`SELECT status FROM assessment_attempts WHERE id = ${attemptId}`);
    assert.equal(completed.status, "COMPLETED");
    assert.equal((await lmsRowsFor(attemptId)).length, 0, `hand-built skill-check claim posts nothing: ${JSON.stringify(startBody)}`);
  }
});

test("IX04 DB: start metadata keeps ids only — free text / malformed LMS fields are not recorded", { skip: SKIP }, async () => {
  const start = await post(app, "/api/assessments", {
    learnerId: ids.learner,
    type: "skill_check",
    mode: "STANDARD",
    assessmentKey: "has spaces and <b>markup</b>",
    skillIds: ["ok.skill", "bad skill!"],
    lmsAssignmentId: "not-a-uuid",
  });
  assert.equal(start.statusCode, 201, start.body);
  const [row] = await rows(sql`SELECT metadata FROM assessment_attempts WHERE id = ${start.json().id}`);
  assert.deepEqual(row.metadata, { skillIds: ["ok.skill"] });
});
