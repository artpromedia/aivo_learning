/**
 * DV19 / Codex re-check (6): identity-svc's direct deletes under the restricted
 * runtime role. learner_adult_alerts is FORCE RLS, so the safety preflight
 * must run inside the caller's tenant, in the same transaction as the cascade:
 * a refusal leaves the whole profile intact.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
if (SKIP && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error("DATABASE_URL is required under AIVO_REQUIRE_DB_CERTIFICATION=1");
}

test("direct deletes under app_runtime see family safety records and refuse without a partial cascade", { skip: SKIP }, async () => {
  const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  assert.ok(runtimeUrl, "AIVO_RLS_RUNTIME_DATABASE_URL is required");
  const Fastify = (await import("fastify")).default;
  const argon2 = (await import("argon2")).default;
  const { createDb, closeDb, tenants, users, learners, learnerAdultAlerts, brainStates } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerAuthRoutes } = await import("../src/routes/auth");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const runtime = createDb(runtimeUrl);
  const app = Fastify();
  (app as any).db = runtime;
  await registerAuthRoutes(app);
  await app.ready();
  const password = "test-password-only";
  const [tenant] = await db.insert(tenants).values({ name: `direct-delete-runtime-${crypto.randomUUID()}`, type: "B2C_FAMILY" } as any).returning();
  try {
    const passwordHash = await argon2.hash(password);
    const [parent] = await db.insert(users).values({
      tenantId: tenant!.id, role: "PARENT", name: "Parent", email: `${crypto.randomUUID()}@example.test`, passwordHash,
    } as any).returning();
    const child = async () => {
      const [login] = await db.insert(users).values({ tenantId: tenant!.id, role: "LEARNER", name: "Child" } as any).returning();
      const [learner] = await db.insert(learners).values({ tenantId: tenant!.id, userId: login!.id, parentId: parent!.id, name: "Child" } as any).returning();
      await db.insert(brainStates).values({ tenantId: tenant!.id, learnerId: learner!.id, masteryLevels: {} } as any);
      return learner!;
    };
    const kept = await child();
    await db.insert(learnerAdultAlerts).values({
      tenantId: tenant!.id, learnerId: kept.id, requestKey: crypto.randomUUID(), reason: "safety_concern",
      urgency: "immediate", context: "home", safetyCategory: "distress", sourceService: "test", serviceContext: "family",
    } as any);
    const free = await child();
    const headers = { authorization: `Bearer ${await signJWT({ sub: parent!.id, tenantId: tenant!.id, role: "PARENT" })}` };

    const refused = await app.inject({ method: "DELETE", url: `/api/auth/learner/${kept.id}`, headers });
    assert.equal(refused.statusCode, 409, refused.body);
    assert.equal(refused.json().error, "deletion_request_required");
    const account = await app.inject({ method: "DELETE", url: "/api/auth/account", headers, payload: { password } });
    assert.equal(account.statusCode, 409, account.body);
    assert.equal((await db.select().from(learners).where(eq(learners.id, kept.id))).length, 1);
    assert.equal((await db.select().from(brainStates).where(eq(brainStates.learnerId, kept.id))).length, 1, "no partial cascade");
    assert.equal((await db.select().from(brainStates).where(eq(brainStates.learnerId, free.id))).length, 1, "the refused account delete left every child intact");
    assert.equal((await db.select().from(users).where(eq(users.id, parent!.id))).length, 1);

    const deleted = await app.inject({ method: "DELETE", url: `/api/auth/learner/${free.id}`, headers });
    assert.equal(deleted.statusCode, 200, deleted.body);
    assert.equal((await db.select().from(learners).where(eq(learners.id, free.id))).length, 0);
    assert.equal((await db.select().from(brainStates).where(eq(brainStates.learnerId, free.id))).length, 0);
  } finally {
    await app.close();
    const ids = (await db.select({ id: learners.id }).from(learners).where(eq(learners.tenantId, tenant!.id))).map((r) => r.id);
    if (ids.length) {
      await db.delete(learnerAdultAlerts).where(inArray(learnerAdultAlerts.learnerId, ids));
      await db.delete(brainStates).where(inArray(brainStates.learnerId, ids));
      await db.delete(learners).where(inArray(learners.id, ids));
    }
    await db.delete(users).where(eq(users.tenantId, tenant!.id));
    await db.delete(tenants).where(eq(tenants.id, tenant!.id));
    await closeDb(runtime);
    await closeDb(db);
  }
});
