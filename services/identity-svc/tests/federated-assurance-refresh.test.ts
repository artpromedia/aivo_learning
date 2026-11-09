/**
 * Federated assurance context preserved across refresh (red-team round 9).
 *
 * The SAML ACS and OIDC RP callbacks record HOW the session authenticated
 * on the sessions row (provider / amr / acr / authenticated_at), and
 * /api/auth/refresh threads that context — plus the stable `sid` (the
 * sessions row id) — into every re-minted access token. Before this round
 * the first refresh silently DOWNGRADED a federated session to a
 * context-free token (no amr/acr), so nothing downstream could tell a
 * SAML session from a password one.
 *
 * Also pins: password logins record ["pwd"], the refreshed token keeps the
 * SAME sid across consecutive refreshes, and a pre-rollout sessions row
 * (no stored context) still refreshes fine — sid present, no invented amr.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

const PASSWORD = "Str0ng-Passw0rd!42fed";

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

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

async function seedUser(db: any, role = "DISTRICT_ADMIN") {
  const { tenants, users } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Fed Assurance ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `fed-assurance-${stamp()}@example.test`,
      name: "Fed Assurance Tester",
      role,
      emailVerified: true,
      passwordHash: await argon2.hash(PASSWORD),
      passwordChangedAt: new Date(),
    } as any)
    .returning();
  return { tenant, user };
}

async function seedSession(
  db: any,
  userId: string,
  ctx: { provider?: string; amr?: string[]; acr?: string; authenticatedAt?: Date } | null,
) {
  const { sessions } = await import("@aivo/db");
  const raw = crypto.randomUUID();
  const [row] = await db
    .insert(sessions)
    .values({
      userId,
      refreshToken: sha256(raw),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      ...(ctx
        ? {
            provider: ctx.provider,
            amr: ctx.amr ? JSON.stringify(ctx.amr) : null,
            acr: ctx.acr ?? null,
            authenticatedAt: ctx.authenticatedAt ?? new Date(),
          }
        : {}),
    } as any)
    .returning();
  return { raw, row };
}

async function refresh(app: any, rawRefreshToken: string) {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/refresh",
    cookies: { refreshToken: rawRefreshToken },
  });
  assert.equal(res.statusCode, 200, res.body);
  return (res.json() as any).accessToken as string;
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, sessions, adminSessions } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  // Internal-role refreshes backfill admin_sessions (Sprint 5 gate) — that
  // FK must go before the users rows.
  await db.delete(adminSessions).where(inArray(adminSessions.userId, userIds));
  await db.delete(sessions).where(inArray(sessions.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

test(
  "a SAML session refreshes to a token that still says saml — sid stable across consecutive refreshes",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedUser(db);
    try {
      const authTime = new Date(Date.now() - 60_000);
      const { raw, row } = await seedSession(db, user.id, {
        provider: "saml",
        amr: ["saml"],
        acr: "aal1",
        authenticatedAt: authTime,
      });
      const { verifyJWT } = await import("@aivo/security");

      const token1 = await refresh(app, raw);
      const claims1 = (await verifyJWT(token1)) as any;
      assert.equal(claims1.token_use, "access");
      assert.equal(claims1.sid, row.id, "sid IS the sessions row id");
      assert.deepEqual(claims1.amr, ["saml"], "federated amr survives refresh");
      assert.equal(claims1.acr, "aal1");
      assert.equal(
        claims1.auth_time,
        Math.floor(authTime.getTime() / 1000),
        "auth_time is the ORIGINAL authentication, not the refresh",
      );

      // A second refresh (this handler does not rotate) keeps the SAME sid
      // and the same context — the stable identity step-up binds to.
      const token2 = await refresh(app, raw);
      const claims2 = (await verifyJWT(token2)) as any;
      assert.equal(claims2.sid, claims1.sid);
      assert.deepEqual(claims2.amr, ["saml"]);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "an OIDC session refreshes to a token that still says oidc",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedUser(db);
    try {
      const { raw, row } = await seedSession(db, user.id, {
        provider: "oidc",
        amr: ["oidc"],
        acr: "aal1",
      });
      const { verifyJWT } = await import("@aivo/security");
      const claims = (await verifyJWT(await refresh(app, raw))) as any;
      assert.equal(claims.sid, row.id);
      assert.deepEqual(claims.amr, ["oidc"]);
      assert.equal(claims.acr, "aal1");
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "a password login records pwd context and the login door's token carries the same sid the refresh keeps",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedUser(db, "TEACHER");
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: user.email, password: PASSWORD },
      });
      assert.equal(login.statusCode, 200, login.body);
      const { verifyJWT } = await import("@aivo/security");
      const loginClaims = (await verifyJWT((login.json() as any).accessToken)) as any;
      assert.equal(loginClaims.token_use, "access");
      assert.ok(loginClaims.sid, "login token carries the stable sid");
      assert.deepEqual(loginClaims.amr, ["pwd"]);
      assert.equal(loginClaims.acr, "aal1");

      // The row recorded the context; refresh via the set cookie keeps the
      // SAME sid and the same amr.
      const setCookie = login.headers["set-cookie"];
      const rawRt = String(setCookie)
        .split(";")[0]
        .replace(/^refreshToken=/, "");
      const refreshed = (await verifyJWT(await refresh(app, rawRt))) as any;
      assert.equal(refreshed.sid, loginClaims.sid, "refresh preserves the login session's sid");
      assert.deepEqual(refreshed.amr, ["pwd"]);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "a Google-then-MFA session claims oidc (never pwd): the completion door stamps the PRIMARY provider",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenants, users } = await import("@aivo/db");
    const { encryptSecret, verifyJWT } = await import("@aivo/security");
    const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
    const { base32Secret } = generateTotpSecret("google-mfa-test");
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `Google MFA ${stamp()}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const email = `google-mfa-${stamp()}@example.test`;
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email,
        name: "Google MFA Tester",
        role: "TEACHER",
        emailVerified: true,
        mfaEnabled: true,
        mfaMethod: "totp",
        totpSecretEncrypted: encryptSecret(base32Secret),
      } as any)
      .returning();

    const prevClientId = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = "google-client-test";
    const realFetch = globalThis.fetch;
    // Stub ONLY Google's tokeninfo; everything else uses the real fetch.
    globalThis.fetch = (async (input: any, init?: any) => {
      const url = typeof input === "string" ? input : input?.url ?? "";
      if (url.includes("oauth2.googleapis.com/tokeninfo")) {
        return new Response(
          JSON.stringify({
            aud: "google-client-test",
            iss: "https://accounts.google.com",
            email,
            email_verified: "true",
            name: "Google MFA Tester",
            sub: "google-sub-mfa",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return realFetch(input, init);
    }) as typeof fetch;

    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/google",
        payload: { idToken: "fake-google-id-token" },
      });
      assert.equal(login.statusCode, 200, login.body);
      const pending = login.json() as any;
      assert.equal(pending.mfaPending, true, "Google login with MFA-enabled user is challenged");

      const { Secret, TOTP } = await import("otpauth");
      const code = new TOTP({
        issuer: process.env.TOTP_ISSUER || "AIVO Learning",
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: Secret.fromBase32(base32Secret),
      }).generate();

      const verify = await app.inject({
        method: "POST",
        url: "/api/auth/verify-mfa",
        payload: { mfaToken: pending.mfaToken, code },
      });
      assert.equal(verify.statusCode, 200, verify.body);
      const claims = (await verifyJWT((verify.json() as any).accessToken)) as any;
      // Honest assurance: the PRIMARY was Google (OIDC), the second factor
      // was a TOTP code — never "pwd".
      assert.deepEqual(claims.amr, ["oidc", "otp", "mfa"], "Google+TOTP session claims oidc, not pwd");
      assert.ok(!(claims.amr as string[]).includes("pwd"), "no pwd without a verified password");
      assert.equal(claims.acr, "aal2");
    } finally {
      globalThis.fetch = realFetch;
      if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = prevClientId;
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);

test(
  "a pre-rollout sessions row (no stored context) still refreshes: sid present, no invented amr",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenant, user } = await seedUser(db);
    try {
      const { raw, row } = await seedSession(db, user.id, null);
      const { verifyJWT } = await import("@aivo/security");
      const claims = (await verifyJWT(await refresh(app, raw))) as any;
      assert.equal(claims.token_use, "access");
      assert.equal(claims.sid, row.id, "even legacy rows get the stable sid");
      assert.equal(claims.amr, undefined, "no assurance is INVENTED for legacy rows");
      assert.equal(claims.acr, undefined);
    } finally {
      await cleanup(db, [user.id], [tenant.id]);
      await teardown(app, db);
    }
  },
);
