/**
 * Email case-insensitivity + durable verification dispatch.
 *
 * Production incident (Jul 2026): registration stored the address VERBATIM
 * while login, resend-verification, and forgot-password lowercased their
 * input before matching. A tester who signed up as "Jane.Doe@Gmail.com" was
 * permanently locked out — "Invalid credentials" on login, and every
 * recovery path silently no-oped. Separately, the verification email
 * dispatch to comms-svc swallowed all failures into a single log line with
 * no durable record.
 *
 * Covers:
 *  1. register normalizes the stored address; login succeeds with ANY casing
 *  2. a legacy mixed-case row (pre-0183 shape) is still reachable by login
 *     and by resend-verification (case-insensitive lookups)
 *  3. registration writes a durable email_outbox row for the verification
 *     email; when comms-svc is unreachable the row stays `pending` with the
 *     failure recorded — never a silent drop
 *
 * Skipped without DATABASE_URL (same opt-in pattern as the other suites).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assertCheckEmail, proveRegistration } from "./helpers/public-registration.js";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db };
}

test.after(async () => {
  if (!cached) return;
  const { closeDb } = await import("@aivo/db");
  await cached.app.close();
  await closeDb(cached.db);
});

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

const PASSWORD = "Sup3r-Str0ng-Pass!";

function stamp() {
  return `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

test("register lowercases the stored email and login succeeds with any casing", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { users } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  const local = `Case.Parent-${stamp()}`;
  const mixed = `${local}@Example.TEST`;
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email: mixed, password: PASSWORD, name: "Case Parent", role: "PARENT" },
  });
  assertCheckEmail(res);
  const [row] = await db.select().from(users).where(eq(users.email, mixed.toLowerCase())).limit(1);
  await proveRegistration(app, mixed);
  assert.equal(row.email, mixed.toLowerCase(), "register must persist the normalized address");

  for (const attempt of [mixed, mixed.toLowerCase(), mixed.toUpperCase()]) {
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: attempt, password: PASSWORD },
    });
    assert.equal(login.statusCode, 200, `login must succeed with casing "${attempt}": ${login.body}`);
  }

  // A duplicate under different casing has the same public receipt.
  const dup = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email: mixed.toUpperCase(), password: PASSWORD, name: "Case Parent", role: "PARENT" },
  });
  assertCheckEmail(dup);
  assert.deepEqual(dup.json(), res.json());
});

test("a legacy mixed-case row stays reachable: login and resend-verification find it", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { users, tenants, emailVerificationTokens } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  // Insert the pre-normalization shape directly: verbatim mixed-case email.
  const mixed = `Legacy.Parent-${stamp()}@Example.TEST`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Legacy Tenant ${stamp()}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: mixed,
      passwordHash: await argon2.hash(PASSWORD),
      name: "Legacy Parent",
      role: "PARENT",
      passwordChangedAt: new Date(),
    } as any)
    .returning();

  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: mixed.toLowerCase(), password: PASSWORD },
  });
  assert.equal(login.statusCode, 200, `lowercased login must reach the mixed-case row: ${login.body}`);

  const resend = await app.inject({
    method: "POST",
    url: "/api/auth/send-verification-email",
    payload: { email: mixed.toLowerCase() },
  });
  assert.equal(resend.statusCode, 200, resend.body);
  const tokens = await db
    .select()
    .from(emailVerificationTokens)
    .where(eq(emailVerificationTokens.userId, user.id));
  assert.ok(
    tokens.length >= 1,
    "resend must mint a token for the mixed-case row (case-insensitive lookup)",
  );
});

test("registration records a durable verify_email outbox row (pending when comms is down)", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  const email = `outbox-parent-${stamp()}@example.test`;
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { email, password: PASSWORD, name: "Outbox Parent", role: "PARENT" },
  });
  assert.equal(res.statusCode, 200, res.body);

  const rows = await db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email));
  assert.equal(rows.length, 1, "registration must enqueue exactly one durable outbox row");
  const row = rows[0];
  assert.equal(row.templateAlias, "verify_email");
  assert.equal(row.sendKind, "template");
  // The test env has no comms-svc listening — the dispatch fails, and the
  // contract is: the row stays PENDING (drainable) with the failure recorded,
  // never dropped.
  assert.equal(row.status, "pending", `row must stay drainable, got "${row.status}"`);
  assert.ok(row.lastError, "the failed dispatch must be recorded on the row");
  const model = row.templateModel as { verifyUrl?: string } | null;
  assert.ok(
    model?.verifyUrl && /^https?:\/\//.test(model.verifyUrl),
    `verify link must be absolute, got: ${model?.verifyUrl}`,
  );
});
