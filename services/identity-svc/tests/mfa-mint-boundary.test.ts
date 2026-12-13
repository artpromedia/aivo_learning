/**
 * Final MFA mint boundary (red-team round 5).
 *
 * Both completion cores — code-based completeMfaLogin and
 * webauthnLoginVerifyCore — must reload and LOCK the user row inside one
 * transaction, re-run the door authorization against that locked row, and
 * only then perform any side effect. These tests use the deterministic
 * `mfaMintBoundaryTestHook` (active only under IDENTITY_TEST_MODE=1) to
 * change the user's role AFTER the initial surface check and factor
 * verification but BEFORE the final mint, then assert the refusal leaves
 * zero traces:
 *   - no accessToken in the body;
 *   - no sessions row;
 *   - no admin_sessions row;
 *   - no refresh/surface Set-Cookie;
 *   - no WebAuthn counter update;
 *   - no OTP / recovery-code consumption.
 * Each race test then clears the hook, restores the role and proves the
 * SAME factor still completes — the refusal consumed nothing.
 *
 * Round 6 adds the remaining lifecycle/concurrency races at the same
 * boundary: deactivation and workspace suspension after factor
 * verification, WebAuthn credential deletion/reassignment/counter-CAS
 * conflicts, one-time ceremony jti replay (two concurrent identical
 * assertions → exactly one session), and TOTP rotation/disable freshness.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

// Arms the test-only mint-boundary hook in src/routes/auth.ts (checked
// per-request together with NODE_ENV !== "production").
process.env.IDENTITY_TEST_MODE = "1";

// Dev fallback accepted by the receiver outside production (see
// @aivo/security internal-service-token).
const INTERNAL_KEY = "aivo-internal-dev-key";
const PASSWORD = "Str0ng-Passw0rd!42mint";

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { mfaMintBoundaryTestHook } = await import("../src/routes/auth.js");
  mfaMintBoundaryTestHook.beforeFinalMint = null;
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

/** Seed a TOTP-enrolled user; returns the base32 secret for code generation. */
async function seedTotpUser(db: any, role: string, tenantType = "B2B_DISTRICT") {
  const { tenants, users } = await import("@aivo/db");
  const { encryptSecret } = await import("@aivo/security");
  const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
  const { base32Secret } = generateTotpSecret("mint-boundary-test");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Mint Boundary ${stamp()}`, type: tenantType } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `mint-boundary-${stamp()}@example.test`,
      name: "Mint Boundary Tester",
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

async function setRole(db: any, userId: string, role: string) {
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(users).set({ role }).where(eq(users.id, userId));
}

/** Arms the hook to flip the user's role exactly once, then disarm itself. */
async function armRoleFlip(db: any, userId: string, role: string) {
  const { mfaMintBoundaryTestHook } = await import("../src/routes/auth.js");
  mfaMintBoundaryTestHook.beforeFinalMint = async (info) => {
    mfaMintBoundaryTestHook.beforeFinalMint = null;
    assert.equal(info.userId, userId, "hook fired for the user under test");
    await setRole(db, userId, role);
  };
}

async function disarmHook() {
  const { mfaMintBoundaryTestHook } = await import("../src/routes/auth.js");
  mfaMintBoundaryTestHook.beforeFinalMint = null;
}

/** Arms the hook to run an arbitrary mutation exactly once (round 6). */
async function armHook(fn: () => Promise<void>) {
  const { mfaMintBoundaryTestHook } = await import("../src/routes/auth.js");
  mfaMintBoundaryTestHook.beforeFinalMint = async () => {
    mfaMintBoundaryTestHook.beforeFinalMint = null;
    await fn();
  };
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, sessions, mfaCodes, adminSessions, mfaRecoveryCodes, consumedStepUpJtis } =
    await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db.delete(consumedStepUpJtis).where(inArray(consumedStepUpJtis.userId, userIds));
  await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
  await db.delete(mfaRecoveryCodes).where(inArray(mfaRecoveryCodes.userId, userIds));
  // Successful internal-role completions also book an admin_sessions row
  // (user_id FK) — remove it before the user.
  await db.delete(adminSessions).where(inArray(adminSessions.userId, userIds));
  await db.delete(sessions).where(inArray(sessions.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

async function countSessions(db: any, userId: string): Promise<number> {
  const { sessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(sessions).where(eq(sessions.userId, userId));
  return rows.length;
}

async function countAdminSessions(db: any, userId: string): Promise<number> {
  const { adminSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select().from(adminSessions).where(eq(adminSessions.userId, userId));
  return rows.length;
}

/** Every refusal-side-effect assertion in one place. */
async function assertNothingMinted(
  db: any,
  userId: string,
  res: { statusCode: number; body: string; json(): unknown; headers: Record<string, unknown> },
) {
  const body = res.json() as any;
  assert.ok(!("accessToken" in body), "no accessToken in the refusal body");
  assert.ok(!("user" in body), "no user payload in the refusal body");
  assert.equal(res.headers["set-cookie"], undefined, "no refresh/surface cookie set");
  assert.equal(await countSessions(db, userId), 0, "no sessions row");
  assert.equal(await countAdminSessions(db, userId), 0, "no admin_sessions row");
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  assert.equal(row.lastLoginAt, null, "no last-login stamp");
}

function assertTypedRefusal(res: { statusCode: number; body: string; json(): unknown }) {
  assert.equal(res.statusCode, 403, res.body);
  const body = res.json() as any;
  assert.equal(body.error, "platform_surface_required");
  assert.equal(body.next, "https://admin.aivolearning.com/login");
}

// ── Software authenticator (same construction as mfa-surface-binding) ──────

const RP_ID = "localhost";
const ORIGIN = "https://admin.test";

function coseFromEcJwk(jwk: { x?: string; y?: string }): Buffer {
  const x = Buffer.from(jwk.x!, "base64url");
  const y = Buffer.from(jwk.y!, "base64url");
  // CBOR map {1:2 (kty EC2), 3:-7 (ES256), -1:1 (P-256), -2:x, -3:y}
  return Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]),
    x,
    Buffer.from([0x22, 0x58, 0x20]),
    y,
  ]);
}

function makeSoftwareAuthenticator() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" }) as { x?: string; y?: string };
  const credentialId = crypto.randomBytes(32).toString("base64url");
  const cosePublicKey = coseFromEcJwk(jwk).toString("base64");
  function signAssertion(challengeB64url: string, counter: number) {
    const clientDataJSON = Buffer.from(
      JSON.stringify({
        type: "webauthn.get",
        challenge: challengeB64url,
        origin: ORIGIN,
        crossOrigin: false,
      }),
    );
    const rpIdHash = crypto.createHash("sha256").update(RP_ID).digest();
    const flags = Buffer.from([0x01]); // UP (requireUserVerification is false)
    const counterBuf = Buffer.alloc(4);
    counterBuf.writeUInt32BE(counter);
    const authenticatorData = Buffer.concat([rpIdHash, flags, counterBuf]);
    const clientDataHash = crypto.createHash("sha256").update(clientDataJSON).digest();
    const signature = crypto
      .createSign("SHA256")
      .update(Buffer.concat([authenticatorData, clientDataHash]))
      .sign(privateKey);
    return {
      id: credentialId,
      rawId: credentialId,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: clientDataJSON.toString("base64url"),
        authenticatorData: authenticatorData.toString("base64url"),
        signature: signature.toString("base64url"),
      },
    };
  }
  return { credentialId, cosePublicKey, signAssertion };
}

async function withWebauthnEnv(fn: () => Promise<void>): Promise<void> {
  const priorRp = process.env.WEBAUTHN_RP_ID;
  const priorOrigins = process.env.WEBAUTHN_ORIGINS;
  try {
    process.env.WEBAUTHN_RP_ID = RP_ID;
    process.env.WEBAUTHN_ORIGINS = ORIGIN;
    await fn();
  } finally {
    if (priorRp === undefined) delete process.env.WEBAUTHN_RP_ID;
    else process.env.WEBAUTHN_RP_ID = priorRp;
    if (priorOrigins === undefined) delete process.env.WEBAUTHN_ORIGINS;
    else process.env.WEBAUTHN_ORIGINS = priorOrigins;
  }
}

// ── Code door: customer plane ───────────────────────────────────────────────

test(
  "customer TOTP door: a role flip after factor verification refuses at the locked boundary with zero side effects",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      assert.equal(login.statusCode, 200, login.body);
      const { mfaToken } = login.json() as any;

      // The initial surface check passes (customer challenge, PARENT row) —
      // then the hook promotes the row to a platform role before the mint.
      await armRoleFlip(db, user.id, "PLATFORM_ADMIN");
      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assertTypedRefusal(verify);
      await assertNothingMinted(db, user.id, verify);

      // The wrong-plane completion attempt is audited at the boundary.
      const { auditEvents } = await import("@aivo/db");
      const { eq, desc } = await import("drizzle-orm");
      const [audit] = await db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.userId, user.id))
        .orderBy(desc(auditEvents.createdAt))
        .limit(1);
      assert.equal(audit?.eventType, "ADMIN_LOGIN_FAILURE");
      assert.equal((audit?.details as any)?.boundary, "final-mint");

      // Same factor, role restored, hook cleared → completes. The refusal
      // consumed nothing.
      await disarmHook();
      await setRole(db, user.id, "PARENT");
      const retry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(retry.statusCode, 200, retry.body);
      assert.ok((retry.json() as any).accessToken);
      assert.equal(await countSessions(db, user.id), 1, "one session minted on the clean retry");
      assert.ok(
        String(retry.headers["set-cookie"]).includes("refreshToken="),
        "refresh cookie set on the clean retry",
      );
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "customer email-OTP door: the boundary refusal leaves the code unconsumed with attempts unchanged",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    const { mfaCodes, users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      // Email-method user with a known OTP row (inserted directly — the
      // door only trusts the stored hash).
      await db.update(users).set({ mfaMethod: "email" }).where(eq(users.id, user.id));
      const { hashOtpCode, signJWT } = await import("@aivo/security");
      const [otpRow] = await db
        .insert(mfaCodes)
        .values({
          userId: user.id,
          codeHash: hashOtpCode("123456"),
          purpose: "login",
          used: false,
          attempts: 0,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        } as any)
        .returning();
      const mfaToken = await signJWT(
        {
          sub: user.id,
          tenantId: tenant.id,
          role: "PARENT",
          email: user.email,
          purpose: "mfa",
          mfaMethod: "email",
          authSurface: "customer-public",
          // Round 7: completion doors consume the challenge jti.
          jti: crypto.randomUUID(),
        } as any,
        "15m",
      );

      await armRoleFlip(db, user.id, "PLATFORM_ADMIN");
      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: "123456" },
      });
      assertTypedRefusal(verify);
      await assertNothingMinted(db, user.id, verify);

      const [afterRefusal] = await db
        .select()
        .from(mfaCodes)
        .where(eq(mfaCodes.id, otpRow.id))
        .limit(1);
      assert.equal(afterRefusal.used, false, "OTP not consumed by the refusal");
      assert.equal(afterRefusal.usedAt, null, "no usedAt stamp");
      assert.equal(afterRefusal.attempts, 0, "no attempt burned by the refusal");

      // Clean retry with the SAME code completes and consumes it in the
      // mint transaction.
      await disarmHook();
      await setRole(db, user.id, "PARENT");
      const retry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: "123456" },
      });
      assert.equal(retry.statusCode, 200, retry.body);
      const [afterSuccess] = await db
        .select()
        .from(mfaCodes)
        .where(eq(mfaCodes.id, otpRow.id))
        .limit(1);
      assert.equal(afterSuccess.used, true, "OTP consumed atomically with the mint");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "customer recovery-code door: the boundary refusal leaves the recovery code redeemable",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    void base32Secret;
    try {
      const { regenerateRecoveryCodes, countActiveRecoveryCodes } = await import(
        "../src/services/mfa-recovery.js"
      );
      const codes = await regenerateRecoveryCodes(db, user.id);
      assert.equal(codes.length, 10);

      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken } = login.json() as any;

      await armRoleFlip(db, user.id, "PLATFORM_ADMIN");
      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: codes[0] },
      });
      assertTypedRefusal(verify);
      await assertNothingMinted(db, user.id, verify);
      assert.equal(
        await countActiveRecoveryCodes(db, user.id),
        10,
        "no recovery code consumed by the refusal",
      );

      // The SAME code still redeems once the role is restored.
      await disarmHook();
      await setRole(db, user.id, "PARENT");
      const retry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: codes[0] },
      });
      assert.equal(retry.statusCode, 200, retry.body);
      assert.equal((retry.json() as any).usedRecoveryCode, true);
      assert.equal(
        await countActiveRecoveryCodes(db, user.id),
        9,
        "the code burned atomically with the mint",
      );
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

// ── Code door: platform plane ───────────────────────────────────────────────

test(
  "platform code door: a role demotion after factor verification refuses wrong_surface with no admin session",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN");
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/admin-login",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { email: user.email, password: PASSWORD },
      });
      assert.equal(login.statusCode, 200, login.body);
      const { mfaToken } = login.json() as any;

      // Initial platform check passes — then the row loses its platform
      // role before the mint.
      await armRoleFlip(db, user.id, "TEACHER");
      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/admin/verify-mfa",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(verify.statusCode, 403, verify.body);
      assert.equal((verify.json() as any).error, "wrong_surface");
      await assertNothingMinted(db, user.id, verify);

      // Restored, the same challenge completes with the full platform
      // bookkeeping (sessions + admin_sessions).
      await disarmHook();
      await setRole(db, user.id, "PLATFORM_ADMIN");
      const retry = await app.inject({
        method: "POST",
        url: "/api/auth/admin/verify-mfa",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(retry.statusCode, 200, retry.body);
      assert.equal(await countSessions(db, user.id), 1);
      assert.equal(await countAdminSessions(db, user.id), 1);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

// ── WebAuthn door: both planes ──────────────────────────────────────────────

test(
  "platform passkey door: a demotion between signature verification and mint refuses and leaves the counter untouched",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const authenticator = makeSoftwareAuthenticator();
    const { webauthnCredentials } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.insert(webauthnCredentials).values({
      userId: user.id,
      credentialId: authenticator.credentialId,
      publicKey: authenticator.cosePublicKey,
      counter: 0,
    } as any);
    try {
      await withWebauthnEnv(async () => {
        const login = await app.inject({
          method: "POST",
          url: "/api/auth/admin-login",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { email: user.email, password: PASSWORD },
        });
        const { mfaToken } = login.json() as any;

        const options = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken },
        });
        assert.equal(options.statusCode, 200, options.body);
        const optBody = options.json() as any;
        const assertion = authenticator.signAssertion(optBody.options.challenge, 7);

        // The ceremony's signature verifies — then the row loses its
        // platform role before the mint.
        await armRoleFlip(db, user.id, "TEACHER");
        const verify = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: optBody.challengeToken, response: assertion },
        });
        assert.equal(verify.statusCode, 403, verify.body);
        assert.equal((verify.json() as any).error, "wrong_surface");
        await assertNothingMinted(db, user.id, verify);

        const [afterRefusal] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(afterRefusal.counter), 0, "no counter update on refusal");
        assert.equal(afterRefusal.lastUsedAt, null, "no lastUsedAt stamp on refusal");

        // Restored role + a FRESH ceremony completes; only now the counter
        // advances (inside the mint transaction).
        await disarmHook();
        await setRole(db, user.id, "PLATFORM_ADMIN");
        const options2 = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken },
        });
        assert.equal(options2.statusCode, 200, options2.body);
        const optBody2 = options2.json() as any;
        const assertion2 = authenticator.signAssertion(optBody2.options.challenge, 8);
        const done = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: optBody2.challengeToken, response: assertion2 },
        });
        assert.equal(done.statusCode, 200, done.body);
        assert.equal((done.json() as any).user.role, "PLATFORM_ADMIN");
        const [afterSuccess] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(afterSuccess.counter), 8, "counter advanced with the mint");
        assert.equal(await countSessions(db, user.id), 1);
        assert.equal(await countAdminSessions(db, user.id), 1);
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "customer passkey door: a promotion to a platform role refuses with the typed contract and no counter bump",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    const authenticator = makeSoftwareAuthenticator();
    const { webauthnCredentials } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.insert(webauthnCredentials).values({
      userId: user.id,
      credentialId: authenticator.credentialId,
      publicKey: authenticator.cosePublicKey,
      counter: 0,
    } as any);
    try {
      await withWebauthnEnv(async () => {
        const login = await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: { email: user.email, password: PASSWORD },
        });
        const { mfaToken } = login.json() as any;

        const options = await app.inject({
          method: "POST",
          url: "/api/auth/mfa/webauthn/login/options",
          payload: { mfaToken },
        });
        assert.equal(options.statusCode, 200, options.body);
        const optBody = options.json() as any;
        const assertion = authenticator.signAssertion(optBody.options.challenge, 5);

        await armRoleFlip(db, user.id, "PLATFORM_ADMIN");
        const verify = await app.inject({
          method: "POST",
          url: "/api/auth/mfa/webauthn/login/verify",
          payload: { challengeToken: optBody.challengeToken, response: assertion },
        });
        assertTypedRefusal(verify);
        await assertNothingMinted(db, user.id, verify);

        const [afterRefusal] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(afterRefusal.counter), 0, "no counter update on refusal");

        // Restored role + a FRESH ceremony completes on the public door;
        // the counter advances only with the mint.
        await disarmHook();
        await setRole(db, user.id, "PARENT");
        const options2 = await app.inject({
          method: "POST",
          url: "/api/auth/mfa/webauthn/login/options",
          payload: { mfaToken },
        });
        assert.equal(options2.statusCode, 200, options2.body);
        const optBody2 = options2.json() as any;
        const assertion2 = authenticator.signAssertion(optBody2.options.challenge, 6);
        const done = await app.inject({
          method: "POST",
          url: "/api/auth/mfa/webauthn/login/verify",
          payload: { challengeToken: optBody2.challengeToken, response: assertion2 },
        });
        assert.equal(done.statusCode, 200, done.body);
        assert.equal((done.json() as any).user.role, "PARENT");
        assert.ok((done.json() as any).accessToken);
        const [afterSuccess] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(afterSuccess.counter), 6, "counter advanced with the mint");
        assert.equal(await countSessions(db, user.id), 1, "one session on the clean retry");
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

// ── Round 6: lifecycle reauthorization at the boundary ─────────────────────

test(
  "customer TOTP door: deactivation after factor verification refuses at the boundary with zero side effects",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken } = login.json() as any;

      await armHook(async () => {
        await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, user.id));
      });
      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(verify.statusCode, 403, verify.body);
      assert.match((verify.json() as any).error, /deactivated/i);
      await assertNothingMinted(db, user.id, verify);

      // Reactivated → the same factor completes.
      await disarmHook();
      await db.update(users).set({ deactivatedAt: null }).where(eq(users.id, user.id));
      const retry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(retry.statusCode, 200, retry.body);
      assert.equal(await countSessions(db, user.id), 1);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "platform passkey door: deactivation between signature verification and mint refuses with no counter update",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const authenticator = makeSoftwareAuthenticator();
    const { webauthnCredentials, users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.insert(webauthnCredentials).values({
      userId: user.id,
      credentialId: authenticator.credentialId,
      publicKey: authenticator.cosePublicKey,
      counter: 0,
    } as any);
    try {
      await withWebauthnEnv(async () => {
        const login = await app.inject({
          method: "POST",
          url: "/api/auth/admin-login",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { email: user.email, password: PASSWORD },
        });
        const { mfaToken } = login.json() as any;
        const options = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken },
        });
        const optBody = options.json() as any;
        const assertion = authenticator.signAssertion(optBody.options.challenge, 3);

        await armHook(async () => {
          await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, user.id));
        });
        const verify = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: optBody.challengeToken, response: assertion },
        });
        assert.equal(verify.statusCode, 403, verify.body);
        assert.match((verify.json() as any).error, /deactivated/i);
        await assertNothingMinted(db, user.id, verify);
        const [cred] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(cred.counter), 0, "no counter update for a deactivated account");
        assert.equal(cred.lastUsedAt, null);
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "customer TOTP door: workspace suspension after factor verification refuses at the boundary",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    const { tenants } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken } = login.json() as any;

      await armHook(async () => {
        await db.update(tenants).set({ status: "suspended" }).where(eq(tenants.id, tenant.id));
      });
      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(verify.statusCode, 403, verify.body);
      assert.equal((verify.json() as any).error, "tenant_suspended");
      await assertNothingMinted(db, user.id, verify);

      await disarmHook();
      await db.update(tenants).set({ status: "active" }).where(eq(tenants.id, tenant.id));
      const retry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(retry.statusCode, 200, retry.body);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "round 2 / R: a suspended district still mints for a fully released family; an enrolled family is refused",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenants, users, learners } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const seedFamily = async (released: boolean) => {
      const f = await seedTotpUser(db, "PARENT", "B2B_DISTRICT");
      const [lu] = await db
        .insert(users)
        .values({ tenantId: f.tenant.id, name: "Kid", role: "LEARNER" } as any)
        .returning();
      await db.insert(learners).values({
        tenantId: f.tenant.id,
        userId: lu.id,
        parentId: f.user.id,
        name: "Kid",
        districtReleasedAt: released ? new Date() : null,
      } as any);
      await db.update(tenants).set({ status: "suspended" }).where(eq(tenants.id, f.tenant.id));
      return f;
    };
    const mfaLogin = async (f: Awaited<ReturnType<typeof seedTotpUser>>) => {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: f.user.email, password: PASSWORD },
      });
      // Round 2 suspension enforcement: a refused family is stopped at the
      // password step, before any challenge — return that refusal.
      if (!(login.json() as any).mfaPending) return login;
      const { mfaToken } = login.json() as any;
      return app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(f.base32Secret) },
      });
    };
    try {
      const releasedFamily = await seedFamily(true);
      const ok = await mfaLogin(releasedFamily);
      assert.equal(ok.statusCode, 200, ok.body);
      assert.ok((ok.json() as any).accessToken);

      const enrolledFamily = await seedFamily(false);
      const refused = await mfaLogin(enrolledFamily);
      assert.equal(refused.statusCode, 403, refused.body);
      assert.equal((refused.json() as any).error, "tenant_suspended");
      assert.ok(!("mfaPending" in (refused.json() as any)), "refused at the password step: no MFA challenge is sent");
      await assertNothingMinted(db, enrolledFamily.user.id, refused);
    } finally {
      await teardown(app, db);
    }
  },
);

// ── Round 6: WebAuthn credential CAS + one-time ceremony ───────────────────

test(
  "platform passkey door: credential deleted between verification and mint refuses",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const authenticator = makeSoftwareAuthenticator();
    const { webauthnCredentials } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.insert(webauthnCredentials).values({
      userId: user.id,
      credentialId: authenticator.credentialId,
      publicKey: authenticator.cosePublicKey,
      counter: 0,
    } as any);
    try {
      await withWebauthnEnv(async () => {
        const login = await app.inject({
          method: "POST",
          url: "/api/auth/admin-login",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { email: user.email, password: PASSWORD },
        });
        const { mfaToken } = login.json() as any;
        const options = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken },
        });
        const optBody = options.json() as any;
        const assertion = authenticator.signAssertion(optBody.options.challenge, 4);

        await armHook(async () => {
          await db
            .delete(webauthnCredentials)
            .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
        });
        const verify = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: optBody.challengeToken, response: assertion },
        });
        assert.equal(verify.statusCode, 400, verify.body);
        await assertNothingMinted(db, user.id, verify);
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "platform passkey door: credential reassigned to another user between verification and mint refuses",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const other = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    const authenticator = makeSoftwareAuthenticator();
    const { webauthnCredentials } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.insert(webauthnCredentials).values({
      userId: user.id,
      credentialId: authenticator.credentialId,
      publicKey: authenticator.cosePublicKey,
      counter: 0,
    } as any);
    try {
      await withWebauthnEnv(async () => {
        const login = await app.inject({
          method: "POST",
          url: "/api/auth/admin-login",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { email: user.email, password: PASSWORD },
        });
        const { mfaToken } = login.json() as any;
        const options = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken },
        });
        const optBody = options.json() as any;
        const assertion = authenticator.signAssertion(optBody.options.challenge, 5);

        await armHook(async () => {
          await db
            .update(webauthnCredentials)
            .set({ userId: other.user.id })
            .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
        });
        const verify = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: optBody.challengeToken, response: assertion },
        });
        assert.equal(verify.statusCode, 400, verify.body);
        await assertNothingMinted(db, user.id, verify);
        assert.equal(await countSessions(db, other.user.id), 0, "no session for the new owner");
        const [cred] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(cred.counter), 0, "reassigned credential untouched");
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [user.id, other.user.id], [tenant.id, other.tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "platform passkey door: two concurrent replays of the SAME counter-0 assertion mint exactly one session",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const authenticator = makeSoftwareAuthenticator();
    const { webauthnCredentials } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.insert(webauthnCredentials).values({
      userId: user.id,
      credentialId: authenticator.credentialId,
      publicKey: authenticator.cosePublicKey,
      counter: 0,
    } as any);
    try {
      await withWebauthnEnv(async () => {
        const login = await app.inject({
          method: "POST",
          url: "/api/auth/admin-login",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { email: user.email, password: PASSWORD },
        });
        const { mfaToken } = login.json() as any;
        const options = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken },
        });
        const optBody = options.json() as any;
        // Counter stays 0: a counter-less authenticator, where the CAS
        // alone can never detect a replay — the one-time jti must.
        const assertion = authenticator.signAssertion(optBody.options.challenge, 0);

        const [a, b] = await Promise.all([
          app.inject({
            method: "POST",
            url: "/api/auth/admin/mfa/webauthn/login/verify",
            headers: { "x-internal-key": INTERNAL_KEY },
            payload: { challengeToken: optBody.challengeToken, response: assertion },
          }),
          app.inject({
            method: "POST",
            url: "/api/auth/admin/mfa/webauthn/login/verify",
            headers: { "x-internal-key": INTERNAL_KEY },
            payload: { challengeToken: optBody.challengeToken, response: assertion },
          }),
        ]);
        const statuses = [a.statusCode, b.statusCode].sort();
        assert.deepEqual(statuses, [200, 400], `${a.body} | ${b.body}`);
        assert.equal(await countSessions(db, user.id), 1, "exactly one session");
        assert.equal(await countAdminSessions(db, user.id), 1, "exactly one admin session");

        // A later sequential replay of the same assertion also refuses.
        const replay = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: optBody.challengeToken, response: assertion },
        });
        assert.equal(replay.statusCode, 400, replay.body);
        assert.equal(await countSessions(db, user.id), 1, "still exactly one session");
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "platform passkey door: counter moved by another successful assertion fails the CAS and refuses",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedTotpUser(db, "PLATFORM_ADMIN");
    const authenticator = makeSoftwareAuthenticator();
    const { webauthnCredentials } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.insert(webauthnCredentials).values({
      userId: user.id,
      credentialId: authenticator.credentialId,
      publicKey: authenticator.cosePublicKey,
      counter: 0,
    } as any);
    try {
      await withWebauthnEnv(async () => {
        const login = await app.inject({
          method: "POST",
          url: "/api/auth/admin-login",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { email: user.email, password: PASSWORD },
        });
        const { mfaToken } = login.json() as any;
        const options = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken },
        });
        const optBody = options.json() as any;
        const assertion = authenticator.signAssertion(optBody.options.challenge, 9);

        // Another assertion completes first (simulated at the row): the
        // stored counter no longer equals the one this verification used.
        await armHook(async () => {
          await db
            .update(webauthnCredentials)
            .set({ counter: 12 })
            .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
        });
        const verify = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: optBody.challengeToken, response: assertion },
        });
        assert.equal(verify.statusCode, 400, verify.body);
        await assertNothingMinted(db, user.id, verify);
        const [cred] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(cred.counter), 12, "the concurrent winner's counter stands");
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

// ── Round 6: TOTP factor freshness ──────────────────────────────────────────

test(
  "customer TOTP door: secret rotation or method disable between verification and mint refuses",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { encryptSecret } = await import("@aivo/security");
    const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
    const originalEncrypted = user.totpSecretEncrypted;
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken } = login.json() as any;

      // Rotated secret → refuse.
      await armHook(async () => {
        const rotated = generateTotpSecret("mint-boundary-rotated").base32Secret;
        await db
          .update(users)
          .set({ totpSecretEncrypted: encryptSecret(rotated) })
          .where(eq(users.id, user.id));
      });
      const rotatedTry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(rotatedTry.statusCode, 401, rotatedTry.body);
      assert.match((rotatedTry.json() as any).error, /factor changed/i);
      await assertNothingMinted(db, user.id, rotatedTry);

      // Method disabled (flipped to email) → refuse.
      await db
        .update(users)
        .set({ totpSecretEncrypted: originalEncrypted })
        .where(eq(users.id, user.id));
      await armHook(async () => {
        await db.update(users).set({ mfaMethod: "email" }).where(eq(users.id, user.id));
      });
      const disabledTry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(disabledTry.statusCode, 401, disabledTry.body);
      assert.match((disabledTry.json() as any).error, /factor changed/i);
      await assertNothingMinted(db, user.id, disabledTry);

      // Generic MFA disable (mfaEnabled=false, method/secret intact) → refuse.
      await db.update(users).set({ mfaMethod: "totp" }).where(eq(users.id, user.id));
      await armHook(async () => {
        await db.update(users).set({ mfaEnabled: false }).where(eq(users.id, user.id));
      });
      const genericDisableTry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(genericDisableTry.statusCode, 401, genericDisableTry.body);
      assert.match((genericDisableTry.json() as any).error, /factor changed/i);
      await assertNothingMinted(db, user.id, genericDisableTry);

      // Fully restored → the same factor completes.
      await disarmHook();
      await db.update(users).set({ mfaEnabled: true, mfaMethod: "totp" }).where(eq(users.id, user.id));
      const retry = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assert.equal(retry.statusCode, 200, retry.body);
      assert.equal(await countSessions(db, user.id), 1);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

// ── Round 7: one challenge + one TOTP timestep mint exactly once ────────────

test(
  "customer TOTP door: two concurrent completions of one challenge mint exactly one session; the challenge and timestep never mint again",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken } = login.json() as any;
      const code = await totpCode(base32Secret);

      const [a, b] = await Promise.all([
        app.inject({ method: "POST", url: "/api/auth/verify-mfa", payload: { mfaToken, code } }),
        app.inject({ method: "POST", url: "/api/auth/verify-mfa", payload: { mfaToken, code } }),
      ]);
      const statuses = [a.statusCode, b.statusCode].sort();
      assert.equal(statuses[0], 200, `${a.body} | ${b.body}`);
      assert.ok(statuses[1] >= 400, "exactly one winner");
      assert.equal(await countSessions(db, user.id), 1, "exactly one session");

      // Sequential replay of the SAME challenge refuses — even with a
      // fresh code from the next timestep (the challenge jti is consumed).
      const nextCode = await totpCode(base32Secret, Date.now() + 30_000);
      const challengeReplay = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: nextCode },
      });
      assert.equal(challengeReplay.statusCode, 401, challengeReplay.body);
      assert.equal(await countSessions(db, user.id), 1, "still one session");

      // A FRESH challenge with the SAME already-used code refuses too —
      // one accept per RFC-6238 timestep.
      const login2 = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken: mfaToken2 } = login2.json() as any;
      const timestepReplay = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken: mfaToken2, code },
      });
      assert.equal(timestepReplay.statusCode, 400, timestepReplay.body);
      assert.equal(await countSessions(db, user.id), 1, "timestep replay minted nothing");

      // A fresh challenge with a LATER timestep's code succeeds.
      const login3 = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken: mfaToken3 } = login3.json() as any;
      const fresh = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken: mfaToken3, code: nextCode },
      });
      assert.equal(fresh.statusCode, 200, fresh.body);
      assert.equal(await countSessions(db, user.id), 2, "fresh challenge + fresh timestep mints");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "platform TOTP door: two concurrent completions of one challenge mint exactly one session and one admin session",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN");
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/admin-login",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { email: user.email, password: PASSWORD },
      });
      const { mfaToken } = login.json() as any;
      const code = await totpCode(base32Secret);

      const [a, b] = await Promise.all([
        app.inject({
          method: "POST",
          url: "/api/auth/admin/verify-mfa",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken, code },
        }),
        app.inject({
          method: "POST",
          url: "/api/auth/admin/verify-mfa",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken, code },
        }),
      ]);
      const statuses = [a.statusCode, b.statusCode].sort();
      assert.equal(statuses[0], 200, `${a.body} | ${b.body}`);
      assert.ok(statuses[1] >= 400, "exactly one winner");
      assert.equal(await countSessions(db, user.id), 1, "exactly one session");
      assert.equal(await countAdminSessions(db, user.id), 1, "exactly one admin session");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);
