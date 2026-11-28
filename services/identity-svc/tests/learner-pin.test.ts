import { test, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;
after(async () => { if (cached) { await cached.app.close(); await (cached.db as any).$client?.end?.(); } });

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerUserRoutes(app);
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db };
}

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

async function seedParent(db: any) {
  const { tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `PIN Tenant ${stamp}`, type: "B2C_FAMILY", licensingTier: "B2B_SEAT_LICENSED" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      email: `pin-parent-${stamp}@example.test`,
      name: "PIN Parent",
      role: "PARENT",
      tenantId: tenant.id,
      passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({
    sub: parent.id,
    role: "PARENT",
    tenantId: tenant.id,
    email: parent.email,
    name: parent.name,
  } as any);
  return { tenant, parent, token };
}

test("learner PINs are hashed, learner-bound, and lock out after repeated failures", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { sql } = await import("drizzle-orm");
  const { token, parent } = await seedParent(db);

  const createA = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${token}` },
    payload: { name: "Learner A", gradeLevel: "3", pin: "1234" },
  });
  assert.equal(createA.statusCode, 200, createA.body);
  const learnerA = createA.json().learner;

  const createB = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${token}` },
    payload: { name: "Learner B", gradeLevel: "3", pin: "1234" },
  });
  assert.equal(createB.statusCode, 200, createB.body);
  const learnerB = createB.json().learner;

  const credentialCountRows: any = await db.execute(
    sql`SELECT count(*)::int AS n FROM learner_pin_credentials WHERE learner_user_id IN (${learnerA.userId}, ${learnerB.userId})`,
  );
  assert.equal((Array.isArray(credentialCountRows) ? credentialCountRows : credentialCountRows.rows)[0].n, 2);

  const credentialRows: any = await db.execute(
    sql`SELECT pin_hash FROM learner_pin_credentials WHERE learner_user_id = ${learnerA.userId}`,
  );
  const credential = (Array.isArray(credentialRows) ? credentialRows : credentialRows.rows)[0];
  assert.ok(String(credential.pin_hash).startsWith("$argon2"));
  assert.notEqual(credential.pin_hash, "1234");

  const valid = await app.inject({
    method: "POST",
    url: "/api/auth/pin-login",
    payload: { parentId: parent.id, learnerId: learnerA.id, pin: "1234" },
  });
  assert.equal(valid.statusCode, 200, valid.body);
  assert.equal(valid.json().user.learnerId, learnerA.id);

  const wrongSelectedLearner = await app.inject({
    method: "POST",
    url: "/api/auth/pin-login",
    payload: { parentId: parent.id, learnerId: learnerB.id, pin: "9999" },
  });
  assert.equal(wrongSelectedLearner.statusCode, 401, wrongSelectedLearner.body);

  let lockedStatus = 0;
  for (let i = 0; i < 5; i++) {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/pin-login",
      payload: { parentId: parent.id, learnerId: learnerB.id, pin: "0000" },
    });
    lockedStatus = res.statusCode;
  }
  assert.equal(lockedStatus, 429);

  const locked = await app.inject({
    method: "POST",
    url: "/api/auth/pin-login",
    payload: { parentId: parent.id, learnerId: learnerB.id, pin: "1234" },
  });
  assert.equal(locked.statusCode, 429, locked.body);
  assert.ok(Number(locked.json().retryAfterSeconds) > 0);
});

test("internal learner-pin-login (kid-safe gate, learner-id only) — the web BFF's store of record", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token } = await seedParent(db);
  const KEY = "aivo-internal-dev-key"; // dev default when INTERNAL_SERVICE_KEY unset

  const created = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${token}` },
    payload: { name: "Kid Gate", gradeLevel: "3", pin: "4321" },
  });
  assert.equal(created.statusCode, 200, created.body);
  const learner = created.json().learner;

  // No parent context — just learnerId + PIN, gated by the internal key.
  const ok = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-login",
    headers: { "x-internal-key": KEY },
    payload: { learnerId: learner.id, pin: "4321" },
  });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().ok, true);
  assert.equal(ok.json().learner.id, learner.id);
  assert.ok(ok.json().learner.tenantId, "returns the learner's tenant for the session");

  // Wrong internal key → 401 (service-to-service only).
  const badKey = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-login",
    headers: { "x-internal-key": "nope" },
    payload: { learnerId: learner.id, pin: "4321" },
  });
  assert.equal(badKey.statusCode, 401);

  // Wrong PIN → 401.
  const wrong = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-login",
    headers: { "x-internal-key": KEY },
    payload: { learnerId: learner.id, pin: "0000" },
  });
  assert.equal(wrong.statusCode, 401);

  // Unknown learner → 401 (no enumeration signal).
  const unknown = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-login",
    headers: { "x-internal-key": KEY },
    payload: { learnerId: "00000000-0000-0000-0000-0000000000ff", pin: "4321" },
  });
  assert.equal(unknown.statusCode, 401);
});

test("legacy scrypt PIN imports verbatim, verifies, then upgrades to argon2 on login", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { sql } = await import("drizzle-orm");
  const { scryptSync, randomBytes } = await import("node:crypto");
  const { token } = await seedParent(db);
  const KEY = "aivo-internal-dev-key";

  // The web BFF's scrypt format: scrypt$<saltHex>$<hashHex>, keylen 32.
  const webScryptHash = (pin: string): string => {
    const salt = randomBytes(16);
    const derived = scryptSync(pin, salt, 32);
    return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
  };

  // Learner created WITHOUT a PIN (clean slot for the migration import).
  const created = await app.inject({
    method: "POST",
    url: "/api/users/learners",
    headers: { "idempotency-key": globalThis.crypto.randomUUID(), authorization: `Bearer ${token}` },
    payload: { name: "Legacy Kid", gradeLevel: "3" },
  });
  assert.equal(created.statusCode, 200, created.body);
  const learner = created.json().learner;

  // Import the legacy scrypt hash verbatim.
  const imp = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-import",
    headers: { "x-internal-key": KEY },
    payload: { learnerId: learner.id, pinHash: webScryptHash("8765") },
  });
  assert.equal(imp.statusCode, 200, imp.body);
  assert.equal(imp.json().imported, true);

  // Stored verbatim as scrypt (not re-hashed — the raw PIN was never known here).
  const before: any = await db.execute(
    sql`SELECT pin_hash FROM learner_pin_credentials WHERE learner_user_id = ${learner.userId}`,
  );
  assert.ok(String((Array.isArray(before) ? before : before.rows)[0].pin_hash).startsWith("scrypt$"));

  // Wrong PIN against the scrypt hash → 401.
  const wrong = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-login",
    headers: { "x-internal-key": KEY },
    payload: { learnerId: learner.id, pin: "0000" },
  });
  assert.equal(wrong.statusCode, 401);

  // Correct PIN verifies against the migrated scrypt hash → 200.
  const ok = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-login",
    headers: { "x-internal-key": KEY },
    payload: { learnerId: learner.id, pin: "8765" },
  });
  assert.equal(ok.statusCode, 200, ok.body);

  // Lazy upgrade: the successful login re-hashed it to argon2.
  const after: any = await db.execute(
    sql`SELECT pin_hash FROM learner_pin_credentials WHERE learner_user_id = ${learner.userId}`,
  );
  assert.ok(String((Array.isArray(after) ? after : after.rows)[0].pin_hash).startsWith("$argon2"));

  // Re-import is non-destructive: existing credential kept (imported:false).
  const imp2 = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-import",
    headers: { "x-internal-key": KEY },
    payload: { learnerId: learner.id, pinHash: webScryptHash("9999") },
  });
  assert.equal(imp2.statusCode, 200, imp2.body);
  assert.equal(imp2.json().imported, false);

  // And the original PIN still works (the re-import did not clobber it).
  const stillOk = await app.inject({
    method: "POST",
    url: "/api/auth/internal/learner-pin-login",
    headers: { "x-internal-key": KEY },
    payload: { learnerId: learner.id, pin: "8765" },
  });
  assert.equal(stillOk.statusCode, 200, stillOk.body);
});

test("email-first PIN attempts share one lock across the family and learner entry points", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const saved = process.env.AIVO_AUTH_ENTRY_V2;
  process.env.AIVO_AUTH_ENTRY_V2 = "true";
  t.after(() => {
    if (saved === undefined) delete process.env.AIVO_AUTH_ENTRY_V2;
    else process.env.AIVO_AUTH_ENTRY_V2 = saved;
  });
  const { app, db } = await setup();
  const { token, parent } = await seedParent(db);
  const created = await app.inject({
    method: "POST", url: "/api/users/learners",
    headers: { "idempotency-key": crypto.randomUUID(), authorization: `Bearer ${token}` },
    payload: { name: "Shared PIN gate", gradeLevel: "3", pin: "5643" },
  });
  assert.equal(created.statusCode, 200, created.body);
  const learnerId = created.json().learner.id;
  const familyEntry = (pin: string) => app.inject({
    method: "POST", url: "/api/auth/pin-login", payload: { parentId: parent.id, learnerId, pin },
  });
  const learnerEntry = (pin: string) => app.inject({
    method: "POST", url: "/api/auth/internal/learner-pin-login",
    headers: { "x-internal-key": process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key" },
    payload: { learnerId, pin },
  });
  const { LEARNER_PIN_LOCK_THRESHOLD } = await import("@aivo/security/learner-pin-policy");
  const attempts = Array.from({ length: LEARNER_PIN_LOCK_THRESHOLD }, (_, i) =>
    i % 2 ? learnerEntry("0000") : familyEntry("0000"));
  const responses = await Promise.all(attempts);
  assert.equal(responses.filter(r => r.statusCode === 401).length, LEARNER_PIN_LOCK_THRESHOLD - 1);
  assert.equal(responses.filter(r => r.statusCode === 429).length, 1);
  const locked = await learnerEntry("5643");
  assert.equal(locked.statusCode, 429);
  assert.ok(locked.json().retryAfterSeconds > 0);
});
