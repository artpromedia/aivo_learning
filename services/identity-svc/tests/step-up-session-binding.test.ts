/**
 * Step-up bound to the STABLE login session + truly atomic finalization
 * (red-team round 9).
 *
 * - The challenge binds to the bearer's `sid` (the stable login-session
 *   id), NOT to a hash of one short-lived bearer: a challenge initiated
 *   under the original access token completes under a re-minted/refreshed
 *   bearer of the SAME session even after the original token has EXPIRED,
 *   while a different login session (different sid) always refuses.
 * - A tenant-less PLATFORM_ADMIN (no platform tenant) runs the whole flow
 *   with tenantId null end-to-end — never coerced to "".
 * - Finalization is ONE transaction over LOCKED user + tenant + membership
 *   rows: a membership revocation or tenant suspension landing after proof
 *   verification refuses with ZERO consumption, and an injected signing
 *   failure rolls back every consumed proof (challenge jti, TOTP timestep)
 *   so the SAME proof completes on retry.
 * - A StepUpJWT presented as an Authorization bearer fails at the doors.
 *
 * DB-backed; skips when DATABASE_URL is unset. Requires IDENTITY_TEST_MODE=1
 * for the deterministic finalization hooks.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

// Arms the test-only finalization hooks in src/routes/step-up.ts (checked
// per-request together with NODE_ENV !== "production") — same pattern as
// the mint-boundary suite, so the deterministic races run in CI too.
process.env.IDENTITY_TEST_MODE = "1";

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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test(
  "the sid binding survives token refresh: a challenge initiated under the ORIGINAL bearer completes under a re-minted bearer of the same session AFTER the original expired; a different login session refuses",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken, requireStepUp } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db);
    try {
      const sid = crypto.randomUUID();
      // The ORIGINAL access token: short-lived so it is genuinely dead before
      // the verify leg runs. JWT `exp` has whole-second resolution, so a "1s"
      // TTL can lapse almost at once; on a loaded runner the initiate leg
      // itself was refused (CI #2805 migration-cycle, 401 at initiate). Give
      // the initiate leg a real window, then wait until the token's own exp
      // has passed (verifyJWT applies no clock tolerance).
      const original = await mintAccessToken(db, user, "4s", { sid });
      const challengeToken = await initiateTotp(app, original);
      const { exp } = JSON.parse(Buffer.from(original.split(".")[1]!, "base64url").toString("utf8")) as { exp: number };
      await sleep(Math.max(0, exp * 1000 - Date.now()) + 1100);

      // The original bearer is now expired — the door itself refuses it.
      const dead = await verifyTotp(app, original, challengeToken, await totpCode(base32Secret));
      assert.equal(dead.statusCode, 401, dead.body);

      // A different LOGIN SESSION (different sid) never completes it.
      const foreign = await mintAccessToken(db, user, "15m", { sid: crypto.randomUUID() });
      const cross = await verifyTotp(app, foreign, challengeToken, await totpCode(base32Secret));
      assert.equal(cross.statusCode, 403, cross.body);
      assert.match((cross.json() as any).error, /context changed/i);

      // The SAME session under a refreshed/re-minted bearer completes —
      // this is exactly what the round-8 raw-bearer hash broke.
      const reminted = await mintAccessToken(db, user, "15m", { sid });
      const code = await totpCode(base32Secret);
      const ok = await verifyTotp(app, reminted, challengeToken, code);
      assert.equal(ok.statusCode, 200, ok.body);
      const stepUpToken = (ok.json() as any).stepUpToken as string;
      assert.ok(stepUpToken);

      const { verifyJWT } = await import("@aivo/security");
      const claims = (await verifyJWT(stepUpToken, { tokenUse: "exchange" })) as any;
      assert.equal(claims.sid, sid, "the grant binds to the SESSION, not one bearer");
      assert.equal(claims.token_use, "step_up");

      // The grant is consumed by requireStepUp under YET ANOTHER re-minted
      // bearer of the same session — and never under a different session.
      const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
      process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
      try {
        const handler = requireStepUp("user:delete");
        const wrongSession: any = {
          headers: { "x-step-up-token": stepUpToken },
          user: { sub: user.id, tenantId: tenant.id, role: user.role, sid: crypto.randomUUID() },
        };
        const captured: { status?: number } = {};
        const reply = {
          status(s: number) {
            captured.status = s;
            return this;
          },
          send() {
            return this;
          },
        };
        await handler(wrongSession, reply);
        assert.equal(captured.status, 403, "different session must never inherit the grant");

        const sameSession: any = {
          headers: { "x-step-up-token": stepUpToken },
          user: { sub: user.id, tenantId: tenant.id, role: user.role, sid },
        };
        let refused = false;
        const okReply = {
          status() {
            refused = true;
            return this;
          },
          send() {
            return this;
          },
        };
        await handler(sameSession, okReply);
        assert.equal(refused, false, "same-session re-minted bearer consumes the grant");
        assert.equal(sameSession.stepUp?.scope, "user:delete");
      } finally {
        if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
        else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
      }
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "a sid-less (pre-rollout) bearer cannot open a challenge, and a StepUpJWT presented as Authorization fails at the door",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db);
    try {
      // No sid → initiate fails closed (one re-login is the rollout cost).
      const unbound = await mintAccessToken(db, user);
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/step-up/initiate",
        headers: { authorization: `Bearer ${unbound}` },
        payload: { scope: "user:delete", factor: "totp" },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal((res.json() as any).reason, "session-unbound");

      // Mint a real grant, then present it as a BEARER — the shared
      // verifier's default access policy refuses it at every door.
      const sid = crypto.randomUUID();
      const bearer = await mintAccessToken(db, user, "15m", { sid });
      const challengeToken = await initiateTotp(app, bearer);
      const ok = await verifyTotp(app, bearer, challengeToken, await totpCode(base32Secret));
      assert.equal(ok.statusCode, 200, ok.body);
      const stepUpToken = (ok.json() as any).stepUpToken as string;

      const asBearer = await app.inject({
        method: "POST",
        url: "/api/auth/step-up/initiate",
        headers: { authorization: `Bearer ${stepUpToken}` },
        payload: { scope: "user:delete", factor: "totp" },
      });
      assert.equal(asBearer.statusCode, 401, asBearer.body);
      assert.equal((asBearer.json() as any).error, "Invalid token");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "tenant-less PLATFORM_ADMIN: the whole flow carries tenantId null verbatim — challenge, grant, and consumer all agree on null (never \"\")",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken, requireStepUp } = await bootstrap();
    const { user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN", true);
    try {
      const sid = crypto.randomUUID();
      const bearer = await mintAccessToken(db, user, "15m", { sid });
      const challengeToken = await initiateTotp(app, bearer, "tenant:suspend");

      const { verifyJWT } = await import("@aivo/security");
      const challenge = (await verifyJWT(challengeToken, { tokenUse: "exchange" })) as any;
      assert.equal(challenge.tenantId, null, "tenant-less context is null in the challenge");
      assert.notEqual(challenge.tenantId, "", 'never coerced to ""');
      assert.equal(challenge.authSurface, "platform");

      const ok = await verifyTotp(app, bearer, challengeToken, await totpCode(base32Secret));
      assert.equal(ok.statusCode, 200, ok.body);
      const stepUpToken = (ok.json() as any).stepUpToken as string;
      const claims = (await verifyJWT(stepUpToken, { tokenUse: "exchange" })) as any;
      assert.deepEqual(claims.stepUpCtx, { tenantId: null, role: "PLATFORM_ADMIN" });
      assert.equal(claims.sid, sid);

      // The consumer accepts it against a bearer whose tenantId is ABSENT
      // (platform-admin BFF mints tokens without the claim): null on the
      // grant side must equal undefined on the bearer side via ?? null.
      const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
      process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
      try {
        const handler = requireStepUp("tenant:suspend");
        const req: any = {
          headers: { "x-step-up-token": stepUpToken },
          user: { sub: user.id, role: "PLATFORM_ADMIN", sid },
        };
        let refused = false;
        const reply = {
          status() {
            refused = true;
            return this;
          },
          send() {
            return this;
          },
        };
        await handler(req, reply);
        assert.equal(refused, false, "tenant-less grant passes the tenant-less consumer");
        assert.equal(req.stepUp?.scope, "tenant:suspend");
      } finally {
        if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
        else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
      }
    } finally {
      await cleanup(db, [user.id], []);
      await teardown(app, db);
    }
  },
);

test(
  "a membership revoked AFTER proof verification refuses on locked state with zero consumption; restore completes the same proof",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken, stepUpFinalizeTestHook } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const other = await seedTotpUser(db, "PLATFORM_ADMIN");
    const { tenantMemberships } = await import("@aivo/db");
    const { and, eq } = await import("drizzle-orm");
    try {
      await db.insert(tenantMemberships).values({
        userId: user.id,
        tenantId: other.tenant.id,
        role: "PLATFORM_ADMIN",
        status: "active",
      } as any);
      const sid = crypto.randomUUID();
      const bearer = await mintAccessToken(
        db,
        { ...user, tenantId: other.tenant.id },
        "15m",
        { sid },
      );
      const challengeToken = await initiateTotp(app, bearer);
      const code = await totpCode(base32Secret);

      // The revocation lands BETWEEN proof verification and the locked
      // finalization — the exact race the FOR UPDATE reauthorization closes.
      stepUpFinalizeTestHook.afterProofVerified = async () => {
        await db
          .update(tenantMemberships)
          .set({ status: "revoked" })
          .where(
            and(
              eq(tenantMemberships.userId, user.id),
              eq(tenantMemberships.tenantId, other.tenant.id),
            ),
          );
      };
      const refused = await verifyTotp(app, bearer, challengeToken, code);
      stepUpFinalizeTestHook.afterProofVerified = null;
      assert.equal(refused.statusCode, 403, refused.body);
      assert.match((refused.json() as any).error, /context changed/i);

      // Zero consumption: restored membership, the SAME challenge and the
      // SAME code complete.
      await db
        .update(tenantMemberships)
        .set({ status: "active" })
        .where(
          and(
            eq(tenantMemberships.userId, user.id),
            eq(tenantMemberships.tenantId, other.tenant.id),
          ),
        );
      const proper = await verifyTotp(app, bearer, challengeToken, code);
      assert.equal(proper.statusCode, 200, proper.body);
      assert.ok((proper.json() as any).stepUpToken);
    } finally {
      stepUpFinalizeTestHook.afterProofVerified = null;
      await cleanup(db, [user.id, other.user.id], [tenant.id, other.tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "a tenant suspended AFTER proof verification refuses on locked state with zero consumption; reactivation completes the same proof",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken, stepUpFinalizeTestHook } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db);
    const { tenants } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      const sid = crypto.randomUUID();
      const bearer = await mintAccessToken(db, user, "15m", { sid });
      const challengeToken = await initiateTotp(app, bearer);
      const code = await totpCode(base32Secret);

      stepUpFinalizeTestHook.afterProofVerified = async () => {
        await db.update(tenants).set({ status: "suspended" }).where(eq(tenants.id, tenant.id));
      };
      const refused = await verifyTotp(app, bearer, challengeToken, code);
      stepUpFinalizeTestHook.afterProofVerified = null;
      assert.equal(refused.statusCode, 403, refused.body);
      assert.match((refused.json() as any).error, /context changed/i);

      await db.update(tenants).set({ status: "active" }).where(eq(tenants.id, tenant.id));
      const proper = await verifyTotp(app, bearer, challengeToken, code);
      assert.equal(proper.statusCode, 200, proper.body);
      assert.ok((proper.json() as any).stepUpToken);
    } finally {
      stepUpFinalizeTestHook.afterProofVerified = null;
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "an injected signing failure rolls back EVERY consumed proof: the same challenge and the same TOTP code complete on retry",
  { skip: SKIP },
  async () => {
    const { app, db, mintAccessToken, stepUpFinalizeTestHook } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db);
    const { consumedStepUpJtis } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      const sid = crypto.randomUUID();
      const bearer = await mintAccessToken(db, user, "15m", { sid });
      const challengeToken = await initiateTotp(app, bearer);
      const code = await totpCode(base32Secret);

      // The signer dies AFTER the challenge jti and the TOTP timestep were
      // consumed inside the transaction — everything must roll back.
      stepUpFinalizeTestHook.beforeSign = () => {
        throw new Error("injected signing failure");
      };
      const failed = await verifyTotp(app, bearer, challengeToken, code);
      stepUpFinalizeTestHook.beforeSign = null;
      assert.equal(failed.statusCode, 500, failed.body);
      assert.ok(!(failed.json() as any).stepUpToken, "no token on a signing failure");

      // The rollback left NO ledger rows for this user: the challenge jti
      // and the global TOTP timestep both reverted.
      const rows = await db
        .select({ jti: consumedStepUpJtis.jti })
        .from(consumedStepUpJtis)
        .where(eq(consumedStepUpJtis.userId, user.id));
      assert.equal(rows.length, 0, `no consumption may survive the rollback: ${JSON.stringify(rows)}`);

      // Proof intact: the SAME challenge with the SAME code completes.
      const retry = await verifyTotp(app, bearer, challengeToken, code);
      assert.equal(retry.statusCode, 200, retry.body);
      assert.ok((retry.json() as any).stepUpToken);
    } finally {
      stepUpFinalizeTestHook.beforeSign = null;
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);
