/**
 * D9: GET /api/users/learners for a PARENT.
 *
 *   1. It lists the learners the parent holds an ACCEPTED (or ACTIVE)
 *      learner_parents co-guardian seat on, next to the learners of record;
 *      a PENDING, SUSPENDED or REVOKED seat lists nothing, and neither does
 *      a seat whose tenant is not the learner's.
 *   2. An internal failure is a typed 503 (`temporarily_unavailable`,
 *      retryable), never `200 []`: an empty list reads as "this parent has
 *      no learners" to the web BFF roster and the learner tier theme.
 *
 * Case 2 needs no database (a handle whose every call throws); case 1 runs
 * against real Postgres and skips without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { SKIP, buildApp, closeApp, insertLearner, seedTenant, seedUser, tokenFor, type TestApp } from "./helpers/dob-grade.js";

let ctx: TestApp | null = null;
const setup = async () => (ctx ??= await buildApp());
after(() => closeApp(ctx));

async function listAs(app: any, token: string) {
  const res = await app.inject({ method: "GET", url: "/api/users/learners", headers: { authorization: `Bearer ${token}` } });
  return { status: res.statusCode as number, body: res.json() as any };
}

test("a parent's list includes accepted co-guardian seats and nothing else", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learnerParents } = await import("@aivo/db");
  const tenant = await seedTenant(db);
  const otherTenant = await seedTenant(db);
  const primary = await seedUser(db, tenant.id, "PARENT");
  const coParent = await seedUser(db, tenant.id, "PARENT");
  const { learner: own } = await insertLearner(db, tenant.id, coParent.user.id);
  const seated: Record<string, string> = {};
  for (const status of ["ACCEPTED", "ACTIVE", "PENDING", "SUSPENDED", "REVOKED"]) {
    const { learner } = await insertLearner(db, tenant.id, primary.user.id);
    seated[status] = learner.id;
    await db.insert(learnerParents).values({
      tenantId: tenant.id, learnerId: learner.id, userId: coParent.user.id, isPrimary: false, status,
      ...(status === "ACCEPTED" || status === "ACTIVE" ? { acceptedAt: new Date() } : {}),
    } as any);
  }
  // A seat row naming another tenant than the learner's is not a seat on it.
  const { learner: mismatched } = await insertLearner(db, tenant.id, primary.user.id);
  await db.insert(learnerParents).values({
    tenantId: otherTenant.id, learnerId: mismatched.id, userId: coParent.user.id, isPrimary: false, status: "ACCEPTED", acceptedAt: new Date(),
  } as any);

  const { status, body } = await listAs(app, coParent.token);
  assert.equal(status, 200);
  const ids = new Set((body as any[]).map((l) => l.id));
  assert.ok(ids.has(own.id), "the learner of record");
  assert.ok(ids.has(seated.ACCEPTED), "ACCEPTED co-guardian seat");
  assert.ok(ids.has(seated.ACTIVE), "ACTIVE co-guardian seat");
  for (const s of ["PENDING", "SUSPENDED", "REVOKED"]) assert.ok(!ids.has(seated[s]), `${s} seat lists nothing`);
  assert.ok(!ids.has(mismatched.id), "a seat in another tenant lists nothing");
  assert.equal(ids.size, 3);

  // The primary parent's own list is unchanged.
  const primaryList = await listAs(app, primary.token);
  assert.equal(primaryList.status, 200);
  assert.equal((primaryList.body as any[]).length, 6);
});

test("an internal failure is a typed 503, never 200 []", async () => {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { initKeys } = await import("@aivo/security");
  const { registerUserRoutes } = await import("../src/routes/users.js");
  await initKeys();
  const failingDb = (): any => {
    const boom = () => {
      throw new Error("connection terminated (test)");
    };
    return new Proxy(boom, { get: () => failingDb(), apply: boom });
  };
  const app = Fastify({ logger: false });
  await app.register(cookie);
  (app as any).db = failingDb();
  await registerUserRoutes(app);
  await app.ready();
  try {
    const parentId = randomUUID();
    const token = await tokenFor({ sub: parentId, role: "PARENT", tenantId: randomUUID(), email: `${parentId}@list.test` });
    const { status, body } = await listAs(app, token);
    assert.equal(status, 503);
    assert.equal(body.code, "temporarily_unavailable");
    assert.equal(body.retryable, true);
    assert.ok(!Array.isArray(body), "no list is presented");
  } finally {
    await app.close();
  }
});
