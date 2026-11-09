/**
 * Ownership on the legacy assessment-attempt routes (launch red-team G-002):
 *   POST /api/assessments, POST /api/assessments/:id/responses,
 *   POST /api/assessments/:id/complete, GET /api/assessments/learner/:learnerId
 *
 * Every denial — unknown learner/attempt, other tenant, same-tenant stranger,
 * a teacher with no accepted relationship — is the same 404
 * `{ error: "not_found" }` and writes nothing. The attempt's learner and
 * tenant come from the learners row, never the body. Responses on a
 * completed attempt are 409 `assessment.completed`.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL/DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;

const tenant1 = randomUUID();
const tenant2 = randomUUID();
const ids = { learner: "", foreignLearner: "", foreignAttempt: "", parent: "" };
const tokens: Record<string, string> = {};

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, learners, learnerAccessGrants, assessmentAttempts } =
    await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values([
    { id: tenant1, name: "B02 Assess One", type: "B2C_FAMILY" },
    { id: tenant2, name: "B02 Assess Two", type: "B2C_FAMILY" },
  ] as any);
  const mkUser = async (tenantId: string, role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        name,
        role,
        email: `b02a-${name.toLowerCase().replace(/\s+/g, "-")}-${randomUUID()}@test.local`,
      } as any)
      .returning();
    return u.id as string;
  };
  const parent = await mkUser(tenant1, "PARENT", "Guardian");
  const stranger = await mkUser(tenant1, "PARENT", "Stranger");
  const kid = await mkUser(tenant1, "LEARNER", "Kid");
  const teacherNoGrant = await mkUser(tenant1, "TEACHER", "Teacher No Grant");
  const teacherGrant = await mkUser(tenant1, "TEACHER", "Teacher Grant");
  const foreignParent = await mkUser(tenant2, "PARENT", "Foreign Parent");
  const foreignKid = await mkUser(tenant2, "LEARNER", "Foreign Kid");
  ids.parent = parent;

  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant1, userId: kid, parentId: parent, name: "Kid", gradeLevel: "3" } as any)
    .returning();
  ids.learner = learner.id;
  // Guardian consent — readiness fails closed without it (BD-1 item 2).
  const { grantGuardianConsent } = await import("./helpers/guardian-consent.js");
  await grantGuardianConsent(db, { learnerId: ids.learner, tenantId: tenant1, parentId: parent });
  const [foreignLearner] = await db
    .insert(learners)
    .values({
      tenantId: tenant2,
      userId: foreignKid,
      parentId: foreignParent,
      name: "Foreign Kid",
      gradeLevel: "3",
    } as any)
    .returning();
  ids.foreignLearner = foreignLearner.id;

  await db.insert(learnerAccessGrants).values({
    tenantId: tenant1,
    learnerId: ids.learner,
    grantedBy: parent,
    userId: teacherGrant,
    relationship: "district_teacher",
    invitationSource: "district",
    status: "ACCEPTED",
  } as any);

  const [foreignAttempt] = await db
    .insert(assessmentAttempts)
    .values({
      tenantId: tenant2,
      learnerId: ids.foreignLearner,
      type: "baseline",
      mode: "STANDARD",
      status: "IN_PROGRESS",
      startedAt: new Date(),
    } as any)
    .returning();
  ids.foreignAttempt = foreignAttempt.id;

  tokens.parent = await signJWT({ sub: parent, role: "PARENT", tenantId: tenant1 } as any);
  tokens.stranger = await signJWT({ sub: stranger, role: "PARENT", tenantId: tenant1 } as any);
  tokens.kid = await signJWT({ sub: kid, role: "LEARNER", tenantId: tenant1 } as any);
  tokens.teacherNoGrant = await signJWT({ sub: teacherNoGrant, role: "TEACHER", tenantId: tenant1 } as any);
  tokens.teacherGrant = await signJWT({ sub: teacherGrant, role: "TEACHER", tenantId: tenant1 } as any);
  tokens.foreignParent = await signJWT({ sub: foreignParent, role: "PARENT", tenantId: tenant2 } as any);
});

after(async () => {
  if (SKIP) return;
  for (const learnerId of [ids.learner, ids.foreignLearner].filter(Boolean)) {
    await db.execute(
      sql`DELETE FROM assessment_responses WHERE attempt_id IN (SELECT id FROM assessment_attempts WHERE learner_id = ${learnerId})`,
    );
    await db.execute(sql`DELETE FROM assessment_attempts WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM learner_access_grants WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM learners WHERE id = ${learnerId}`);
  }
  await db.execute(sql`DELETE FROM users WHERE tenant_id IN (${tenant1}, ${tenant2})`);
  await db.execute(sql`DELETE FROM tenants WHERE id IN (${tenant1}, ${tenant2})`);
  await app.close();
  if (teardown) await teardown();
});

const post = (url: string, token: string, payload: unknown) =>
  app.inject({ method: "POST", url, headers: { authorization: `Bearer ${token}` }, payload: payload as any });
const get = (url: string, token: string) =>
  app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });

function assertNotFound(res: { statusCode: number; json: () => any }, label: string) {
  assert.equal(res.statusCode, 404, `${label}: expected 404, got ${res.statusCode} ${res.json?.()?.error}`);
  assert.deepEqual(res.json(), { error: "not_found" }, `${label}: uniform body`);
}

async function rows(query: ReturnType<typeof sql>): Promise<any[]> {
  const result: any = await db.execute(query);
  return Array.isArray(result) ? result : result.rows;
}

const attemptCount = async (learnerId: string) =>
  Number((await rows(sql`SELECT count(*)::int AS n FROM assessment_attempts WHERE learner_id = ${learnerId}`))[0].n);
const responseCount = async (attemptId: string) =>
  Number((await rows(sql`SELECT count(*)::int AS n FROM assessment_responses WHERE attempt_id = ${attemptId}`))[0].n);

const createBody = (learnerId: string, extra: Record<string, unknown> = {}) => ({
  learnerId,
  type: "baseline",
  mode: "STANDARD",
  ...extra,
});
const responseBody = { questionId: "q-1", domain: "math", response: { answer: "4" }, correct: 1 };

test("create for an unrelated learner is 404 and inserts no row", { skip: SKIP }, async () => {
  const beforeLocal = await attemptCount(ids.learner);
  const beforeForeign = await attemptCount(ids.foreignLearner);
  assertNotFound(await post("/api/assessments", tokens.stranger, createBody(ids.learner)), "same-tenant stranger");
  assertNotFound(await post("/api/assessments", tokens.teacherNoGrant, createBody(ids.learner)), "teacher without grant");
  assertNotFound(await post("/api/assessments", tokens.parent, createBody(ids.foreignLearner)), "other tenant's learner");
  assertNotFound(await post("/api/assessments", tokens.parent, createBody(randomUUID())), "unknown learner");
  assertNotFound(await post("/api/assessments", tokens.parent, createBody("not-a-uuid")), "malformed learner id");
  assert.equal(await attemptCount(ids.learner), beforeLocal);
  assert.equal(await attemptCount(ids.foreignLearner), beforeForeign);
});

test("responses on another tenant's attempt are 404 and insert no row", { skip: SKIP }, async () => {
  assertNotFound(
    await post(`/api/assessments/${ids.foreignAttempt}/responses`, tokens.parent, responseBody),
    "cross-tenant responses",
  );
  assertNotFound(
    await post(`/api/assessments/${randomUUID()}/responses`, tokens.parent, responseBody),
    "unknown attempt",
  );
  assert.equal(await responseCount(ids.foreignAttempt), 0);
});

test("complete on another tenant's attempt is 404 and leaves it unchanged", { skip: SKIP }, async () => {
  assertNotFound(await post(`/api/assessments/${ids.foreignAttempt}/complete`, tokens.parent, {}), "cross-tenant complete");
  const [attempt] = await rows(
    sql`SELECT status, completed_at FROM assessment_attempts WHERE id = ${ids.foreignAttempt}`,
  );
  assert.equal(attempt.status, "IN_PROGRESS");
  assert.equal(attempt.completed_at, null);
});

test("guardian create is 201, ignores body tenantId, and runs the attempt lifecycle", { skip: SKIP }, async () => {
  const created = await post(
    "/api/assessments",
    tokens.parent,
    createBody(ids.learner, { tenantId: tenant2 }),
  );
  assert.equal(created.statusCode, 201);
  const attempt = created.json();
  assert.equal(attempt.learnerId, ids.learner);
  assert.equal(attempt.tenantId, tenant1, "tenant comes from the learners row");
  assert.equal(attempt.status, "IN_PROGRESS");

  // An unrelated caller cannot touch the guardian's attempt either.
  assertNotFound(await post(`/api/assessments/${attempt.id}/responses`, tokens.stranger, responseBody), "stranger responses");
  assertNotFound(await post(`/api/assessments/${attempt.id}/complete`, tokens.foreignParent, {}), "foreign complete");
  assert.equal(await responseCount(attempt.id), 0);

  const resp = await post(`/api/assessments/${attempt.id}/responses`, tokens.parent, responseBody);
  assert.equal(resp.statusCode, 200);
  assert.equal(await responseCount(attempt.id), 1);

  const done = await post(`/api/assessments/${attempt.id}/complete`, tokens.parent, {});
  assert.equal(done.statusCode, 200);
  assert.equal(done.json().attempt.status, "COMPLETED");
  assert.deepEqual(done.json().domainScores, { math: { correct: 1, total: 1 } });

  const late = await post(`/api/assessments/${attempt.id}/responses`, tokens.parent, responseBody);
  assert.equal(late.statusCode, 409);
  assert.deepEqual(late.json(), { error: "assessment.completed" });
  assert.equal(await responseCount(attempt.id), 1);
});

test("the learner creates their own attempt", { skip: SKIP }, async () => {
  const res = await post("/api/assessments", tokens.kid, createBody(ids.learner));
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().tenantId, tenant1);
});

test("list read: relationship required; teacher needs an accepted grant", { skip: SKIP }, async () => {
  const url = `/api/assessments/learner/${ids.learner}`;
  assertNotFound(await get(url, tokens.stranger), "same-tenant stranger read");
  assertNotFound(await get(url, tokens.teacherNoGrant), "teacher without grant read");
  assertNotFound(await get(url, tokens.foreignParent), "cross-tenant read");
  assertNotFound(await get(`/api/assessments/learner/${randomUUID()}`, tokens.parent), "unknown learner read");

  const teacher = await get(url, tokens.teacherGrant);
  assert.equal(teacher.statusCode, 200);
  assert.ok(Array.isArray(teacher.json()));
  const guardian = await get(url, tokens.parent);
  assert.equal(guardian.statusCode, 200);
  assert.ok(guardian.json().length >= 1);
  assert.ok(guardian.json().every((a: any) => a.learnerId === ids.learner));
});

test("a teacher with an accepted grant may create for that learner", { skip: SKIP }, async () => {
  const res = await post("/api/assessments", tokens.teacherGrant, createBody(ids.learner));
  assert.equal(res.statusCode, 201);
});
