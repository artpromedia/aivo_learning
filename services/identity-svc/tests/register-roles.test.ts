/**
 * Self-serve registration role/tenant provisioning (DB-backed).
 *
 * Proves: POST /api/auth/register creates the account with the persona the
 * caller picked AND provisions the matching tenant type —
 *   - PARENT          → B2C_FAMILY
 *   - TEACHER         → B2B_SCHOOL
 *   - SCHOOL_ADMIN    → B2B_SCHOOL
 *   - DISTRICT_ADMIN  → B2B_DISTRICT
 * and that an unsupported/privileged `role` value is rejected by the route
 * schema (no account, no tenant) so a tampered field can't escalate.
 *
 * Skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assertCheckEmail } from "./helpers/public-registration.js";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);

  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const identity = Fastify();
  await identity.register(cookie);
  (identity as any).db = db;
  await registerAuthRoutes(identity);
  await identity.ready();

  return { identity, db };
}

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

// Comfortably clears the password policy (length, mixed case, digit, symbol,
// no obvious dictionary/identity overlap).
const STRONG_PASSWORD = "S3cure-Signup-Pass!9";

async function tenantType(db: any, tenantId: string): Promise<string> {
  const { sql } = await import("drizzle-orm");
  const rows: any = await db.execute(
    sql`SELECT type FROM tenants WHERE id = ${tenantId}`,
  );
  return (Array.isArray(rows) ? rows : rows.rows)[0]?.type;
}

const ROLE_CASES: ReadonlyArray<{
  role: "PARENT" | "TEACHER" | "SCHOOL_ADMIN" | "DISTRICT_ADMIN";
  tenantType: "B2C_FAMILY" | "B2B_SCHOOL" | "B2B_DISTRICT";
}> = [
  { role: "PARENT", tenantType: "B2C_FAMILY" },
  { role: "TEACHER", tenantType: "B2B_SCHOOL" },
  { role: "SCHOOL_ADMIN", tenantType: "B2B_SCHOOL" },
  { role: "DISTRICT_ADMIN", tenantType: "B2B_DISTRICT" },
];

for (const tc of ROLE_CASES) {
  test(`register as ${tc.role} creates that role under a ${tc.tenantType} tenant`, async (t) => {
    if (SKIP) return t.skip("DATABASE_URL not set");
    const { identity, db } = await setup();
    const email = `signup-${tc.role.toLowerCase()}-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2, 8)}@signup.test`;

    const res = await identity.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { email, password: STRONG_PASSWORD, name: "Sam Signup", role: tc.role },
    });

    assertCheckEmail(res);

    // The persisted user row really carries the requested role.
    const { sql } = await import("drizzle-orm");
    const userRows: any = await db.execute(
      sql`SELECT role, tenant_id FROM users WHERE email = ${email}`,
    );
    const urow = (Array.isArray(userRows) ? userRows : userRows.rows)[0];
    assert.equal(urow.role, tc.role);
    assert.ok(urow.tenant_id);

    // The provisioned tenant has the licensing-driving type for this persona.
    assert.equal(await tenantType(db, urow.tenant_id), tc.tenantType);
  });
}

test("rejects an unsupported/privileged role without provisioning anything", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { identity, db } = await setup();
  const email = `signup-escalate-${Date.now()}@signup.test`;

  const res = await identity.inject({
    method: "POST",
    url: "/api/auth/register",
    // PLATFORM_ADMIN is a privileged staff role and is NOT in the route's
    // self-serve enum — the schema must reject it outright.
    payload: { email, password: STRONG_PASSWORD, name: "Mallory", role: "PLATFORM_ADMIN" },
  });

  assert.equal(res.statusCode, 400, res.body);

  // No user row and therefore no escalated account leaked through.
  const { sql } = await import("drizzle-orm");
  const userRows: any = await db.execute(
    sql`SELECT id FROM users WHERE email = ${email}`,
  );
  assert.equal((Array.isArray(userRows) ? userRows : userRows.rows).length, 0);
});

test.after(async () => {
  if (cached) {
    const { identity, db } = cached;
    const { closeDb } = await import("@aivo/db");
    await identity.close();
    await closeDb(db);
  }
});


test("concurrent mixed-case registrations expose no account data and leave one unverified identity", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { identity, db } = await setup();
  const { sql } = await import("drizzle-orm");
  const email = "private-" + crypto.randomUUID() + "@example.test";
  const request = (address: string, password = STRONG_PASSWORD) => identity.inject({
    method: "POST", url: "/api/auth/register",
    payload: { name: "Sam Example", email: address, password, role: "PARENT" },
  });
  const results = await Promise.all([request(email), request(email.toUpperCase())]);
  for (const res of results) assertCheckEmail(res);
  const again = await request(email, "An0ther-Strong-Pass!98");
  assertCheckEmail(again);
  for (const address of [email, "unknown-" + email]) {
    const refused = await identity.inject({
      method: "POST", url: "/api/auth/login",
      payload: { email: address, password: STRONG_PASSWORD },
    });
    assert.equal(refused.statusCode, 401);
    assert.equal(refused.headers["set-cookie"], undefined);
  }
  const rows: any = await db.execute(sql`
    SELECT u.id, u.email_verified,
           (SELECT count(*)::int FROM sessions WHERE user_id=u.id) AS sessions,
           (SELECT count(*)::int FROM email_verification_tokens WHERE user_id=u.id) AS links
      FROM users u WHERE lower(u.email)=${email}`);
  const users = Array.from(rows.rows ?? rows) as any[];
  assert.equal(users.length, 1);
  assert.equal(users[0].email_verified, false);
  assert.equal(users[0].sessions, 0);
  assert.equal(users[0].links, 1);
  const weak = await Promise.all([request(email, "password"), request("unknown-" + email, "password")]);
  assert.equal(weak[0].statusCode, 400);
  assert.equal(weak[1].statusCode, 400);
  assert.deepEqual(weak[0].json(), weak[1].json());
});

test("an outbox write failure leaves no stranded account and a retry can register", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { identity, db } = await setup();
  const { emailOutbox, users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const email = "rollback-" + crypto.randomUUID() + "@example.test";
  const register = () => identity.inject({
    method: "POST", url: "/api/auth/register",
    payload: { name: "Test Family", email, password: STRONG_PASSWORD, role: "PARENT" },
  });
  let failed = false;
  // Fail the actual outbox operation, leaving the rest of the transaction on PostgreSQL.
  (identity as any).db = new Proxy(db, {
    get(target, key) {
      if (key !== "transaction") return Reflect.get(target, key);
      return (run: (tx: unknown) => Promise<unknown>) => target.transaction((tx) => run(new Proxy(tx, {
        get(inner, prop) {
          if (prop !== "insert") return Reflect.get(inner, prop);
          return (table: Parameters<typeof inner.insert>[0]) => {
            if (table === emailOutbox) {
              failed = true;
              throw new Error("simulated durable queue failure");
            }
            return inner.insert(table);
          };
        },
      })));
    },
  });
  try {
    const res = await register();
    assert.equal(failed, true);
    assert.ok(res.statusCode >= 500);
    assert.equal(res.headers["set-cookie"], undefined);
    assert.ok(!res.body.includes("simulated durable queue failure"));
  } finally {
    (identity as any).db = db;
  }
  assert.equal((await db.select().from(users).where(eq(users.email, email))).length, 0);
  assertCheckEmail(await register());
  assert.equal((await db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email))).length, 1);
});
