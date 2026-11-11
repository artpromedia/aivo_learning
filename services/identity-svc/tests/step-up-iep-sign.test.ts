/**
 * `iep:sign` step-up scope: the grant a person completes immediately before
 * signing an IEP. iep-svc spends it through `/api/auth/step-up/verify-internal`
 * when the signature is captured and records the signature as step-up
 * verified only on a real (not rollout-skipped) success.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

// Arms the test-only finalization hooks in src/routes/step-up.ts (checked
// per-request together with NODE_ENV !== "production") — same pattern as
// the mint-boundary suite, so the deterministic races run in CI too.
process.env.IDENTITY_TEST_MODE = "1";
// The verify-internal gate reads the step-up rollout flag once, at module
// load — it must be on before the routes are imported.
process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";

const SKIP = !process.env.DATABASE_URL;

const PASSWORD = "Str0ng-Passw0rd!42sid";

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes, mintAccessToken } = await import("../src/routes/auth.js");
  const { registerStepUpRoutes, stepUpFinalizeTestHook, requireStepUp } = await import(
    "../src/routes/step-up.js"
  );
  const { configureStepUpReplayStore } = await import("../src/services/step-up.js");
  const db = createDb(process.env.DATABASE_URL!);
  configureStepUpReplayStore(db);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await registerStepUpRoutes(app);
  await app.ready();
  return { app, db, mintAccessToken, stepUpFinalizeTestHook, requireStepUp };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function seedTotpUser(db: any, role = "DISTRICT_ADMIN", tenantless = false) {
  const { tenants, users } = await import("@aivo/db");
  const { encryptSecret } = await import("@aivo/security");
  const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
  const { base32Secret } = generateTotpSecret("session-binding-test");
  let tenant: any = null;
  if (!tenantless) {
    [tenant] = await db
      .insert(tenants)
      .values({ name: `Session Binding ${stamp()}`, type: "B2B_DISTRICT" } as any)
      .returning();
  }
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant ? tenant.id : null,
      email: `session-binding-${stamp()}@example.test`,
      name: "Session Binding Tester",
      role,
      emailVerified: true,
      passwordHash: await argon2.hash(PASSWORD),
      passwordChangedAt: new Date(),
      mfaEnabled: true,
      mfaMethod: "totp",
      totpSecretEncrypted: encryptSecret(base32Secret),
    } as any)
    .returning();
  return { tenant, user, base32Secret };
}

async function totpCode(base32Secret: string, timestamp?: number): Promise<string> {
  const { Secret, TOTP } = await import("otpauth");
  const totp = new TOTP({
    issuer: process.env.TOTP_ISSUER || "AIVO Learning",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(base32Secret),
  });
  return totp.generate(timestamp ? { timestamp } : undefined);
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, mfaCodes, mfaRecoveryCodes, consumedStepUpJtis, tenantMemberships } =
    await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db.delete(consumedStepUpJtis).where(inArray(consumedStepUpJtis.userId, userIds));
  await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
  await db.delete(mfaRecoveryCodes).where(inArray(mfaRecoveryCodes.userId, userIds));
  await db.delete(tenantMemberships).where(inArray(tenantMemberships.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  if (tenantIds.length) await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

async function initiateTotp(app: any, bearer: string, scope = "user:delete") {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/step-up/initiate",
    headers: { authorization: `Bearer ${bearer}` },
    payload: { scope, factor: "totp" },
  });
  assert.equal(res.statusCode, 200, res.body);
  return (res.json() as any).challengeToken as string;
}

async function verifyTotp(app: any, bearer: string, challengeToken: string, code: string) {
  return app.inject({
    method: "POST",
    url: "/api/auth/step-up/verify",
    headers: { authorization: `Bearer ${bearer}` },
    payload: { challengeToken, totpCode: code },
  });
}

test(
  "iep:sign — a guardian's signing grant verifies once for the signer's own session, and no other scope's grant can stand in for it",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PARENT");
    const internalKey = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";
    const verifyInternal = (token: string, over: Record<string, unknown> = {}) =>
      app.inject({
        method: "POST",
        url: "/api/auth/step-up/verify-internal",
        headers: { "x-internal-key": internalKey },
        payload: {
          token,
          scope: "iep:sign",
          callerSub: user.id,
          callerTenantId: tenant.id,
          callerRole: user.role,
          callerSid: sid,
          ...over,
        },
      });
    const sid = crypto.randomUUID();
    try {
      const bearer = await mintAccessToken(db, user, "15m", { sid });
      const grant = async (scope: string, timestamp?: number) => {
        const challenge = await initiateTotp(app, bearer, scope);
        const res = await verifyTotp(app, bearer, challenge, await totpCode(base32Secret, timestamp));
        assert.equal(res.statusCode, 200, res.body);
        return (res.json() as any).stepUpToken as string;
      };

      // A grant for a different scope is not a signing grant.
      const exportGrant = await grant("data:export");
      const wrongScope = await verifyInternal(exportGrant);
      assert.equal(wrongScope.statusCode, 403, wrongScope.body);

      // A later TOTP time-step: the first code is consumed.
      const signGrant = await grant("iep:sign", Date.now() + 30_000);

      // Another person, or another login session, cannot spend it.
      const otherPerson = await verifyInternal(signGrant, { callerSub: crypto.randomUUID() });
      assert.equal(otherPerson.statusCode, 403, otherPerson.body);
      const otherSession = await verifyInternal(signGrant, { callerSid: crypto.randomUUID() });
      assert.equal(otherSession.statusCode, 403, otherSession.body);

      // The signer spends it exactly once.
      const ok = await verifyInternal(signGrant);
      assert.equal(ok.statusCode, 200, ok.body);
      assert.deepEqual(
        { valid: (ok.json() as any).valid, scope: (ok.json() as any).scope },
        { valid: true, scope: "iep:sign" },
      );
      const replay = await verifyInternal(signGrant);
      assert.equal(replay.statusCode, 403, replay.body);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);
