/**
 * PLATFORM_STAFF_SSO_REQUIRED decouples "staff must use workforce SSO" from
 * AIVO_AUTH_ENTRY_V2 (customer account entry, which stays on in production).
 *
 *  - AIVO_AUTH_ENTRY_V2="true" with PLATFORM_STAFF_SSO_REQUIRED unset: the
 *    platform password door (admin-login) and its internal-key-gated MFA
 *    completion doors are open. Platform roles are still MFA-forced there.
 *  - PLATFORM_STAFF_SSO_REQUIRED="true": every one of those doors refuses with
 *    403 workforce_sso_required before the handler runs.
 *  - Only the exact value "true" closes them.
 *  - Whatever the flag, admin-login itself requires the shared internal key,
 *    so a public POST (for example through the customer host's /api/auth/*
 *    ingress route) gets 401 and never reaches the password check.
 *
 * The gate tests use a stub database and need no Postgres: the onRequest hook
 * runs before any handler, and an open door is proven by the request reaching
 * the handler (a DB-touching 503 for admin-login called with the internal key,
 * the internal-key 401 for the completion doors). The MFA-forcing tests are DB-backed and skip when
 * DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP_DB = !process.env.DATABASE_URL;
const PASSWORD = "Str0ng-Passw0rd!42staffsso";
// Dev fallback accepted by @aivo/security outside production.
const INTERNAL_KEY = "aivo-internal-dev-key";

const DOORS = [
  "/api/auth/admin-login",
  "/api/auth/admin/verify-mfa",
  "/api/auth/admin/mfa/resend",
  "/api/auth/admin/mfa/webauthn/login/options",
  "/api/auth/admin/mfa/webauthn/login/verify",
] as const;

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

async function withEnv(flags: Record<string, string | undefined>, fn: () => Promise<void>): Promise<void> {
  const saved = new Map<string, string | undefined>();
  for (const key of Object.keys(flags)) saved.set(key, process.env[key]);
  try {
    for (const [key, value] of Object.entries(flags)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await fn();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

/** A database that records whether anything reached it, then fails. */
function stubDb() {
  const state = { touched: 0 };
  const db = {
    select() {
      state.touched += 1;
      throw Object.assign(new Error("stub database"), { code: "08006" });
    },
  };
  return { db, state };
}

async function bootstrap(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  return app;
}

function payloadFor(door: string) {
  if (door === "/api/auth/admin-login") return { email: "staff@example.test", password: PASSWORD };
  return { mfaToken: "not-a-real-challenge", code: "000000", response: {} };
}

async function hit(app: any, door: string) {
  // admin-login is called as the platform BFF calls it (with the internal
  // key); the completion doors are hit without it.
  const headers = door === "/api/auth/admin-login" ? { "x-internal-key": INTERNAL_KEY } : {};
  return app.inject({ method: "POST", url: door, headers, payload: payloadFor(door) });
}

test("flag unset: a public admin-login POST without the internal key gets 401 before any password check", async () => {
  await withEnv({ AIVO_AUTH_ENTRY_V2: "true", PLATFORM_STAFF_SSO_REQUIRED: undefined }, async () => {
    const { db, state } = stubDb();
    const app = await bootstrap(db);
    try {
      for (const headers of [{}, { "x-internal-key": "not-the-shared-secret" }]) {
        const res = await app.inject({
          method: "POST",
          url: "/api/auth/admin-login",
          headers,
          payload: payloadFor("/api/auth/admin-login"),
        });
        assert.equal(res.statusCode, 401, res.body);
        assert.equal(res.json().error, "unauthorized");
        assert.equal(res.headers["cache-control"], "no-store");
      }
      assert.equal(state.touched, 0, "refused before the handler touched the database");
    } finally {
      await app.close();
    }
  });
});

test("auth entry v2 on, PLATFORM_STAFF_SSO_REQUIRED unset: platform password doors stay open", async () => {
  await withEnv({ AIVO_AUTH_ENTRY_V2: "true", PLATFORM_STAFF_SSO_REQUIRED: undefined }, async () => {
    const { db, state } = stubDb();
    const app = await bootstrap(db);
    try {
      for (const door of DOORS) {
        const res = await hit(app, door);
        assert.notEqual(res.statusCode, 403, `${door}: ${res.body}`);
        assert.ok(!res.body.includes("workforce_sso_required"), `${door}: not refused for SSO`);
      }
      // admin-login reached its handler (the stub DB was queried, generic 503).
      const login = await hit(app, "/api/auth/admin-login");
      assert.equal(login.statusCode, 503, login.body);
      assert.equal(login.json().code, "ADMIN_LOGIN_UNAVAILABLE");
      assert.ok(state.touched > 0, "admin-login handler ran");
    } finally {
      await app.close();
    }
  });
});

test("PLATFORM_STAFF_SSO_REQUIRED=true: every platform password door refuses with workforce_sso_required", async () => {
  await withEnv({ AIVO_AUTH_ENTRY_V2: "true", PLATFORM_STAFF_SSO_REQUIRED: "true" }, async () => {
    const { db, state } = stubDb();
    const app = await bootstrap(db);
    try {
      for (const door of DOORS) {
        const res = await hit(app, door);
        assert.equal(res.statusCode, 403, `${door}: ${res.body}`);
        assert.equal(res.json().error, "workforce_sso_required");
        assert.equal(res.headers["cache-control"], "no-store");
      }
      assert.equal(state.touched, 0, "refused before any handler touched the database");
    } finally {
      await app.close();
    }
  });
});

test("PLATFORM_STAFF_SSO_REQUIRED closes the doors regardless of AIVO_AUTH_ENTRY_V2, and only for the exact value \"true\"", async () => {
  await withEnv({ AIVO_AUTH_ENTRY_V2: "false", PLATFORM_STAFF_SSO_REQUIRED: "true" }, async () => {
    const app = await bootstrap(stubDb().db);
    try {
      const res = await hit(app, "/api/auth/admin-login");
      assert.equal(res.statusCode, 403);
      assert.equal(res.json().error, "workforce_sso_required");
    } finally {
      await app.close();
    }
  });
  for (const value of ["TRUE", "1", "yes", "false", ""]) {
    await withEnv({ AIVO_AUTH_ENTRY_V2: "true", PLATFORM_STAFF_SSO_REQUIRED: value }, async () => {
      const app = await bootstrap(stubDb().db);
      try {
        const res = await hit(app, "/api/auth/admin-login");
        assert.notEqual(res.statusCode, 403, `value ${JSON.stringify(value)}: ${res.body}`);
      } finally {
        await app.close();
      }
    });
  }
});

// ── DB-backed: platform roles are MFA-forced on admin-login under auth entry v2 ──

async function seedPlatformUser(db: any, opts: { mfaEnabled: boolean; mfaMethod: "totp" | "email" }) {
  const { tenants, users } = await import("@aivo/db");
  const { encryptSecret } = await import("@aivo/security");
  const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
  const { base32Secret } = generateTotpSecret("platform-staff-sso-flag");
  const [tenant] = await db.insert(tenants).values({ name: `Staff SSO ${stamp()}`, type: "B2B_DISTRICT" } as any).returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `staff-sso-${stamp()}@example.test`,
      name: "Staff SSO Flag",
      role: "PLATFORM_ADMIN",
      emailVerified: true,
      passwordHash: await argon2.hash(PASSWORD),
      passwordChangedAt: new Date(),
      mfaEnabled: opts.mfaEnabled,
      mfaMethod: opts.mfaMethod,
      ...(opts.mfaMethod === "totp" ? { totpSecretEncrypted: encryptSecret(base32Secret) } : {}),
    } as any)
    .returning();
  return { tenant, user };
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, sessions, mfaCodes, adminSessions } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
  await db.delete(adminSessions).where(inArray(adminSessions.userId, userIds));
  await db.delete(sessions).where(inArray(sessions.userId, userIds));
  await db.delete(users).where(inArray(users.id, userIds));
  await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

test("auth entry v2 on, flag unset: a PLATFORM_ADMIN password login gets an MFA challenge, never a session", { skip: SKIP_DB }, async () => {
  await withEnv({ AIVO_AUTH_ENTRY_V2: "true", PLATFORM_STAFF_SSO_REQUIRED: undefined }, async () => {
    const { createDb, closeDb, users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const db = createDb(process.env.DATABASE_URL!);
    const app = await bootstrap(db);
    const totp = await seedPlatformUser(db, { mfaEnabled: true, mfaMethod: "totp" });
    // No factor enrolled: admin-login force-enables MFA and falls back to an
    // emailed code. COMMS_SVC_URL is unset in tests, so delivery fails with a
    // 503, which still proves no session is issued without a second factor.
    const none = await seedPlatformUser(db, { mfaEnabled: false, mfaMethod: "email" });
    try {
      const a = await app.inject({ method: "POST", url: "/api/auth/admin-login", headers: { "x-internal-key": INTERNAL_KEY }, payload: { email: totp.user.email, password: PASSWORD } });
      assert.equal(a.statusCode, 200, a.body);
      assert.equal(a.json().mfaPending, true);
      assert.equal(a.json().mfaMethod, "totp");
      assert.ok(!("accessToken" in a.json()));

      const b = await app.inject({ method: "POST", url: "/api/auth/admin-login", headers: { "x-internal-key": INTERNAL_KEY }, payload: { email: none.user.email, password: PASSWORD } });
      assert.ok(!("accessToken" in b.json()), b.body);
      assert.ok(b.json().mfaPending === true || b.json().code === "MFA_DELIVERY_FAILED", b.body);
      const [row] = await db.select({ mfaEnabled: users.mfaEnabled }).from(users).where(eq(users.id, none.user.id));
      assert.equal(row?.mfaEnabled, true, "platform role MFA is force-enabled at login");
    } finally {
      await cleanup(db, [totp.user.id, none.user.id], [totp.tenant.id, none.tenant.id]);
      await app.close();
      await closeDb(db);
    }
  });
});
