/**
 * Create-only fixture registration route (Gate B line B6.5):
 *   POST /api/__test__/fixture-register
 *
 * Verifies every invariant from switch-on/proposal-fixture-register-route.md:
 * - 404 without x-fixture-auth, with wrong token, when FIXTURE_AUTH_TOKEN is
 *   unset, when IDENTITY_TEST_MODE is off, and never registered in production;
 * - role restricted to PARENT and TEACHER only;
 * - new PARENT gets its own B2C_FAMILY tenant ("<name>'s Family"), verified
 *   email, MFA off, zero learners, one FIXTURE_REGISTER audit event, and can
 *   sign in by password;
 * - new TEACHER gets its own B2B_SCHOOL tenant ("<name>'s School"), verified
 *   email, MFA off, zero learners, one FIXTURE_REGISTER audit event, and can
 *   sign in by password;
 * - existing account (same role) answers 200 { userId, created: false } and
 *   remains byte-for-byte unchanged (no password reset, rename, tenant move,
 *   or reactivation);
 * - existing account (different role) answers 409 and changes nothing;
 * - two concurrent first calls leave one account and one tenant (one 201
 *   created:true, one 200 created:false, same userId).
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const FIXTURE_TOKEN = "fixture-register-secret-for-tests";
const HEADER = "x-fixture-auth";

function randomEmail(prefix: string): string {
  return `${prefix}+${crypto.randomBytes(6).toString("hex")}@example.com`;
}

async function bootstrap(opts: {
  testMode?: string | undefined;
  nodeEnv?: string | undefined;
  fixtureToken?: string | undefined;
} = {}) {
  const prevMode = process.env.IDENTITY_TEST_MODE;
  const prevEnv = process.env.NODE_ENV;
  const prevToken = process.env.FIXTURE_AUTH_TOKEN;

  const mode = "testMode" in opts ? opts.testMode : "1";
  const env = "nodeEnv" in opts ? opts.nodeEnv : "test";
  const token = "fixtureToken" in opts ? opts.fixtureToken : FIXTURE_TOKEN;

  if (mode === undefined) delete process.env.IDENTITY_TEST_MODE;
  else process.env.IDENTITY_TEST_MODE = mode;
  if (env === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = env;
  if (token === undefined) delete process.env.FIXTURE_AUTH_TOKEN;
  else process.env.FIXTURE_AUTH_TOKEN = token;

  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers");

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  registerTestHelperRoutes(app);
  await app.ready();

  const teardown = async () => {
    await app.close();
    if (prevMode === undefined) delete process.env.IDENTITY_TEST_MODE;
    else process.env.IDENTITY_TEST_MODE = prevMode;
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevToken === undefined) delete process.env.FIXTURE_AUTH_TOKEN;
    else process.env.FIXTURE_AUTH_TOKEN = prevToken;
  };

  return { app, db, teardown };
}

test("B6.5 guard: 404 without header, wrong header, unset token, test mode off, and in production", { skip: SKIP }, async () => {
  const payload = {
    email: randomEmail("guard"),
    password: "Valid-Fixture-Password!99",
    name: "Guard Parent",
    role: "PARENT",
  };

  // 1) Registered with token, but missing or wrong header -> 404.
  {
    const { app, teardown } = await bootstrap();
    try {
      const noHeader = await app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        payload,
      });
      assert.equal(noHeader.statusCode, 404);

      const wrongHeader = await app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        headers: { [HEADER]: "wrong-token" },
        payload,
      });
      assert.equal(wrongHeader.statusCode, 404);
    } finally {
      await teardown();
    }
  }

  // 2) FIXTURE_AUTH_TOKEN unset -> route not registered (404).
  {
    const { app, teardown } = await bootstrap({ fixtureToken: undefined });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        headers: { [HEADER]: FIXTURE_TOKEN },
        payload,
      });
      assert.equal(res.statusCode, 404);
    } finally {
      await teardown();
    }
  }

  // 3) IDENTITY_TEST_MODE off -> route not registered (404).
  {
    const { app, teardown } = await bootstrap({ testMode: undefined });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        headers: { [HEADER]: FIXTURE_TOKEN },
        payload,
      });
      assert.equal(res.statusCode, 404);
    } finally {
      await teardown();
    }
  }

  // 4) NODE_ENV=production -> route never registered (404), even with IDENTITY_TEST_MODE=1.
  {
    const { app, teardown } = await bootstrap({ nodeEnv: "production" });
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        headers: { [HEADER]: FIXTURE_TOKEN },
        payload,
      });
      assert.equal(res.statusCode, 404);
    } finally {
      await teardown();
    }
  }
});

test("B6.5 validation: only PARENT and TEACHER roles are accepted", { skip: SKIP }, async () => {
  const { app, teardown } = await bootstrap();
  try {
    for (const badRole of ["CAREGIVER", "THERAPIST", "SCHOOL_ADMIN", "DISTRICT_ADMIN", "PLATFORM_ADMIN"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        headers: { [HEADER]: FIXTURE_TOKEN },
        payload: {
          email: randomEmail("badrole"),
          password: "Valid-Fixture-Password!99",
          name: "Bad Role",
          role: badRole,
        },
      });
      assert.equal(res.statusCode, 400, `role ${badRole} must be rejected`);
    }
  } finally {
    await teardown();
  }
});

test("B6.5 create PARENT and TEACHER: own tenant type, verified email, MFA off, no learner, one audit event, can login", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  const { users, tenants, learners, auditEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  const cases = [
    { role: "PARENT" as const, expectedType: "B2C_FAMILY", name: "Ada Lovelace", expectedTenantName: "Ada Lovelace's Family" },
    { role: "TEACHER" as const, expectedType: "B2B_SCHOOL", name: "Grace Hopper", expectedTenantName: "Grace Hopper's School" },
  ];

  try {
    for (const c of cases) {
      const email = randomEmail(c.role.toLowerCase());
      const password = "Valid-Fixture-Password!99";
      const res = await app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        headers: { [HEADER]: FIXTURE_TOKEN },
        payload: { email, password, name: c.name, role: c.role },
      });
      assert.equal(res.statusCode, 201);
      const body = res.json() as { userId: string; created: boolean };
      assert.equal(body.created, true);
      assert.ok(body.userId);

      const [user] = await db.select().from(users).where(eq(users.id, body.userId)).limit(1);
      assert.ok(user);
      assert.equal(user.email, email.toLowerCase());
      assert.equal(user.name, c.name);
      assert.equal(user.role, c.role);
      assert.equal(user.emailVerified, true);
      assert.equal(user.mfaEnabled, false);

      const [tenant] = await db.select().from(tenants).where(eq(tenants.id, user.tenantId)).limit(1);
      assert.ok(tenant);
      assert.equal(tenant.type, c.expectedType);
      assert.equal(tenant.name, c.expectedTenantName);

      const tenantLearners = await db.select().from(learners).where(eq(learners.tenantId, tenant.id));
      assert.equal(tenantLearners.length, 0, "fixture-register must create no learner");

      const audits = await db.select().from(auditEvents).where(eq(auditEvents.resourceId, user.id));
      assert.equal(audits.length, 1);
      assert.equal(audits[0].eventType, "FIXTURE_REGISTER");

      // Account can sign in via /api/auth/login with the password it was created with.
      const loginRes = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, password },
      });
      assert.equal(loginRes.statusCode, 200, `${c.role} created via fixture-register must sign in`);
    }
  } finally {
    await teardown();
  }
});

test("B6.5 create-only: existing account is byte-for-byte unchanged on repeat call (200) and role mismatch (409)", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  const { users, auditEvents } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  try {
    const email = randomEmail("immutable");
    const first = await app.inject({
      method: "POST",
      url: "/api/__test__/fixture-register",
      headers: { [HEADER]: FIXTURE_TOKEN },
      payload: { email, password: "Original-Password!11", name: "Original Name", role: "PARENT" },
    });
    assert.equal(first.statusCode, 201);
    const { userId } = first.json() as { userId: string; created: boolean };

    // Deactivate + enable MFA on the existing user to prove fixture-register
    // does NOT reactivate, turn MFA off, reset password, or rename.
    await db
      .update(users)
      .set({ deactivatedAt: new Date("2026-01-01T00:00:00Z"), mfaEnabled: true })
      .where(eq(users.id, userId));

    const [before] = await db.select().from(users).where(eq(users.id, userId)).limit(1);

    // Repeat call with same role, different password and name -> 200 created:false, zero mutations.
    const second = await app.inject({
      method: "POST",
      url: "/api/__test__/fixture-register",
      headers: { [HEADER]: FIXTURE_TOKEN },
      payload: { email, password: "Different-Password!22", name: "Renamed Parent", role: "PARENT" },
    });
    assert.equal(second.statusCode, 200);
    assert.deepEqual(second.json(), { userId, created: false });

    const [afterSameRole] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    assert.deepEqual(afterSameRole, before, "existing user must be byte-for-byte unchanged");

    // Different role -> 409, zero mutations.
    const conflict = await app.inject({
      method: "POST",
      url: "/api/__test__/fixture-register",
      headers: { [HEADER]: FIXTURE_TOKEN },
      payload: { email, password: "Another-Password!33", name: "Teacher Name", role: "TEACHER" },
    });
    assert.equal(conflict.statusCode, 409);

    const [afterConflict] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    assert.deepEqual(afterConflict, before, "conflicting role call must not touch existing user");

    // Still only one FIXTURE_REGISTER audit event.
    const audits = await db.select().from(auditEvents).where(eq(auditEvents.resourceId, userId));
    assert.equal(audits.length, 1);
  } finally {
    await teardown();
  }
});

test("B6.5 concurrency: two simultaneous first calls leave one account and one tenant", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  const { users, tenants } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");

  try {
    const email = randomEmail("concurrent");
    const uniqueName = `Race ${crypto.randomBytes(4).toString("hex")}`;
    const reqPayload = {
      email,
      password: "Valid-Fixture-Password!99",
      name: uniqueName,
      role: "PARENT",
    };

    const [r1, r2] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        headers: { [HEADER]: FIXTURE_TOKEN },
        payload: reqPayload,
      }),
      app.inject({
        method: "POST",
        url: "/api/__test__/fixture-register",
        headers: { [HEADER]: FIXTURE_TOKEN },
        payload: reqPayload,
      }),
    ]);

    const statuses = [r1.statusCode, r2.statusCode].sort();
    assert.deepEqual(statuses, [200, 201]);

    const b1 = r1.json() as { userId: string; created: boolean };
    const b2 = r2.json() as { userId: string; created: boolean };
    assert.equal(b1.userId, b2.userId);
    assert.deepEqual([b1.created, b2.created].sort(), [false, true]);

    const rows = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${email.toLowerCase()}`);
    assert.equal(rows.length, 1);

    const tenantRows = await db
      .select()
      .from(tenants)
      .where(sql`${tenants.name} = ${`${uniqueName}'s Family`}`);
    assert.equal(tenantRows.length, 1);
  } finally {
    await teardown();
  }
});
