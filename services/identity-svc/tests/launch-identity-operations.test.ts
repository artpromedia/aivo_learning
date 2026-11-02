import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { createDb, tenants, users, learners, consentRecords } from "@aivo/db";
import { eq, sql } from "drizzle-orm";
import { initKeys, signJWT } from "@aivo/security";
import { runProvisionOperation } from "../src/lib/provision-operation.js";
import { canonicalWebOrigin, consumeAuthBucket, peekAuthBucket, registerAuthAbuseGuard } from "../src/lib/auth-abuse.js";
import { registerUserRoutes } from "../src/routes/users.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => { await (db as any)?.$client?.end?.(); });
const requiresDb = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (requiresDb && !db) throw new Error("DATABASE_URL required for launch identity certification");
const dbOpts = { skip: !db };

async function seed() {
  const [tenant] = await db!.insert(tenants).values({ name: `Launch ${randomUUID()}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db!.insert(users).values({ tenantId: tenant.id, name: "Guardian", email: `${randomUUID()}@example.test`, role: "PARENT" }).returning();
  return { tenant, parent };
}

test("canonical recovery origin never reads a caller origin and requires production HTTPS", () => {
  assert.equal(canonicalWebOrigin({ NODE_ENV: "production", WEB_APP_URL: "https://app.example.test" }), "https://app.example.test");
  assert.equal(canonicalWebOrigin({ NODE_ENV: "production", APP_URL: "https://app.example.test" }), "https://app.example.test");
  assert.equal(canonicalWebOrigin({ NODE_ENV: "production", WEB_APP_URL: "https://web.example.test", APP_URL: "https://app.example.test" }), "https://web.example.test");
  assert.throws(() => canonicalWebOrigin({ NODE_ENV: "production", APP_URL: "http://app.example.test" }));
  for (const value of [undefined, "http://evil.test", "https://user:pass@host.test", "https://host.test/path", "https://host.test/#x"]) {
    assert.throws(() => canonicalWebOrigin({ NODE_ENV: "production", WEB_APP_URL: value }));
  }
});

test("concurrent canonical operation retry commits one learner and one receipt", dbOpts, async () => {
  const { tenant, parent } = await seed();
  let calls = 0;
  const input = { tenantId: tenant.id, actorId: parent.id, key: randomUUID(), body: { name: "Child", reportedIepStatus: "yes" } };
  const perform = async (tx: any) => {
    calls++;
    const [user] = await tx.insert(users).values({ tenantId: tenant.id, name: "Child", role: "LEARNER" }).returning();
    const [learner] = await tx.insert(learners).values({ tenantId: tenant.id, parentId: parent.id, userId: user.id, name: "Child", reportedIepStatus: "yes" }).returning();
    return { statusCode: 201, payload: { learner } };
  };
  const results = await Promise.all([runProvisionOperation(db, input, perform), runProvisionOperation(db, input, perform)]);
  assert.equal(calls, 1);
  assert.equal(results[0].payload.learner.id, results[1].payload.learner.id);
  assert.equal(results.filter(r => r.replayed).length, 1);
  await assert.rejects(runProvisionOperation(db, { ...input, body: { name: "Changed" } }, perform), /idempotency_conflict/);
  const retry = await runProvisionOperation(db, input, perform);
  assert.equal(retry.replayed, true);
  assert.equal(calls, 1);
});

test("failed canonical operation rolls back the child and does not commit success", dbOpts, async () => {
  const { tenant, parent } = await seed();
  const input = { tenantId: tenant.id, actorId: parent.id, key: randomUUID(), body: { name: "Rollback child" } };
  await assert.rejects(runProvisionOperation(db, input, async (tx: any) => {
    const [u] = await tx.insert(users).values({ tenantId: tenant.id, name: "Rollback child", role: "LEARNER" }).returning();
    await tx.insert(learners).values({ tenantId: tenant.id, parentId: parent.id, userId: u.id, name: "Rollback child" });
    throw new Error("audit_write_failed");
  }), /audit_write_failed/);
  assert.equal((await db!.select().from(learners).where(eq(learners.tenantId, tenant.id))).length, 0);
});

test("a deactivated actor cannot recover a previously committed learner receipt", dbOpts, async () => {
  const { tenant, parent } = await seed();
  const input = { tenantId: tenant.id, actorId: parent.id, key: randomUUID(), body: { name: "Child" } };
  await runProvisionOperation(db, input, async (tx: any) => {
    const [u] = await tx.insert(users).values({ tenantId: tenant.id, name: "Child", role: "LEARNER" }).returning();
    const [learner] = await tx.insert(learners).values({ tenantId: tenant.id, parentId: parent.id, userId: u.id, name: "Child" }).returning();
    return { statusCode: 201, payload: { learner } };
  });
  await db!.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, parent.id));
  await assert.rejects(runProvisionOperation(db, input, async () => { throw new Error("must not create"); }), /access_revoked/);
});

test("operation receipts are hidden from a different tenant under a non-owner database role", dbOpts, async () => {
  const { tenant, parent } = await seed();
  await runProvisionOperation(db, { tenantId: tenant.id, actorId: parent.id, key: randomUUID(), body: {} }, async (tx: any) => {
    const [u] = await tx.insert(users).values({ tenantId: tenant.id, name: "Child", role: "LEARNER" }).returning();
    const [learner] = await tx.insert(learners).values({ tenantId: tenant.id, parentId: parent.id, userId: u.id, name: "Child" }).returning();
    return { statusCode: 201, payload: { learner } };
  });
  const role = `launch_test_${randomUUID().replaceAll("-", "")}`;
  await db!.execute(sql.raw(`CREATE ROLE ${role} NOLOGIN`));
  try {
    await db!.execute(sql.raw(`GRANT USAGE ON SCHEMA public TO ${role}`));
    await db!.execute(sql.raw(`GRANT SELECT ON learner_provision_operations TO ${role}`));
    await db!.transaction(async (tx: any) => {
      await tx.execute(sql.raw(`SET LOCAL ROLE ${role}`));
      await tx.execute(sql`SELECT set_config('app.tenant_id', ${randomUUID()}, true)`);
      const rows = await tx.execute(sql`SELECT * FROM learner_provision_operations`);
      assert.equal(rows.length, 0);
      await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenant.id}, true)`);
      const own = await tx.execute(sql`SELECT * FROM learner_provision_operations`);
      assert.equal(own.length, 1);
    });
  } finally {
    await db!.execute(sql.raw(`DROP OWNED BY ${role}`));
    await db!.execute(sql.raw(`DROP ROLE ${role}`));
  }
});

test("auth cooldown is shared and concurrent attempts cannot bypass its fixed window", dbOpts, async () => {
  const id = randomUUID();
  const now = 1_800_000_001_000;
  const result = await Promise.all(Array.from({ length: 12 }, () => consumeAuthBucket(db, "launch-test", id, 3, 60, now)));
  assert.equal(result.filter(r => r.allowed).length, 3);
  const blocked = await consumeAuthBucket(db, "launch-test", id, 3, 60, now + 1000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds < result[0].retryAfterSeconds);
  assert.equal((await consumeAuthBucket(db, "launch-test", id, 3, 60, now + 60_000)).allowed, true);
});

test("forged forwarding headers cannot reset account cooldown", dbOpts, async () => {
  const app = Fastify({ trustProxy: false });
  registerAuthAbuseGuard(app, db);
  let sent = 0;
  app.post("/api/auth/forgot-password", async () => { sent++; return { ok: true }; });
  const email = `${randomUUID()}@example.test`;
  const a = await app.inject({ method: "POST", url: "/api/auth/forgot-password", payload: { email }, headers: { "cf-connecting-ip": "1.1.1.1" } });
  const b = await app.inject({ method: "POST", url: "/api/auth/forgot-password", payload: { email: email.toUpperCase() }, headers: { "cf-connecting-ip": "2.2.2.2" } });
  assert.equal(a.statusCode, 200);
  assert.equal(b.statusCode, 429);
  assert.equal(sent, 1);
  assert.ok(Number(b.headers["retry-after"]) > 0);
  await app.close();
});

test("login cooldown counts FAILED attempts per account; a successful login clears the window; successes never lock", dbOpts, async () => {
  const app = Fastify({ trustProxy: false });
  registerAuthAbuseGuard(app, db);
  let outcome: "ok" | "wrong" | "mfa" = "ok";
  app.post("/api/auth/login", async (_req, reply) => {
    if (outcome === "wrong") return reply.status(401).send({ error: "Invalid credentials" });
    if (outcome === "mfa") return { mfaPending: true, mfaToken: "x", mfaMethod: "email" };
    return { user: { id: "u" }, accessToken: "t" };
  });
  const email = `${randomUUID()}@example.test`;
  const login = () => app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password: "pw" } });

  // A fixture account (or a family on many devices) signing in repeatedly is
  // not abuse: twelve successes in one window, none refused.
  for (let i = 0; i < 12; i += 1) assert.equal((await login()).statusCode, 200);
  assert.equal((await peekAuthBucket(db, "login-account", email, 10, 600)).attempts, 0);

  // Ten wrong passwords spend the window; the eleventh attempt is refused
  // before the handler runs, with a Retry-After.
  outcome = "wrong";
  for (let i = 0; i < 10; i += 1) assert.equal((await login()).statusCode, 401);
  const refused = await login();
  assert.equal(refused.statusCode, 429);
  assert.equal(refused.json().error, "auth_cooldown");
  assert.ok(Number(refused.headers["retry-after"]) > 0);
  // Still refused even with the right password now — the cooldown holds.
  outcome = "ok";
  assert.equal((await login()).statusCode, 429);

  // A fresh account: eight failures, then a success clears the window, so
  // eight more failures are allowed again before the cooldown.
  const second = `${randomUUID()}@example.test`;
  const login2 = () => app.inject({ method: "POST", url: "/api/auth/login", payload: { email: second, password: "pw" } });
  outcome = "wrong";
  for (let i = 0; i < 8; i += 1) assert.equal((await login2()).statusCode, 401);
  outcome = "ok";
  assert.equal((await login2()).statusCode, 200);
  assert.equal((await peekAuthBucket(db, "login-account", second, 10, 600)).attempts, 0);
  // MFA-pending is a correct password with no session yet: neutral.
  outcome = "mfa";
  assert.equal((await login2()).statusCode, 200);
  assert.equal((await peekAuthBucket(db, "login-account", second, 10, 600)).attempts, 0);
  outcome = "wrong";
  for (let i = 0; i < 8; i += 1) assert.equal((await login2()).statusCode, 401);
  await app.close();
});

test("learner create HTTP route persists reported supports, never assumes parental consent, and replays exactly", dbOpts, async () => {
  await initKeys();
  const { tenant, parent } = await seed();
  const app = Fastify();
  app.decorate("db", db);
  await registerUserRoutes(app);
  const token = await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" });
  const headers = { authorization: `Bearer ${token}`, "idempotency-key": randomUUID() };
  const payload = { name: "Supported child", gradeLevel: "3", reportedIepStatus: "yes", supportPreferences: { readAloud: true, sensoryMode: "calm" } };
  const a = await app.inject({ method: "POST", url: "/api/users/learners", headers, payload });
  assert.equal(a.statusCode, 200, a.body);
  const b = await app.inject({ method: "POST", url: "/api/users/learners", headers, payload });
  assert.equal(b.statusCode, 200, b.body);
  assert.equal(a.json().learner.id, b.json().learner.id);
  assert.equal(b.headers["idempotency-replayed"], "true");
  const [saved] = await db!.select().from(learners).where(eq(learners.id, a.json().learner.id));
  assert.equal(saved.reportedIepStatus, "yes");
  assert.equal((saved.supportPreferences as any).sensoryMode, "calm");
  assert.equal((await db!.select().from(consentRecords).where(eq(consentRecords.childId, saved.userId))).length, 0);
  assert.equal((await app.inject({ method: "POST", url: "/api/users/learners", headers: { authorization: `Bearer ${token}` }, payload })).statusCode, 428);
  await app.close();
});

test("different concurrent create operations cannot both take the final licensed seat", dbOpts, async () => {
  await initKeys();
  const [tenant] = await db!.insert(tenants).values({ name: "One seat", type: "B2B_DISTRICT", licensingTier: "B2B_SEAT_LICENSED", seatLimit: 1 }).returning();
  const [admin] = await db!.insert(users).values({ tenantId: tenant.id, name: "Admin", role: "DISTRICT_ADMIN" }).returning();
  const app = Fastify();
  app.decorate("db", db);
  await registerUserRoutes(app);
  const token = await signJWT({ sub: admin.id, tenantId: tenant.id, role: "DISTRICT_ADMIN" });
  try {
    const responses = await Promise.all([1, 2].map(i => app.inject({
      method: "POST", url: "/api/users/learners",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": randomUUID() },
      payload: { name: `Child ${i}`, guardianEmail: `${randomUUID()}@example.test` },
    })));
    assert.deepEqual(responses.map(r => r.statusCode).sort(), [200, 409]);
    assert.equal((await db!.select().from(learners).where(eq(learners.tenantId, tenant.id))).length, 1);
    const parents = await db!.execute(sql`SELECT id FROM users WHERE tenant_id = ${tenant.id}::uuid AND role = 'PARENT'`);
    assert.equal(parents.length, 1, "the rejected operation must not leave an orphan guardian");
  } finally { await app.close(); }
});
