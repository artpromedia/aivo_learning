/**
 * IX04 — learning-svc producer of the LMS activity event (contract §D).
 *
 *   - the payload is built from an explicit allowlist: exactly the contract
 *     keys, and none of the forbidden fields even when the source data (the
 *     BX04 lesson-completed payload, a polluted activity object) carries them;
 *   - homework-mode completions carry NO mastery field at all;
 *   - the row is enqueued on the completion's own transaction (rollback
 *     leaves nothing) and is idempotent per session;
 *   - mastery = learner_skill_mastery.p_mastery read in-tx, tenant-scoped;
 *     when no BKT row exists, the session's own number per graph skill
 *     (`lms.sessionSkillMastery`, graph skills only) with basis
 *     session_mastery_fold; BKT always wins when it has a row. A real
 *     lesson-shell completion passes the fold only for a skill that started
 *     from its OWN evidence; any other start (the neutral prior, the
 *     brain's subject aggregate — the clone template's 0.0 for a new
 *     learner) passes the skill's own solo accuracy (first try, no hint),
 *     so all-correct posts 1 and all-wrong or right-only-after-a-miss
 *     posts 0, never 0.625 / 0.375 / 0.25 (a practice_only template passes
 *     none, so its event carries no score);
 *   - any 5xx / 408 / 429 / network failure from the intake retries; other
 *     4xx dead-letter;
 *   - the drain routes audience integration-svc to INTEGRATION_SVC_URL with
 *     the tenant header, and fails closed (dead-letter) in production when
 *     the URL is unset.
 *
 * Unit cases run anywhere; the DB cases need DATABASE_URL (dbSuiteSkip).
 */
import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  LMS_PAYLOAD_KEYS,
  LMS_ACTIVITY_KEYS,
  buildLmsActivityEventPayload,
  emitLessonLmsActivityEvent,
  findForbiddenLmsField,
} from "../src/services/lms-activity-event.js";
import {
  deliverLearningOutboxRow,
  emitLessonCompletedEvent,
  type LessonCompletedEventPayload,
} from "../src/services/mastery-signal-emitter.js";
// Answers here are sent by authored choice position; choice-shuffle/v1 has its own suite (ls4-choice-shuffle).
process.env.LESSON_CHOICE_SHUFFLE ??= "off";

const SKIP = dbSuiteSkip();

const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const SESSION = "33333333-3333-4333-8333-333333333333";

/** Every field the contract forbids, at the top level and nested. */
const POLLUTION = {
  accommodations: ["extended_time"],
  functioningLevel: "EMERGING",
  iepGoals: ["g1"],
  iep_status: "active",
  section504: true,
  plan504: true,
  disability: "x",
  diagnoses: ["y"],
  sensoryProfile: { noise: "low" },
  deliveryBand: "2",
  deliveryLevel: "2",
  gradeBand: "4",
  enrolledGrade: "4",
  gradeLevel: "4",
  name: "Maya Example",
  firstName: "Maya",
  lastName: "Example",
  displayName: "Maya E.",
  email: "maya@example.test",
  notes: "free text",
  comment: "free text",
  reason: "free text",
  prompt: "free text",
  answer: "42",
  transcript: "free text",
  independentCorrect: 3,
  supportedSteps: 2,
  problemsCorrect: 4,
  stars: 3,
  xpEarned: 30,
};

const bx04Payload = (over: Partial<LessonCompletedEventPayload> = {}): LessonCompletedEventPayload => ({
  sessionId: SESSION,
  tenantId: TENANT,
  learnerId: LEARNER,
  tutorSlug: "nova",
  subjectKey: "math",
  mode: "lesson",
  independentCorrect: 4,
  supportedSteps: 1,
  graphSkillIds: ["ccss-math.3.NF.A.1"],
  firstTimeSkill: true,
  servedRole: "target",
  deliveryBand: "2",
  gradeBand: "4",
  stars: 3,
  ...over,
});

/** Recording fake: insert chain + a select chain answering `rows`. */
function fakeTx(masteryRows: Array<{ skillId: string; pMastery: number }> = []) {
  const inserted: Array<Record<string, any>> = [];
  const keys = new Set<string>();
  const tx = {
    insert: () => ({
      values: (v: Record<string, any>) => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            if (keys.has(v.idempotencyKey)) return [];
            keys.add(v.idempotencyKey);
            inserted.push(v);
            return [{ id: `row-${inserted.length}` }];
          },
        }),
      }),
    }),
    select: () => ({ from: () => ({ where: async () => masteryRows }) }),
    update: () => ({}),
  };
  return { tx, inserted };
}

function allKeys(value: unknown, out: string[] = [], path = ""): string[] {
  if (!value || typeof value !== "object") return out;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (path === "" && k === "skillMastery") continue; // skill ids are data
    out.push(k);
    allKeys(v, out, path ? `${path}.${k}` : k);
  }
  return out;
}

function assertClean(payload: unknown) {
  assert.equal(findForbiddenLmsField(payload), null, `forbidden field in ${JSON.stringify(payload)}`);
  const keys = allKeys(payload);
  for (const forbidden of Object.keys(POLLUTION)) {
    assert.ok(!keys.includes(forbidden), `${forbidden} leaked: ${JSON.stringify(payload)}`);
  }
  const top = Object.keys(payload as object);
  for (const k of top) assert.ok((LMS_PAYLOAD_KEYS as readonly string[]).includes(k), `unexpected key ${k}`);
  for (const k of Object.keys((payload as any).activity ?? {})) {
    assert.ok((LMS_ACTIVITY_KEYS as readonly string[]).includes(k), `unexpected activity key ${k}`);
  }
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
// Builder (allowlist)
// ---------------------------------------------------------------------------

test("IX04 builder: exact contract keys; forbidden fields in the source never survive", () => {
  const payload = buildLmsActivityEventPayload({
    ...(POLLUTION as any),
    eventType: "learning.lesson_completed",
    sourceEventId: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    occurredAt: new Date("2026-10-25T12:00:00.000Z"),
    activity: { tutorSlug: "nova", unitId: "unit-7", skillIds: ["ccss-math.3.NF.A.1"], ...(POLLUTION as any) },
    masteryScore: 0.72,
    skillMastery: { "ccss-math.3.NF.A.1": 0.72 },
    masteryBasis: "bkt_p_mastery",
  } as any)!;
  assert.ok(payload);
  assert.deepEqual(Object.keys(payload).sort(), [...LMS_PAYLOAD_KEYS].sort());
  assert.deepEqual(payload.activity, { tutorSlug: "nova", unitId: "unit-7", skillIds: ["ccss-math.3.NF.A.1"] });
  assert.equal(payload.schema, "aivo.lms-activity-event/1");
  assert.equal(payload.completion, "completed");
  assert.equal(payload.occurredAt, "2026-10-25T12:00:00.000Z");
  assertClean(payload);
});

test("IX04 builder: homework events carry no masteryScore / skillMastery / masteryBasis even when given", () => {
  const payload = buildLmsActivityEventPayload({
    eventType: "homework.session.completed",
    sourceEventId: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    occurredAt: new Date(),
    activity: { tutorSlug: "nova", homeworkAssignmentId: randomUUID() },
    masteryScore: 0.9,
    skillMastery: { "ccss-math.3.NF.A.1": 0.9 },
    masteryBasis: "bkt_p_mastery",
  })!;
  assert.ok(payload);
  assert.equal("masteryScore" in payload, false);
  assert.equal("skillMastery" in payload, false);
  assert.equal("masteryBasis" in payload, false);
  assertClean(payload);
});

test("IX04 builder: out-of-range mastery, free-text ids and malformed identities are dropped, never forwarded", () => {
  const base = { eventType: "learning.lesson_completed" as const, sourceEventId: SESSION, tenantId: TENANT, learnerId: LEARNER, occurredAt: new Date() };
  const p = buildLmsActivityEventPayload({
    ...base,
    activity: { tutorSlug: "has spaces <b>", skillIds: ["ok.skill", "bad skill!"], lmsAssignmentId: "not-a-uuid" },
    masteryScore: 1.7,
    skillMastery: { "ok.skill": Number.NaN, "other.skill": -0.2, "good.skill": 0.4 },
    masteryBasis: "vibes" as any,
  })!;
  assert.deepEqual(p.activity, { skillIds: ["ok.skill"] });
  assert.equal("masteryScore" in p, false);
  assert.deepEqual(p.skillMastery, { "good.skill": 0.4 });
  assert.equal("masteryBasis" in p, false, "an unknown basis is never forwarded");
  assert.equal(buildLmsActivityEventPayload({ ...base, tenantId: "nope" }), null);
  assert.equal(buildLmsActivityEventPayload({ ...base, learnerId: "nope" }), null);
  assert.equal(buildLmsActivityEventPayload({ ...base, occurredAt: "not a date" }), null);
});

// ---------------------------------------------------------------------------
// emitLessonCompletedEvent → second outbox row
// ---------------------------------------------------------------------------

test("IX04 emitLessonCompletedEvent: enqueues the LMS row beside the reward row, built from ids + in-tx mastery only", async () => {
  const { tx, inserted } = fakeTx([{ skillId: "ccss-math.3.NF.A.1", pMastery: 0.81 }]);
  const polluted = { ...bx04Payload(), ...(POLLUTION as any) } as LessonCompletedEventPayload;
  await emitLessonCompletedEvent({
    db: tx as any,
    payload: polluted,
    lms: { occurredAt: new Date("2026-10-25T12:00:00.000Z"), unitId: "unit-7" },
  });
  assert.deepEqual(inserted.map((r) => r.idempotencyKey), [
    `lesson-completed:${SESSION}`,
    `lms:learning.lesson_completed:${SESSION}`,
  ]);
  const lms = inserted[1]!;
  assert.equal(lms.audience, "integration-svc");
  assert.equal(lms.targetPath, "/internal/lms/events");
  assert.equal(lms.eventType, "learning.lesson_completed");
  assert.equal(lms.sourceService, "learning-svc");
  assert.equal(lms.aggregateType, "lesson_session");
  assert.equal(lms.aggregateId, SESSION);
  assert.equal(lms.tenantId, TENANT);
  assert.equal(lms.learnerId, LEARNER);
  assert.deepEqual(lms.payload, {
    schema: "aivo.lms-activity-event/1",
    eventType: "learning.lesson_completed",
    sourceEventId: SESSION,
    tenantId: TENANT,
    learnerId: LEARNER,
    occurredAt: "2026-10-25T12:00:00.000Z",
    activity: { tutorSlug: "nova", unitId: "unit-7", skillIds: ["ccss-math.3.NF.A.1"] },
    completion: "completed",
    masteryScore: 0.81,
    skillMastery: { "ccss-math.3.NF.A.1": 0.81 },
    masteryBasis: "bkt_p_mastery",
  });
  assertClean(lms.payload);
});

test("IX04 emitLessonCompletedEvent: no mastery row → no mastery fields (never a fabricated score); replay is idempotent", async () => {
  const { tx, inserted } = fakeTx([]);
  await emitLessonCompletedEvent({ db: tx as any, payload: bx04Payload() });
  await emitLessonCompletedEvent({ db: tx as any, payload: bx04Payload() });
  const lmsRows = inserted.filter((r) => r.audience === "integration-svc");
  assert.equal(lmsRows.length, 1, "one LMS row per session, however often completion replays");
  const p = lmsRows[0]!.payload;
  assert.equal("masteryScore" in p, false);
  assert.equal("skillMastery" in p, false);
  assert.equal("masteryBasis" in p, false);
  assertClean(p);
});

test("IX04 emitLessonCompletedEvent: no BKT row → the session's own fold (graph skills only, 0..1) with basis session_mastery_fold", async () => {
  const { tx, inserted } = fakeTx([]);
  await emitLessonCompletedEvent({
    db: tx as any,
    payload: bx04Payload({ graphSkillIds: ["ccss-math.3.NF.A.1", "ccss-math.3.NF.A.2"] }),
    lms: {
      sessionSkillMastery: {
        "ccss-math.3.NF.A.1": 0.7,
        "ccss-math.3.NF.A.2": 0.5,
        "display-code-not-a-session-skill": 0.99,
        "ccss-math.3.NF.A.3": 0.1,
      },
    },
  });
  const p = inserted.find((r) => r.audience === "integration-svc")!.payload;
  assert.deepEqual(p.skillMastery, { "ccss-math.3.NF.A.1": 0.7, "ccss-math.3.NF.A.2": 0.5 });
  assert.equal(p.masteryScore, 0.6);
  assert.equal(p.masteryBasis, "session_mastery_fold");
  assertClean(p);

  // Out-of-range / non-finite fold values are dropped, never clamped into a score.
  const bad = fakeTx([]);
  await emitLessonCompletedEvent({
    db: bad.tx as any,
    payload: bx04Payload(),
    lms: { sessionSkillMastery: { "ccss-math.3.NF.A.1": 1.4 } },
  });
  const pb = bad.inserted.find((r) => r.audience === "integration-svc")!.payload;
  for (const k of ["masteryScore", "skillMastery", "masteryBasis"]) assert.equal(k in pb, false, k);
});

test("IX04 emitLessonCompletedEvent: a BKT row wins over the session fold; homework ignores the fold entirely", async () => {
  const { tx, inserted } = fakeTx([{ skillId: "ccss-math.3.NF.A.1", pMastery: 0.42 }]);
  await emitLessonCompletedEvent({
    db: tx as any,
    payload: bx04Payload(),
    lms: { sessionSkillMastery: { "ccss-math.3.NF.A.1": 0.9 } },
  });
  const p = inserted.find((r) => r.audience === "integration-svc")!.payload;
  assert.deepEqual(p.skillMastery, { "ccss-math.3.NF.A.1": 0.42 });
  assert.equal(p.masteryBasis, "bkt_p_mastery");

  const hw = fakeTx([]);
  await emitLessonCompletedEvent({
    db: hw.tx as any,
    payload: bx04Payload({ mode: "homework" }),
    lms: { sessionSkillMastery: { "ccss-math.3.NF.A.1": 0.9 } },
  });
  const ph = hw.inserted.find((r) => r.audience === "integration-svc")!.payload;
  for (const k of ["masteryScore", "skillMastery", "masteryBasis"]) assert.equal(k in ph, false, k);
});

test("IX04 emitLessonCompletedEvent: homework mode → homework.session.completed with NO mastery even when mastery rows exist", async () => {
  const { tx, inserted } = fakeTx([{ skillId: "ccss-math.3.NF.A.1", pMastery: 0.9 }]);
  await emitLessonCompletedEvent({
    db: tx as any,
    payload: bx04Payload({ mode: "homework" }),
    lms: { lmsAssignmentId: "44444444-4444-4444-8444-444444444444" },
  });
  const lms = inserted.find((r) => r.audience === "integration-svc")!;
  assert.equal(lms.idempotencyKey, `lms:homework.session.completed:${SESSION}`);
  assert.equal(lms.eventType, "homework.session.completed");
  assert.deepEqual(lms.payload.activity, { tutorSlug: "nova", lmsAssignmentId: "44444444-4444-4444-8444-444444444444" });
  for (const k of ["masteryScore", "skillMastery", "masteryBasis"]) assert.equal(k in lms.payload, false, k);
  assertClean(lms.payload);
});

// ---------------------------------------------------------------------------
// Drain delivery
// ---------------------------------------------------------------------------

function lmsRow(payload: Record<string, unknown>) {
  return {
    id: "o-1",
    tenantId: TENANT,
    learnerId: LEARNER,
    eventType: "learning.lesson_completed",
    payload,
    audience: "integration-svc",
    targetPath: "/internal/lms/events",
    correlationId: null,
    causationId: null,
    idempotencyKey: `lms:learning.lesson_completed:${SESSION}`,
    attempts: 0,
    maxAttempts: 8,
  } as any;
}

test("IX04 deliver: integration-svc rows POST the payload itself to INTEGRATION_SVC_URL/internal/lms/events with tenant + service headers", async () => {
  process.env.INTEGRATION_SVC_URL = "http://integration.test:3068/";
  process.env.INTERNAL_SERVICE_TOKEN = "ix04-test-token";
  const payload = buildLmsActivityEventPayload({ eventType: "learning.lesson_completed", sourceEventId: SESSION, tenantId: TENANT, learnerId: LEARNER, occurredAt: new Date() })!;
  let seen: { url: string; headers: Record<string, string>; body: unknown } | null = null;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen = { url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) };
    return new Response(JSON.stringify({ matched: 0, recorded: 0 }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const result = await deliverLearningOutboxRow(lmsRow(payload as any));
  assert.deepEqual(result, { ok: true });
  assert.ok(seen);
  const s = seen as unknown as { url: string; headers: Record<string, string>; body: unknown };
  assert.equal(s.url, "http://integration.test:3068/internal/lms/events");
  assert.equal(s.headers["x-tenant-id"], TENANT);
  assert.equal(s.headers["x-aivo-audience"], "integration-svc");
  assert.equal(s.headers["x-idempotency-key"], `lms:learning.lesson_completed:${SESSION}`);
  assert.ok(s.headers["x-service-token"], "authenticated service call");
  assert.deepEqual(s.body, payload, "the body IS the allowlisted payload — no wrapper, nothing added");
});

test("IX04 deliver: 5xx/408/429/network retry, 422 (forbidden_field) and other 4xx dead-letter, production without INTEGRATION_SVC_URL dead-letters unroutable", async () => {
  process.env.INTEGRATION_SVC_URL = "http://integration.test:3068";
  process.env.INTERNAL_SERVICE_TOKEN = "ix04-test-token";
  const payload = buildLmsActivityEventPayload({ eventType: "learning.lesson_completed", sourceEventId: SESSION, tenantId: TENANT, learnerId: LEARNER, occurredAt: new Date() })!;
  globalThis.fetch = (async () => new Response("{}", { status: 503 })) as unknown as typeof fetch;
  const r503 = await deliverLearningOutboxRow(lmsRow(payload as any));
  assert.equal(r503.ok, false);
  assert.equal((r503 as any).retryable, true);
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "forbidden_field" }), { status: 422 })) as unknown as typeof fetch;
  const r422 = await deliverLearningOutboxRow(lmsRow(payload as any));
  assert.equal(r422.ok, false);
  assert.equal((r422 as any).retryable, false);
  // Any intake 5xx (the shared client alone dead-letters 500/501/505), 408,
  // 429 and network failures retry; other 4xx dead-letter.
  for (const status of [500, 501, 505, 408, 429]) {
    globalThis.fetch = (async () => new Response("{}", { status })) as unknown as typeof fetch;
    const r = await deliverLearningOutboxRow(lmsRow(payload as any));
    assert.equal(r.ok, false);
    assert.equal((r as any).retryable, true, `status ${status} must retry`);
  }
  for (const status of [400, 401, 404]) {
    globalThis.fetch = (async () => new Response("{}", { status })) as unknown as typeof fetch;
    const r = await deliverLearningOutboxRow(lmsRow(payload as any));
    assert.equal((r as any).retryable, false, `status ${status} dead-letters`);
  }
  globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
  assert.equal(((await deliverLearningOutboxRow(lmsRow(payload as any))) as any).retryable, true, "network failure retries");

  delete process.env.INTEGRATION_SVC_URL;
  process.env.NODE_ENV = "production";
  let called = false;
  globalThis.fetch = (async () => { called = true; return new Response("{}", { status: 200 }); }) as unknown as typeof fetch;
  const unset = await deliverLearningOutboxRow(lmsRow(payload as any));
  assert.deepEqual(unset, { ok: false, error: "unroutable_audience:integration-svc", retryable: false });
  assert.equal(called, false, "no localhost default in production");
});

// ---------------------------------------------------------------------------
// Real Postgres
// ---------------------------------------------------------------------------

let app: any;
let db: any;
let closeDb: any;

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});
after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function seedLearner(opts: { masteryLevels?: Record<string, number> } = {}) {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = { grade_band: "3", delivery_level: "3", delivery_levels: { math: "3" }, delivery_levels_status: { math: "placed" } };
  const [t] = await db.insert(tenants).values({ name: `ix04-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [other] = await db.insert(tenants).values({ name: `ix04-other-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "IX04 Parent", email: `ix04-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "IX04 Learner", email: `ix04-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "IX04 Learner", gradeLevel: "3", curriculumAlignment: alignment } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: opts.masteryLevels ?? {},
    functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: ["extended_time"],
    curriculumAlignment: alignment, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: { math: 0 } } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  const token = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id as string, otherTenantId: other.id as string, learner, token };
}

const OBJECTIVE = "ccss-math.3.NF.A.1";

async function lmsRows(learnerId: string) {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  return db
    .select()
    .from(adaptiveEventOutbox)
    .where(and(eq(adaptiveEventOutbox.learnerId, learnerId), eq(adaptiveEventOutbox.audience, "integration-svc")));
}

test("IX04 DB: a real lesson-shell completion commits the LMS row with the session, carries in-tx BKT mastery, and a replay adds nothing", { skip: SKIP }, async () => {
  const { tenantId, learner, token } = await seedLearner();
  const headers = { authorization: `Bearer ${token}` };
  const { learnerSkillMastery, lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.insert(learnerSkillMastery).values({ learnerId: learner.id, tenantId, skillId: OBJECTIVE, subject: "math", pMastery: 0.64 } as any);

  const prep = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers,
    payload: { learnerId: learner.id, tutorSlug: "nova", mode: "lesson", startFresh: true, objectiveGraphSkillId: OBJECTIVE },
  });
  assert.equal(prep.statusCode, 200, prep.body);
  const sessionId = prep.json().sessionId as string;
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const shell = (row.sessionData as any).lessonShell;
  assert.ok((shell.graphSkillIds ?? []).includes(OBJECTIVE), `served graph skills: ${JSON.stringify(shell.graphSkillIds)}`);
  assert.equal((await lmsRows(learner.id)).length, 0, "nothing before completion");

  const { correctAnswerFor } = await import("@aivo/lesson-shell");
  for (const step of shell.lesson.steps) {
    const r = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/answer`,
      headers,
      payload: { stepId: step.id, response: correctAnswerFor(step) as Record<string, unknown>, hintsUsed: 0, inputMode: "tap", clientEventId: `ix04-${sessionId}-${step.id}` },
    });
    assert.equal(r.statusCode, 200, `${step.id}: ${r.body}`);
  }
  const done = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/complete`, headers, payload: {} });
  assert.equal(done.statusCode, 200, done.body);

  const rows = await lmsRows(learner.id);
  assert.equal(rows.length, 1);
  const lms = rows[0];
  assert.equal(lms.idempotencyKey, `lms:learning.lesson_completed:${sessionId}`);
  assert.equal(lms.targetPath, "/internal/lms/events");
  assert.equal(lms.sourceService, "learning-svc");
  assert.equal(lms.tenantId, tenantId);
  assert.equal(lms.status, "pending");
  const p = lms.payload as any;
  assert.equal(p.eventType, "learning.lesson_completed");
  assert.equal(p.sourceEventId, sessionId);
  assert.equal(p.tenantId, tenantId);
  assert.equal(p.learnerId, learner.id);
  assert.equal(p.activity.tutorSlug, "nova");
  assert.ok(p.activity.skillIds.includes(OBJECTIVE));
  assert.equal(p.skillMastery[OBJECTIVE], 0.64, "the learner's BKT p_mastery for the served skill");
  assert.equal(p.masteryScore, 0.64);
  assert.equal(p.masteryBasis, "bkt_p_mastery");
  assertClean(p);

  // Same commit as the claim: the LMS row's created_at is inside the
  // completion's transaction (the session is COMPLETED and the reward row
  // committed with it).
  const [completed] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  assert.equal(completed.status, "COMPLETED");
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const [reward] = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, `lesson-completed:${sessionId}`));
  assert.ok(reward, "the BX04 reward row committed in the same transaction");

  // Replay: a second complete is a no-op for the LMS row.
  const again = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/complete`, headers, payload: {} });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal((await lmsRows(learner.id)).length, 1, "idempotent per session");
});

test("IX04 DB: the LMS row rolls back with its transaction, mastery reads are tenant-scoped, homework carries no score", { skip: SKIP }, async () => {
  const { tenantId, otherTenantId, learner } = await seedLearner();
  const { learnerSkillMastery } = await import("@aivo/db");
  await db.insert(learnerSkillMastery).values([
    { learnerId: learner.id, tenantId, skillId: "ix04.own", subject: "math", pMastery: 0.5 },
    { learnerId: learner.id, tenantId: otherTenantId, skillId: "ix04.foreign", subject: "math", pMastery: 0.99 },
    { learnerId: learner.id, tenantId: null, skillId: "ix04.unstamped", subject: "math", pMastery: 0.7 },
  ] as any);
  const sessionA = randomUUID();
  const facts = { sessionId: sessionA, tenantId, learnerId: learner.id, tutorSlug: "nova", mode: "lesson" as const, graphSkillIds: ["ix04.own", "ix04.foreign", "ix04.unstamped", "ix04.none"] };

  // Rollback: a failure after the enqueue leaves no row.
  await assert.rejects(
    db.transaction(async (tx: any) => {
      await emitLessonLmsActivityEvent(tx, facts);
      throw new Error("completion failed after the enqueue");
    }),
    /completion failed/,
  );
  assert.equal((await lmsRows(learner.id)).length, 0, "the LMS row never outlives an aborted completion");

  await db.transaction(async (tx: any) => {
    const r = await emitLessonLmsActivityEvent(tx, facts);
    assert.equal(r.enqueued, true);
  });
  const [row] = await lmsRows(learner.id);
  assert.deepEqual(row.payload.skillMastery, { "ix04.own": 0.5, "ix04.unstamped": 0.7 }, "another tenant's row is never read");
  assert.equal(row.payload.masteryScore, 0.6);
  assertClean(row.payload);

  const sessionH = randomUUID();
  await db.transaction(async (tx: any) => {
    await emitLessonLmsActivityEvent(tx, { ...facts, sessionId: sessionH, mode: "homework" });
  });
  const hw = (await lmsRows(learner.id)).find((r: any) => r.idempotencyKey === `lms:homework.session.completed:${sessionH}`);
  assert.ok(hw);
  for (const k of ["masteryScore", "skillMastery", "masteryBasis"]) assert.equal(k in hw.payload, false, k);
  assertClean(hw.payload);
});

/** A response the stored step grades wrong (a choice it marks incorrect), or null for an ungraded step. */
function wrongResponseFor(step: any, right?: Record<string, unknown> | null): Record<string, unknown> | null {
  const choices = (step.choices ?? []) as Array<{ correct?: boolean }>;
  if (!choices.some((c) => c.correct)) {
    // A put-in-order step (the LS4 production steps): the right order rotated by one.
    const [key, order] = Object.entries(right ?? {}).find(([, v]) => Array.isArray(v) && v.length >= 2) ?? [];
    return key && Array.isArray(order) ? { ...right, [key]: [...order.slice(1), order[0]] } : null;
  }
  const idx = choices.findIndex((c) => !c.correct);
  return idx >= 0 ? { choiceIndex: idx } : null;
}

/**
 * Prepare → answer every step (all correct; every graded step wrong until
 * the solve-together rung advances it, a failed check's reteach branch
 * included; or `wrongFirst`: each graded step wrong once — which
 * auto-reveals a hint — then right) → complete. Returns the shell as
 * stored before complete.
 */
async function completeLesson(
  learnerId: string,
  token: string,
  opts: { practiceOnly?: boolean; allWrong?: boolean; wrongFirst?: boolean } = {},
) {
  const headers = { authorization: `Bearer ${token}` };
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const prep = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers,
    payload: { learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true, objectiveGraphSkillId: OBJECTIVE },
  });
  assert.equal(prep.statusCode, 200, prep.body);
  const sessionId = prep.json().sessionId as string;
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  if (opts.practiceOnly) {
    // A practice_only template (homework frames) served as a lesson: the
    // session earns no graph-skill evidence.
    const data = row.sessionData as any;
    await db
      .update(lessonSessions)
      .set({ sessionData: { ...data, lessonShell: { ...data.lessonShell, evidenceRole: "practice_only" } } } as any)
      .where(eq(lessonSessions.id, sessionId));
  }
  const { correctAnswerFor } = await import("@aivo/lesson-shell");
  for (let turn = 0; ; turn++) {
    assert.ok(turn < 200, "the lesson finished");
    const [now] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    const shell = (now.sessionData as any).lessonShell;
    // The last step's verdict stamps completedAt and leaves the cursor on it.
    const step = shell.state.completedAt ? null : shell.lesson.steps[shell.state.stepIndex];
    if (!step) break;
    const missNow = opts.allWrong || (opts.wrongFirst === true && (shell.state.attempts ?? 0) === 0);
    const right = correctAnswerFor(step) as Record<string, unknown>;
    const response = (missNow ? wrongResponseFor(step, right) : null) ?? right;
    const r = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${sessionId}/answer`,
      headers,
      payload: { stepId: step.id, response, hintsUsed: shell.state.hintLevel ?? 0, inputMode: "tap", clientEventId: `ix04-fold-${sessionId}-${turn}` },
    });
    assert.equal(r.statusCode, 200, `${step.id}: ${r.body}`);
  }
  const [answered] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  const done = await app.inject({ method: "POST", url: `/api/learning/lesson-shell/${sessionId}/complete`, headers, payload: {} });
  assert.equal(done.statusCode, 200, done.body);
  const lms = (await lmsRows(learnerId)).find((r: any) => r.idempotencyKey === `lms:learning.lesson_completed:${sessionId}`);
  assert.ok(lms, "the completion enqueued its LMS row");
  return { sessionId, shell: (answered.sessionData as any).lessonShell, payload: lms.payload as any };
}

/** The served skill's independent outcomes: [solo correct (first try, no hint), answered]. */
function independentTally(shell: any): [number, number] {
  const graded = (shell.state.outcomes as Array<{ result: string; practice?: string; hintsUsed: number; attempts: number }>).filter(
    (o) => ["correct", "incorrect", "support"].includes(o.result) && o.practice !== "guided",
  );
  return [graded.filter((o) => o.result === "correct" && o.hintsUsed === 0 && o.attempts <= 1).length, graded.length];
}

test("IX04 DB: honest session mastery with no BKT row — a first lesson posts its own solo accuracy (1 / 0), only the skill's own evidence posts the fold, BKT wins, practice-only posts nothing", { skip: SKIP }, async () => {
  const { foldSubjectMastery } = await import("../src/services/completion-rollup.js");
  const { learnerSkillMastery } = await import("@aivo/db");
  const round4 = (v: number) => Math.round(v * 10_000) / 10_000;

  // A first lesson (no evidence, no subject aggregate): the start is the
  // neutral 50, so the fold (0.625 all-correct) is not the child's number —
  // the skill's own independent accuracy is. 1 → a full score under the
  // intake's graded rule (score_maximum × 1, contract §E).
  const first = await seedLearner();
  const perfect = await completeLesson(first.learner.id, first.token);
  assert.equal(perfect.shell.masteryStartBasis, "neutral_prior");
  assert.equal(perfect.shell.state.masteryStart, 50);
  const [right, answered] = independentTally(perfect.shell);
  assert.ok(answered > 0 && right === answered, `every independent item correct (${right}/${answered})`);
  assert.equal(perfect.payload.masteryBasis, "session_mastery_fold");
  assert.deepEqual(perfect.payload.skillMastery, { [OBJECTIVE]: 1 }, "all correct posts 1, never the 0.625 fold from 50");
  assert.equal(perfect.payload.masteryScore, 1);
  assertClean(perfect.payload);

  // An all-wrong first lesson posts 0 — never the 0.375 fold from 50.
  const wrong = await seedLearner();
  const miss = await completeLesson(wrong.learner.id, wrong.token, { allWrong: true });
  assert.equal(miss.shell.masteryStartBasis, "neutral_prior");
  const [missRight, missAnswered] = independentTally(miss.shell);
  assert.ok(missAnswered > 0 && missRight === 0, `no independent item correct (${missRight}/${missAnswered})`);
  assert.equal(miss.payload.masteryBasis, "session_mastery_fold");
  assert.deepEqual(miss.payload.skillMastery, { [OBJECTIVE]: 0 }, "all wrong posts 0");
  assert.equal(miss.payload.masteryScore, 0);
  assertClean(miss.payload);

  // The same learner's SECOND lesson starts from the skill's own evidence
  // (the first lesson's masteryAfter): that is a real prior, so the fold
  // posts — not the session's raw accuracy.
  const second = await completeLesson(first.learner.id, first.token);
  assert.equal(second.shell.masteryStartBasis, "skill_evidence");
  assert.equal(second.shell.masteryStartSkill, OBJECTIVE);
  const fromEvidence = round4(foldSubjectMastery(second.shell.state.masteryStart, 1) / 100);
  assert.notEqual(fromEvidence, 1, "the fold differs from the accuracy, so the case discriminates");
  assert.equal(second.payload.masteryBasis, "session_mastery_fold");
  assert.deepEqual(second.payload.skillMastery, { [OBJECTIVE]: fromEvidence }, "the session's signalMovements[].after");

  // Right only after a miss (each graded step wrong once, which auto-reveals
  // a hint, then right): every outcome reads `correct`, but none is solo —
  // the summary says 0 solo, so the LMS gets 0, never a full score.
  const retry = await seedLearner();
  const afterMiss = await completeLesson(retry.learner.id, retry.token, { wrongFirst: true });
  assert.equal(afterMiss.shell.masteryStartBasis, "neutral_prior");
  const retried = (afterMiss.shell.state.outcomes as Array<{ result: string; practice?: string; attempts: number; hintsUsed: number }>).filter(
    (o) => o.result === "correct" && o.practice !== "guided" && o.attempts > 1 && o.hintsUsed > 0,
  );
  assert.ok(retried.length > 0, "the run discriminates: graded steps answered right on a second, hinted try");
  const [retrySolo, retryAnswered] = independentTally(afterMiss.shell);
  assert.ok(retryAnswered > 0 && retrySolo === 0, `no solo item (${retrySolo}/${retryAnswered})`);
  assert.deepEqual(afterMiss.payload.skillMastery, { [OBJECTIVE]: 0 }, "right only after a miss posts 0");
  assert.equal(afterMiss.payload.masteryScore, 0);
  assertClean(afterMiss.payload);

  // The brain's subject aggregate is NOT the skill's own prior. A new
  // learner's brain carries the clone template's seed (brain-svc
  // clone_pipeline: every domain without discovery results is 0.0, "Set to
  // template default"), so the fold from it posted a perfect first lesson as
  // 0.25. Any subject-aggregate start — the template's 0.0 or a real 0.4 —
  // posts the skill's own solo accuracy.
  const TEMPLATE_MASTERY = { math: 0.0, ela: 0.0, science: 0.0, history: 0.0, coding: 0.0 };
  for (const masteryLevels of [TEMPLATE_MASTERY, { math: 0.4 }]) {
    const aggregate = await seedLearner({ masteryLevels });
    const fromAggregate = await completeLesson(aggregate.learner.id, aggregate.token);
    assert.equal(fromAggregate.shell.masteryStartBasis, "subject_aggregate", JSON.stringify(masteryLevels));
    assert.notEqual(fromAggregate.shell.state.masteryStart, 50);
    const aggregateFold = round4(foldSubjectMastery(fromAggregate.shell.state.masteryStart, 1) / 100);
    assert.notEqual(aggregateFold, 1, "the fold differs from the accuracy, so the case discriminates");
    assert.equal(fromAggregate.payload.masteryBasis, "session_mastery_fold");
    assert.deepEqual(fromAggregate.payload.skillMastery, { [OBJECTIVE]: 1 }, `${JSON.stringify(masteryLevels)}: a perfect lesson posts 1, never the fold from the aggregate`);
    assert.equal(fromAggregate.payload.masteryScore, 1);
    assertClean(fromAggregate.payload);
  }
  for (const run of [second]) {
    const values = Object.values(run.payload.skillMastery) as number[];
    assert.ok(Math.abs(run.payload.masteryScore - values.reduce((a, b) => a + b, 0) / values.length) < 1e-9);
    for (const skill of Object.keys(run.payload.skillMastery)) {
      assert.ok(run.payload.activity.skillIds.includes(skill), `${skill} is one of the session's graph skills`);
    }
    assertClean(run.payload);
  }

  // A BKT row for the served skill wins over the session's number.
  const bkt = await seedLearner();
  await db.insert(learnerSkillMastery).values({ learnerId: bkt.learner.id, tenantId: bkt.tenantId, skillId: OBJECTIVE, subject: "math", pMastery: 0.37 } as any);
  const withBkt = await completeLesson(bkt.learner.id, bkt.token);
  assert.equal(withBkt.payload.masteryBasis, "bkt_p_mastery");
  assert.deepEqual(withBkt.payload.skillMastery, { [OBJECTIVE]: 0.37 });
  assert.equal(withBkt.payload.masteryScore, 0.37);

  // practice_only: no graph skills, no session number, no score — even with a BKT row.
  const practice = await seedLearner();
  await db.insert(learnerSkillMastery).values({ learnerId: practice.learner.id, tenantId: practice.tenantId, skillId: OBJECTIVE, subject: "math", pMastery: 0.9 } as any);
  const practiceOnly = await completeLesson(practice.learner.id, practice.token, { practiceOnly: true });
  assert.equal(practiceOnly.payload.eventType, "learning.lesson_completed");
  for (const k of ["masteryScore", "skillMastery", "masteryBasis"]) assert.equal(k in practiceOnly.payload, false, k);
  assert.equal("skillIds" in practiceOnly.payload.activity, false, "a practice_only session names no graph skill");
  assertClean(practiceOnly.payload);
});
