/** DV19 / 0509: safety moderator grants are granted and revoked by another platform admin, with step-up and audit. */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
if (SKIP && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") throw new Error("DATABASE_URL is required");

test("grant and revoke a safety moderator: step-up, no self-grant, one open grant, audited", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, users, adminAuditLog, platformSafetyModeratorGrants } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  const { registerSafetyModeratorGrantRoutes, SAFETY_MODERATOR_GRANT_STEP_UP_SCOPE } = await import("../src/routes/safety-moderator-grants");
  await ensureStubIdentity();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerSafetyModeratorGrantRoutes(app, db);
  await app.ready();
  const admin = async (name: string) => (await db.insert(users).values({
    email: `grant-${name}-${crypto.randomUUID()}@aivo.dev`, name, role: "PLATFORM_ADMIN",
  } as any).returning())[0]!;
  const granter = await admin("granter");
  const moderator = await admin("moderator");
  const ids = [granter.id, moderator.id];
  try {
    const bearer = await signJWT({ sub: granter.id, role: "PLATFORM_ADMIN", email: granter.email } as any);
    const stepUp = await signJWT({ sub: granter.id, role: "PLATFORM_ADMIN", purpose: "step-up", token_use: "step_up", scope: SAFETY_MODERATOR_GRANT_STEP_UP_SCOPE } as any);
    const headers = { authorization: `Bearer ${bearer}`, "x-step-up-token": stepUp };
    const grant = (body: Record<string, unknown>, h: Record<string, string> = headers) =>
      app.inject({ method: "POST", url: "/api/admin-svc/safety-moderator-grants", headers: h, payload: body });

    const noStep = await grant({ userId: moderator.id, reason: "on-call" }, { authorization: headers.authorization });
    assert.equal(noStep.statusCode, 401, noStep.body);
    assert.equal((await grant({ userId: granter.id, reason: "self" })).json().code, "grant_to_self");
    const created = await grant({ userId: moderator.id, reason: "on-call rota" });
    assert.equal(created.statusCode, 201, created.body);
    const grantId = created.json().grant.id;
    assert.equal((await grant({ userId: moderator.id, reason: "again" })).json().code, "already_granted");

    const listed = await app.inject({ method: "GET", url: "/api/admin-svc/safety-moderator-grants?open=true", headers });
    assert.ok(listed.json().grants.some((g: any) => g.id === grantId));

    const revoked = await app.inject({ method: "POST", url: `/api/admin-svc/safety-moderator-grants/${grantId}/revoke`, headers });
    assert.equal(revoked.statusCode, 200, revoked.body);
    assert.ok(revoked.json().grant.revokedAt);
    assert.equal((await app.inject({ method: "POST", url: `/api/admin-svc/safety-moderator-grants/${grantId}/revoke`, headers })).json().alreadyRevoked, true);

    const actions = (await db.select().from(adminAuditLog).where(eq(adminAuditLog.resourceId, grantId))).map((r: any) => r.action).sort();
    assert.deepEqual(actions, ["SAFETY_MODERATOR_GRANTED", "SAFETY_MODERATOR_REVOKED"]);
  } finally {
    await app.close();
    await db.delete(users).where(inArray(users.id, ids));
    await db.delete(platformSafetyModeratorGrants).where(inArray(platformSafetyModeratorGrants.userId, ids)).catch(() => {});
    await closeDb(db);
  }
});
