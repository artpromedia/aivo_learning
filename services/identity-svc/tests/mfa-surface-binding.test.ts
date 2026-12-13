/**
 * MFA challenge ↔ authentication-surface binding (red-team round 3).
 *
 * Every login door stamps its challenge with `authSurface`
 * ("customer-public" | "customer-enterprise" | "platform"), and the
 * completion doors enforce the plane split:
 *   - the PUBLIC doors (/api/auth/verify-mfa, /api/auth/mfa/resend, the
 *     WebAuthn login ceremony) refuse a platform-stamped challenge OR a
 *     platform-role holder with the typed 403 platform_surface_required
 *     contract — pre-rollout unstamped tokens are caught by the role check;
 *   - the CONTROL-PLANE doors (/api/auth/admin/verify-mfa,
 *     /api/auth/admin/mfa/resend) sit behind the shared x-internal-key and
 *     complete ONLY platform-stamped challenges held by platform roles.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

// Dev fallback accepted by the receiver outside production (see
// @aivo/security internal-service-token).
const INTERNAL_KEY = "aivo-internal-dev-key";
const PASSWORD = "Str0ng-Passw0rd!42surf";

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
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

/** Seed a TOTP-enrolled user; returns the base32 secret for code generation. */
async function seedTotpUser(db: any, role: string, tenantType = "B2B_DISTRICT") {
  const { tenants, users } = await import("@aivo/db");
  const { encryptSecret } = await import("@aivo/security");
  const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
  const { base32Secret } = generateTotpSecret("surface-binding-test");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `MFA Surface ${stamp()}`, type: tenantType } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `mfa-surface-${stamp()}@example.test`,
      name: "Surface Tester",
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

async function totpCode(base32Secret: string): Promise<string> {
  const { Secret, TOTP } = await import("otpauth");
  const totp = new TOTP({
    issuer: process.env.TOTP_ISSUER || "AIVO Learning",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(base32Secret),
  });
  return totp.generate();
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, sessions, mfaCodes, adminSessions } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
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

function assertTypedRefusal(res: { statusCode: number; body: string; json(): unknown }) {
  assert.equal(res.statusCode, 403, res.body);
  const body = res.json() as any;
  assert.equal(body.error, "platform_surface_required");
  assert.equal(body.next, "https://admin.aivolearning.com/login");
  assert.ok(!("accessToken" in body) && !("user" in body), "nothing minted");
}

test(
  "a platform challenge is stamped and never completes on ANY public door",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "PLATFORM_ADMIN");
    try {
      // The platform door stamps its challenge.
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/admin-login",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { email: user.email, password: PASSWORD },
      });
      assert.equal(login.statusCode, 200, login.body);
      const { mfaPending, mfaToken, mfaMethod } = login.json() as any;
      assert.equal(mfaPending, true);
      assert.equal(mfaMethod, "totp");
      const { verifyJWT } = await import("@aivo/security");
      const claims = (await verifyJWT(mfaToken, { tokenUse: "exchange" })) as any;
      assert.equal(claims.authSurface, "platform", "admin-login stamps its surface");

      // Public verify-mfa: typed refusal even with a VALID code — and no session.
      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken, code: await totpCode(base32Secret) },
      });
      assertTypedRefusal(verify);
      assert.equal(await countSessions(db, user.id), 0, "no session minted");

      // Public resend: typed refusal for a platform EMAIL challenge (crafted —
      // the TOTP path would 400 on method before reaching the gate).
      const { signJWT } = await import("@aivo/security");
      const emailChallenge = await signJWT(
        {
          sub: user.id,
          tenantId: "",
          role: "",
          email: user.email,
          purpose: "mfa",
          mfaMethod: "email",
          authSurface: "platform",
        } as any,
        "15m",
      );
      const resend = await app.inject({
        method: "POST",
        url: "/api/auth/mfa/resend",
        payload: { mfaToken: emailChallenge },
      });
      assertTypedRefusal(resend);

      // WebAuthn ceremony doors: options refuses the platform challenge…
      const options = await app.inject({
        method: "POST",
        url: "/api/auth/mfa/webauthn/login/options",
        payload: { mfaToken },
      });
      assertTypedRefusal(options);

      // …and verify refuses a platform-stamped ceremony token outright.
      const { signWebauthnChallenge } = await import("../src/services/mfa-webauthn.js");
      const ceremonyToken = await signWebauthnChallenge({
        userId: user.id,
        challenge: "dGVzdC1jaGFsbGVuZ2U",
        purpose: "login",
        authSurface: "platform",
      });
      const wverify = await app.inject({
        method: "POST",
        url: "/api/auth/mfa/webauthn/login/verify",
        payload: { challengeToken: ceremonyToken, response: { id: "AAAA" } },
      });
      assertTypedRefusal(wverify);
      assert.equal(await countSessions(db, user.id), 0, "still no session");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "a pre-rollout UNSTAMPED challenge for a platform identity is still refused (role catch)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user, base32Secret } = await seedTotpUser(db, "SUPPORT");
    try {
      const { signJWT } = await import("@aivo/security");
      const legacyToken = await signJWT(
        {
          sub: user.id,
          tenantId: "",
          role: "",
          email: user.email,
          purpose: "mfa",
          mfaMethod: "totp",
          // no authSurface — minted before the rollout
        } as any,
        "15m",
      );
      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken: legacyToken, code: await totpCode(base32Secret) },
      });
      assertTypedRefusal(verify);
      assert.equal(await countSessions(db, user.id), 0, "no session minted");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "the control-plane door: internal-key-gated, platform-only, and it completes the challenge",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const platform = await seedTotpUser(db, "PLATFORM_ADMIN");
    const parent = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/admin-login",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { email: platform.user.email, password: PASSWORD },
      });
      const { mfaToken } = login.json() as any;
      const code = await totpCode(platform.base32Secret);

      // No key / wrong key → 401, nothing verified.
      const noKey = await app.inject({
        method: "POST",
        url: "/api/auth/admin/verify-mfa",
        payload: { mfaToken, code },
      });
      assert.equal(noKey.statusCode, 401, noKey.body);
      const wrongKey = await app.inject({
        method: "POST",
        url: "/api/auth/admin/verify-mfa",
        headers: { "x-internal-key": "not-the-shared-secret" },
        payload: { mfaToken, code },
      });
      assert.equal(wrongKey.statusCode, 401, wrongKey.body);
      assert.equal(await countSessions(db, platform.user.id), 0);

      // A CUSTOMER challenge never completes on the control-plane door.
      const parentLogin = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: parent.user.email, password: PASSWORD },
      });
      assert.equal(parentLogin.statusCode, 200, parentLogin.body);
      const parentChallenge = (parentLogin.json() as any).mfaToken;
      const { verifyJWT } = await import("@aivo/security");
      assert.equal(
        ((await verifyJWT(parentChallenge, { tokenUse: "exchange" })) as any).authSurface,
        "customer-public",
        "public login stamps its surface",
      );
      const crossPlane = await app.inject({
        method: "POST",
        url: "/api/auth/admin/verify-mfa",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { mfaToken: parentChallenge, code: await totpCode(parent.base32Secret) },
      });
      assert.equal(crossPlane.statusCode, 403, crossPlane.body);
      assert.equal((crossPlane.json() as any).error, "wrong_surface");
      assert.equal(await countSessions(db, parent.user.id), 0);

      // The real platform completion: key + platform challenge + valid code.
      const done = await app.inject({
        method: "POST",
        url: "/api/auth/admin/verify-mfa",
        headers: { "x-internal-key": INTERNAL_KEY },
        payload: { mfaToken, code },
      });
      assert.equal(done.statusCode, 200, done.body);
      const body = done.json() as any;
      assert.equal(body.user.role, "PLATFORM_ADMIN");
      assert.ok(typeof body.accessToken === "string" && body.accessToken.length > 0);
      assert.equal(await countSessions(db, platform.user.id), 1, "one session minted");
    } finally {
      await cleanup(db, [platform.user.id, parent.user.id], [platform.tenant.id, parent.tenant.id]);
      await teardown(app, db);
    }
  },
);

// ── Platform WebAuthn ceremony (red-team round 4, gap B) ────────────────────
//
// A minimal SOFTWARE AUTHENTICATOR: P-256 keypair, COSE-encoded public key
// stored as the credential, and a signed assertion over
// authenticatorData || SHA-256(clientDataJSON) — enough for
// @simplewebauthn/server's verifyAuthenticationResponse to accept the
// ceremony cryptographically, so the test proves the WHOLE platform rail,
// not just the gates.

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

test(
  "platform WebAuthn doors: internal-key-gated, platform-only, and the full passkey ceremony completes",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const platform = await seedTotpUser(db, "PLATFORM_ADMIN");
    const parent = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    const authenticator = makeSoftwareAuthenticator();
    const { webauthnCredentials } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    await db.insert(webauthnCredentials).values({
      userId: platform.user.id,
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
          payload: { email: platform.user.email, password: PASSWORD },
        });
        const { mfaToken } = login.json() as any;

        // No key / wrong key → 401 before anything else, on BOTH doors.
        const noKey = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          payload: { mfaToken },
        });
        assert.equal(noKey.statusCode, 401, noKey.body);
        const wrongKey = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": "not-the-shared-secret" },
          payload: { mfaToken },
        });
        assert.equal(wrongKey.statusCode, 401, wrongKey.body);
        const noKeyVerify = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          payload: { challengeToken: "anything", response: { id: "AAAA" } },
        });
        assert.equal(noKeyVerify.statusCode, 401, noKeyVerify.body);
        const wrongKeyVerify = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": "not-the-shared-secret" },
          payload: { challengeToken: "anything", response: { id: "AAAA" } },
        });
        assert.equal(wrongKeyVerify.statusCode, 401, wrongKeyVerify.body);

        // A CUSTOMER challenge never opens a ceremony on the platform door.
        const parentLogin = await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: { email: parent.user.email, password: PASSWORD },
        });
        const crossPlane = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken: (parentLogin.json() as any).mfaToken },
        });
        assert.equal(crossPlane.statusCode, 403, crossPlane.body);
        assert.equal((crossPlane.json() as any).error, "wrong_surface");

        // A customer-stamped ceremony token never completes on the platform
        // verify door either.
        const { signWebauthnChallenge } = await import("../src/services/mfa-webauthn.js");
        const customerCeremony = await signWebauthnChallenge({
          userId: parent.user.id,
          challenge: "dGVzdC1jaGFsbGVuZ2U",
          purpose: "login",
          authSurface: "customer-public",
        });
        const crossVerify = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: customerCeremony, response: { id: "AAAA" } },
        });
        assert.equal(crossVerify.statusCode, 403, crossVerify.body);
        assert.equal((crossVerify.json() as any).error, "wrong_surface");

        // The real ceremony: options → sign the challenge → verify → the
        // SAME platform success contract as admin/verify-mfa.
        const options = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/options",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { mfaToken },
        });
        assert.equal(options.statusCode, 200, options.body);
        const optBody = options.json() as any;
        assert.ok(optBody.options?.challenge, "assertion options carry a challenge");
        const { verifyJWT } = await import("@aivo/security");
        assert.equal(
          ((await verifyJWT(optBody.challengeToken, { tokenUse: "exchange" })) as any).authSurface,
          "platform",
          "the ceremony token carries the platform surface across the hop",
        );

        const assertion = authenticator.signAssertion(optBody.options.challenge, 7);
        const done = await app.inject({
          method: "POST",
          url: "/api/auth/admin/mfa/webauthn/login/verify",
          headers: { "x-internal-key": INTERNAL_KEY },
          payload: { challengeToken: optBody.challengeToken, response: assertion },
        });
        assert.equal(done.statusCode, 200, done.body);
        const body = done.json() as any;
        assert.equal(body.user.role, "PLATFORM_ADMIN");
        assert.ok(typeof body.accessToken === "string" && body.accessToken.length > 0);
        assert.equal(await countSessions(db, platform.user.id), 1, "one session minted");

        // Counter advanced — the ceremony really went through the credential.
        const [cred] = await db
          .select()
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.credentialId, authenticator.credentialId))
          .limit(1);
        assert.equal(Number(cred.counter), 7);
      });
    } finally {
      await db
        .delete(webauthnCredentials)
        .where(eq(webauthnCredentials.credentialId, authenticator.credentialId));
      await cleanup(db, [platform.user.id, parent.user.id], [platform.tenant.id, parent.tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "customer challenges still complete on the public door (both customer surfaces)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const parent = await seedTotpUser(db, "PARENT", "B2C_FAMILY");
    const district = await seedTotpUser(db, "DISTRICT_ADMIN");
    try {
      const parentLogin = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: parent.user.email, password: PASSWORD },
      });
      assert.equal(parentLogin.statusCode, 200, parentLogin.body);
      const parentDone = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: {
          mfaToken: (parentLogin.json() as any).mfaToken,
          code: await totpCode(parent.base32Secret),
        },
      });
      assert.equal(parentDone.statusCode, 200, parentDone.body);
      assert.equal((parentDone.json() as any).user.role, "PARENT");

      const districtLogin = await app.inject({
        method: "POST",
        url: "/api/auth/district-login",
        payload: { email: district.user.email, password: PASSWORD },
      });
      assert.equal(districtLogin.statusCode, 200, districtLogin.body);
      const districtChallenge = (districtLogin.json() as any).mfaToken;
      const { verifyJWT } = await import("@aivo/security");
      assert.equal(
        ((await verifyJWT(districtChallenge, { tokenUse: "exchange" })) as any).authSurface,
        "customer-enterprise",
        "district-login stamps its surface",
      );
      const districtDone = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken: districtChallenge, code: await totpCode(district.base32Secret) },
      });
      assert.equal(districtDone.statusCode, 200, districtDone.body);
      assert.equal((districtDone.json() as any).user.role, "DISTRICT_ADMIN");
    } finally {
      await cleanup(db, [parent.user.id, district.user.id], [parent.tenant.id, district.tenant.id]);
      await teardown(app, db);
    }
  },
);
