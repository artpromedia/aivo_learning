/**
 * POST /api/__test__/fixture-register (test-helpers.ts, Gate B line B6.5):
 * a create-only PARENT/TEACHER account the fixture controller uses where the
 * public register route answers 410 use_family_signup.
 *
 * Same stricter guard as mint-invite/seed-account (fixture-control-routes
 * .test.ts): registered only with IDENTITY_TEST_MODE=1, outside production,
 * with FIXTURE_AUTH_TOKEN set; every request must carry the exact
 * x-fixture-auth header, else 404 {error:"Not found"}.
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other
 * identity-svc tests).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

const FIXTURE_TOKEN = "fixture-secret-for-tests";
const HEADER = "x-fixture-auth";
const ROUTE = "/api/__test__/fixture-register";
const PASSWORD = "Str0ng-Passw0rd!42xz";

function randomEmail(prefix: string): string {
  return `${prefix}+${crypto.randomBytes(5).toString("hex")}@example.com`;
}

function randomName(prefix: string): string {
  return `${prefix} ${crypto.randomBytes(4).toString("hex")}`;
}

type BootOpts = {
  fixtureToken?: string;
  testMode?: string;
  nodeEnv?: string;
  authRoutes?: boolean;
};

/**
 * Boot an app with the auth routes (login) and the __test__ helper routes
 * under controlled env; restoreEnv puts every touched variable back.
 */
async function bootstrap(opts: BootOpts = {}) {
  const o = { fixtureToken: FIXTURE_TOKEN, testMode: "1", authRoutes: true, ...opts };
  const saved: Record<string, string | undefined> = {
    IDENTITY_TEST_MODE: process.env.IDENTITY_TEST_MODE,
    FIXTURE_AUTH_TOKEN: process.env.FIXTURE_AUTH_TOKEN,
    NODE_ENV: process.env.NODE_ENV,
  };
  const set = (k: string, v: string | undefined) => {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  };
  set("IDENTITY_TEST_MODE", o.testMode);
  set("FIXTURE_AUTH_TOKEN", o.fixtureToken);
  if ("nodeEnv" in opts) set("NODE_ENV", opts.nodeEnv);

  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  if (o.authRoutes) await registerAuthRoutes(app);
  registerTestHelperRoutes(app);
  await app.ready();

  const restoreEnv = () => {
    for (const [k, v] of Object.entries(saved)) set(k, v);
  };
  return { app, db, restoreEnv };
}

async function teardown(app: any, db: any, restoreEnv: () => void) {
  const { closeDb } = await import("@aivo/db");
  restoreEnv();
  await app.close();
  await closeDb(db);
}

/**
 * Remove the mutable rows a test created. Users and tenants are retained
 * (append-only audit rows reference them — the convention
 * fixture-control-routes.test.ts follows); every test uses a unique email.
 */
async function cleanup(db: any, emails: string[]) {
  const { sessions, passwordHistory } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  for (const email of emails) {
    for (const u of await usersByEmail(db, email)) {
      await db.delete(passwordHistory).where(eq(passwordHistory.userId, u.id));
      await db.delete(sessions).where(eq(sessions.userId, u.id));
    }
  }
}

function register(app: any, payload: any, headers: Record<string, string> = { [HEADER]: FIXTURE_TOKEN }) {
  return app.inject({ method: "POST", url: ROUTE, payload, headers });
}

function login(app: any, email: string, password: string) {
  return app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password } });
}

function rowsOf(result: any): any[] {
  return Array.isArray(result) ? result : (result?.rows ?? []);
}

/** Every column, as Postgres holds it (text-cast so timestamps compare exactly). */
async function rawRow(db: any, table: "users" | "tenants", id: string) {
  const { sql } = await import("drizzle-orm");
  const rows = rowsOf(
    await db.execute(
      sql`SELECT to_jsonb(t)::text AS row FROM ${sql.identifier(table)} t WHERE t.id = ${id}::uuid`,
    ),
  );
  assert.equal(rows.length, 1, `${table} ${id} exists`);
  return rows[0].row as string;
}

async function usersByEmail(db: any, email: string) {
  const { users } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  return db.select().from(users).where(sql`lower(${users.email}) = ${email.toLowerCase()}`);
}

async function tenantsNamed(db: any, name: string) {
  const { tenants } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(tenants).where(eq(tenants.name, name));
}

async function sideRowCounts(db: any, userId: string, tenantId: string, email: string) {
  const { sql } = await import("drizzle-orm");
  const count = async (q: any) => Number(rowsOf(await db.execute(q))[0].n);
  return {
    passwordHistory: await count(sql`SELECT count(*)::int AS n FROM password_history WHERE user_id = ${userId}::uuid`),
    audit: await count(
      sql`SELECT count(*)::int AS n FROM audit_events WHERE resource_id = ${userId} AND event_type = 'E2E_FIXTURE_REGISTER'`,
    ),
    learners: await count(
      sql`SELECT count(*)::int AS n FROM learners WHERE parent_id = ${userId}::uuid OR tenant_id = ${tenantId}::uuid`,
    ),
    tenantUsers: await count(sql`SELECT count(*)::int AS n FROM users WHERE tenant_id = ${tenantId}::uuid`),
    verificationTokens: await count(
      sql`SELECT count(*)::int AS n FROM email_verification_tokens WHERE user_id = ${userId}::uuid`,
    ),
    outbox: await count(sql`SELECT count(*)::int AS n FROM email_outbox WHERE lower(to_email) = ${email.toLowerCase()}`),
    contactMethods: await count(
      sql`SELECT count(*)::int AS n FROM user_contact_methods WHERE user_id = ${userId}::uuid`,
    ),
    sessions: await count(sql`SELECT count(*)::int AS n FROM sessions WHERE user_id = ${userId}::uuid`),
  };
}

// ---------------------------------------------------------------------------
// Guard
// ---------------------------------------------------------------------------

test(
  "fixture-register: missing, wrong or empty x-fixture-auth → 404 {error:'Not found'}, nothing written",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("fr-guard");
    try {
      for (const headers of [{}, { [HEADER]: "wrong-value" }, { [HEADER]: "" }, { [HEADER]: `${FIXTURE_TOKEN}x` }]) {
        const res = await register(app, { email, password: PASSWORD, name: "Guarded", role: "PARENT" }, headers as any);
        assert.equal(res.statusCode, 404, res.body);
        assert.deepEqual(res.json(), { error: "Not found" });
      }
      assert.equal((await usersByEmail(db, email)).length, 0);
    } finally {
      await teardown(app, db, restoreEnv);
    }
  },
);

test("fixture-register: not registered when test mode is off", { skip: SKIP }, async () => {
  for (const testMode of [undefined, "0", "true"]) {
    const { app, db, restoreEnv } = await bootstrap({ testMode });
    const email = randomEmail("fr-off");
    try {
      assert.equal(app.hasRoute({ method: "POST", url: ROUTE }), false, `IDENTITY_TEST_MODE=${testMode}`);
      const res = await register(app, { email, password: PASSWORD, name: "Off", role: "PARENT" });
      assert.equal(res.statusCode, 404, res.body);
      assert.equal((await usersByEmail(db, email)).length, 0);
    } finally {
      await teardown(app, db, restoreEnv);
    }
  }
});

test(
  "fixture-register: test mode switched off at runtime → the same 404 as the guard",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("fr-flip");
    try {
      assert.equal(app.hasRoute({ method: "POST", url: ROUTE }), true);
      process.env.IDENTITY_TEST_MODE = "0";
      const res = await register(app, { email, password: PASSWORD, name: "Flip", role: "PARENT" });
      assert.equal(res.statusCode, 404, res.body);
      assert.deepEqual(res.json(), { error: "Not found" });
      assert.equal((await usersByEmail(db, email)).length, 0);
    } finally {
      await teardown(app, db, restoreEnv);
    }
  },
);

test("fixture-register: not registered when NODE_ENV=production", { skip: SKIP }, async () => {
  // Only the test-helper module decides registration; the auth routes are left
  // out so production-only startup requirements do not enter this test.
  const { app, db, restoreEnv } = await bootstrap({ nodeEnv: "production", authRoutes: false });
  const email = randomEmail("fr-prod");
  try {
    assert.equal(app.hasRoute({ method: "POST", url: ROUTE }), false);
    const res = await register(app, { email, password: PASSWORD, name: "Prod", role: "PARENT" });
    assert.equal(res.statusCode, 404, res.body);
    assert.equal((await usersByEmail(db, email)).length, 0);
  } finally {
    await teardown(app, db, restoreEnv);
  }
});

test("fixture-register: not registered when FIXTURE_AUTH_TOKEN is unset or empty", { skip: SKIP }, async () => {
  for (const fixtureToken of [undefined, ""]) {
    const { app, db, restoreEnv } = await bootstrap({ fixtureToken });
    try {
      assert.equal(app.hasRoute({ method: "POST", url: ROUTE }), false);
      const res = await register(
        app,
        { email: randomEmail("fr-dark"), password: PASSWORD, name: "Dark", role: "PARENT" },
        { [HEADER]: "anything" },
      );
      assert.equal(res.statusCode, 404, res.body);
    } finally {
      await teardown(app, db, restoreEnv);
    }
  }
});

// ---------------------------------------------------------------------------
// Creation
// ---------------------------------------------------------------------------

test(
  "fixture-register: a new PARENT gets a B2C_FAMILY tenant of its own, no learner, and signs in by password",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("fr-parent");
    const name = randomName("Parent");
    try {
      const res = await register(app, { email, password: PASSWORD, name, role: "PARENT" });
      assert.equal(res.statusCode, 201, res.body);
      const body = res.json() as any;
      assert.deepEqual(Object.keys(body).sort(), ["created", "userId"]);
      assert.equal(body.created, true);

      const [user, ...more] = await usersByEmail(db, email);
      assert.equal(more.length, 0);
      assert.equal(user.id, body.userId);
      assert.equal(user.email, email.toLowerCase());
      assert.equal(user.name, name);
      assert.equal(user.role, "PARENT");
      assert.equal(user.emailVerified, true);
      assert.equal(user.mfaEnabled, false);
      assert.equal(user.provisionedBy, "self_registration");
      assert.equal(user.deactivatedAt, null);
      assert.ok(user.passwordChangedAt);
      const argon2 = (await import("argon2")).default;
      assert.ok(user.passwordHash.startsWith("$argon2"), "argon2 hash, as register writes");
      assert.equal(await argon2.verify(user.passwordHash, PASSWORD), true);

      const tenants = await tenantsNamed(db, `${name}'s Family`);
      assert.equal(tenants.length, 1);
      assert.equal(tenants[0].id, user.tenantId);
      assert.equal(tenants[0].type, "B2C_FAMILY");

      assert.deepEqual(await sideRowCounts(db, user.id, user.tenantId, email), {
        passwordHistory: 1,
        audit: 1,
        learners: 0,
        tenantUsers: 1,
        verificationTokens: 0,
        outbox: 0,
        contactMethods: 0,
        sessions: 0,
      });

      const signIn = await login(app, email, PASSWORD);
      assert.equal(signIn.statusCode, 200, signIn.body);
      const signedIn = signIn.json() as any;
      assert.ok(typeof signedIn.accessToken === "string" && signedIn.accessToken.length > 0);
      assert.equal(signedIn.mfaPending, undefined);
      assert.equal(signedIn.user.id, user.id);
      assert.equal(signedIn.user.role, "PARENT");
      assert.equal(signedIn.user.tenantId, user.tenantId);
    } finally {
      await cleanup(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);

test(
  "fixture-register: the PARENT also signs in by password with account entry v2 on (register answers 410)",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const prev = process.env.AIVO_AUTH_ENTRY_V2;
    process.env.AIVO_AUTH_ENTRY_V2 = "true";
    const email = randomEmail("fr-v2");
    try {
      const closed = await app.inject({
        method: "POST",
        url: "/api/auth/register",
        payload: { email, password: PASSWORD, name: "V2 Parent", role: "PARENT" },
      });
      assert.equal(closed.statusCode, 410, closed.body);
      assert.deepEqual(closed.json(), { error: "use_family_signup" });

      const res = await register(app, { email, password: PASSWORD, name: randomName("V2"), role: "PARENT" });
      assert.equal(res.statusCode, 201, res.body);
      const signIn = await login(app, email, PASSWORD);
      assert.equal(signIn.statusCode, 200, signIn.body);
      assert.equal((signIn.json() as any).user.id, (res.json() as any).userId);
    } finally {
      if (prev === undefined) delete process.env.AIVO_AUTH_ENTRY_V2;
      else process.env.AIVO_AUTH_ENTRY_V2 = prev;
      await cleanup(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);

test(
  "fixture-register: a new TEACHER gets a B2B_SCHOOL tenant of its own and signs in by password",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("fr-teacher");
    const name = randomName("Teacher");
    try {
      const res = await register(app, { email, password: PASSWORD, name, role: "TEACHER" });
      assert.equal(res.statusCode, 201, res.body);
      const body = res.json() as any;
      assert.equal(body.created, true);

      const [user] = await usersByEmail(db, email);
      assert.equal(user.id, body.userId);
      assert.equal(user.role, "TEACHER");
      assert.equal(user.emailVerified, true);
      assert.equal(user.mfaEnabled, false);
      const tenants = await tenantsNamed(db, `${name}'s School`);
      assert.equal(tenants.length, 1);
      assert.equal(tenants[0].id, user.tenantId);
      assert.equal(tenants[0].type, "B2B_SCHOOL");
      assert.notEqual(tenants[0].name, "E2E Fixture District");
      const counts = await sideRowCounts(db, user.id, user.tenantId, email);
      assert.equal(counts.tenantUsers, 1);
      assert.equal(counts.passwordHistory, 1);
      assert.equal(counts.audit, 1);
      assert.equal(counts.learners, 0);

      const signIn = await login(app, email, PASSWORD);
      assert.equal(signIn.statusCode, 200, signIn.body);
      assert.equal((signIn.json() as any).user.role, "TEACHER");
      assert.equal((signIn.json() as any).user.id, user.id);
    } finally {
      await cleanup(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);

// ---------------------------------------------------------------------------
// Create-only
// ---------------------------------------------------------------------------

test(
  "fixture-register: an existing account is byte-for-byte unchanged by a second call (200) and by another role (409)",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("fr-existing");
    const name = randomName("Existing");
    try {
      const first = await register(app, { email, password: PASSWORD, name, role: "PARENT" });
      assert.equal(first.statusCode, 201, first.body);
      const userId = (first.json() as any).userId;
      const [user] = await usersByEmail(db, email);

      const snapshot = async () => ({
        user: await rawRow(db, "users", userId),
        tenant: await rawRow(db, "tenants", user.tenantId),
        side: await sideRowCounts(db, userId, user.tenantId, email),
        usersWithEmail: (await usersByEmail(db, email)).length,
        tenantsNamed: (await tenantsNamed(db, `${name}'s Family`)).length + (await tenantsNamed(db, `Other's Family`)).length,
      });

      const check = async (label: string) => {
        const before = await snapshot();
        // Same role, a new password and a new name; then the address in
        // another case; then another role.
        const again = await register(app, { email, password: "An0ther-Passw0rd!42xz", name: "Other", role: "PARENT" });
        assert.equal(again.statusCode, 200, `${label}: ${again.body}`);
        assert.deepEqual(again.json(), { userId, created: false });
        const upper = await register(app, { email: email.toUpperCase(), password: "x", name: "Other", role: "PARENT" });
        assert.equal(upper.statusCode, 200, `${label}: ${upper.body}`);
        assert.deepEqual(upper.json(), { userId, created: false });
        const clash = await register(app, { email, password: "x", name: "Other", role: "TEACHER" });
        assert.equal(clash.statusCode, 409, `${label}: ${clash.body}`);
        assert.equal((clash.json() as any).created, undefined);
        assert.deepEqual(await snapshot(), before, `${label}: nothing changed`);
      };

      // A healthy account: the old password still signs in, the new one does not.
      await check("healthy");
      assert.equal((await login(app, email, PASSWORD)).statusCode, 200);
      assert.equal((await login(app, email, "An0ther-Passw0rd!42xz")).statusCode, 401);

      // A deactivated, MFA-on, renamed account: no reactivation, no MFA
      // change, no rename, no tenant move.
      const { users } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      await db
        .update(users)
        .set({ deactivatedAt: new Date(), mfaEnabled: true, name: "Renamed By Hand", emailVerified: false } as any)
        .where(eq(users.id, userId));
      await check("deactivated");
    } finally {
      await cleanup(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);

test("fixture-register: an existing TEACHER answers 409 to PARENT", { skip: SKIP }, async () => {
  const { app, db, restoreEnv } = await bootstrap();
  const email = randomEmail("fr-teacher-clash");
  try {
    const first = await register(app, { email, password: PASSWORD, name: randomName("T"), role: "TEACHER" });
    assert.equal(first.statusCode, 201, first.body);
    const before = await rawRow(db, "users", (first.json() as any).userId);
    const clash = await register(app, { email, password: PASSWORD, name: "P", role: "PARENT" });
    assert.equal(clash.statusCode, 409, clash.body);
    assert.deepEqual(clash.json(), { error: "email already exists with role TEACHER" });
    assert.equal(await rawRow(db, "users", (first.json() as any).userId), before);
    assert.equal((await usersByEmail(db, email)).length, 1);
  } finally {
    await cleanup(db, [email]);
    await teardown(app, db, restoreEnv);
  }
});

test("fixture-register: an address held by a CAREGIVER (seed-account) answers 409", { skip: SKIP }, async () => {
  const { app, db, restoreEnv } = await bootstrap();
  const email = randomEmail("fr-caregiver-held");
  try {
    const seeded = await app.inject({
      method: "POST",
      url: "/api/__test__/seed-account",
      payload: { email, password: PASSWORD, role: "CAREGIVER" },
      headers: { [HEADER]: FIXTURE_TOKEN },
    });
    assert.equal(seeded.statusCode, 201, seeded.body);
    for (const role of ["PARENT", "TEACHER"]) {
      const res = await register(app, { email, password: PASSWORD, name: "X", role });
      assert.equal(res.statusCode, 409, res.body);
    }
  } finally {
    await cleanup(db, [email]);
    await teardown(app, db, restoreEnv);
  }
});

test("fixture-register: invalid body (CAREGIVER and other roles, email, password, name) → 400, nothing written", { skip: SKIP }, async () => {
  const { app, db, restoreEnv } = await bootstrap();
  const email = randomEmail("fr-bad");
  try {
    for (const payload of [
      {},
      { email, password: PASSWORD, name: "N", role: "CAREGIVER" },
      { email, password: PASSWORD, name: "N", role: "THERAPIST" },
      { email, password: PASSWORD, name: "N", role: "SCHOOL_ADMIN" },
      { email, password: PASSWORD, name: "N", role: "DISTRICT_ADMIN" },
      { email, password: PASSWORD, name: "N", role: "PLATFORM_ADMIN" },
      { email, password: PASSWORD, name: "N", role: "LEARNER" },
      { email, password: PASSWORD, name: "N", role: "parent" },
      { email, password: PASSWORD, name: "N" },
      { email: "not-an-email", password: PASSWORD, name: "N", role: "PARENT" },
      { email: "still@nodot", password: PASSWORD, name: "N", role: "PARENT" },
      { password: PASSWORD, name: "N", role: "PARENT" },
      { email, name: "N", role: "PARENT" },
      { email, password: "", name: "N", role: "PARENT" },
      { email, password: 12345678, name: "N", role: "PARENT" },
      { email, password: PASSWORD, role: "PARENT" },
      { email, password: PASSWORD, name: "   ", role: "PARENT" },
      { email, password: PASSWORD, name: "x".repeat(241), role: "PARENT" },
    ]) {
      const res = await register(app, payload);
      assert.equal(res.statusCode, 400, `payload ${JSON.stringify(payload)} → ${res.body}`);
    }
    assert.equal((await usersByEmail(db, email)).length, 0);
  } finally {
    await teardown(app, db, restoreEnv);
  }
});

// ---------------------------------------------------------------------------
// Concurrency
// ---------------------------------------------------------------------------

test(
  "fixture-register: concurrent first calls leave exactly one user, one tenant and one audit event",
  { skip: SKIP },
  async () => {
    const { app, db, restoreEnv } = await bootstrap();
    const email = randomEmail("fr-race");
    const name = randomName("Race");
    try {
      const results = await Promise.all(
        Array.from({ length: 6 }, () => register(app, { email, password: PASSWORD, name, role: "PARENT" })),
      );
      const statuses = results.map((r: any) => r.statusCode).sort();
      assert.deepEqual(statuses, [200, 200, 200, 200, 200, 201], results.map((r: any) => r.body).join(" | "));
      const ids = new Set(results.map((r: any) => (r.json() as any).userId));
      assert.equal(ids.size, 1);
      assert.equal(results.filter((r: any) => (r.json() as any).created === true).length, 1);

      const holders = await usersByEmail(db, email);
      assert.equal(holders.length, 1);
      const tenants = await tenantsNamed(db, `${name}'s Family`);
      assert.equal(tenants.length, 1);
      assert.equal(tenants[0].id, holders[0].tenantId);
      const counts = await sideRowCounts(db, holders[0].id, holders[0].tenantId, email);
      assert.equal(counts.audit, 1);
      assert.equal(counts.passwordHistory, 1);
      assert.equal(counts.tenantUsers, 1);

      // A mixed-role race: one PARENT creates, the TEACHER calls get 409.
      const email2 = randomEmail("fr-race-mixed");
      const name2 = randomName("Mixed");
      try {
        const mixed = await Promise.all(
          ["PARENT", "TEACHER", "PARENT", "TEACHER"].map((role) =>
            register(app, { email: email2, password: PASSWORD, name: name2, role }),
          ),
        );
        const holders2 = await usersByEmail(db, email2);
        assert.equal(holders2.length, 1);
        const winnerRole = holders2[0].role;
        for (const [i, r] of mixed.entries()) {
          const role = ["PARENT", "TEACHER", "PARENT", "TEACHER"][i];
          assert.ok(
            role === winnerRole ? [200, 201].includes(r.statusCode) : r.statusCode === 409,
            `${role} vs ${winnerRole}: ${r.statusCode} ${r.body}`,
          );
        }
        assert.equal(mixed.filter((r: any) => r.statusCode === 201).length, 1);
        const allTenants =
          (await tenantsNamed(db, `${name2}'s Family`)).length + (await tenantsNamed(db, `${name2}'s School`)).length;
        assert.equal(allTenants, 1);
      } finally {
        await cleanup(db, [email2]);
      }
    } finally {
      await cleanup(db, [email]);
      await teardown(app, db, restoreEnv);
    }
  },
);
