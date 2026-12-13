/**
 * POST /api/auth/admin-login — external contract vs internal causes.
 *
 * Externally: every credential-shaped refusal (unknown account, no password
 * hash, unparseable hash, wrong password, non-platform role, deactivated) is
 * the SAME generic 401; the district admin gets the typed wrong-surface 403;
 * an MFA delivery failure is 503 {code: MFA_DELIVERY_FAILED}; a DB/handler
 * exception is 503 {code: ADMIN_LOGIN_UNAVAILABLE} (never a raw SQL echo).
 * Both PLATFORM_ADMIN and SUPPORT progress to an MFA challenge.
 * Internally: one `admin_login` log line per attempt names the distinct
 * cause under the request id adopted from x-request-id — and never carries
 * the email or password.
 *
 * DB-backed; skips when DATABASE_URL is unset. COMMS_SVC_URL is unset here,
 * so the email-factor delivery hop targets an unbound local port and fails.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";
import fs from "node:fs";

const SKIP = !process.env.DATABASE_URL;
const PASSWORD = "Str0ng-Passw0rd!42causes";

function stamp(): string {
  return `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

function genReqId(req: { headers: Record<string, unknown> }): string {
  const h = req.headers["x-request-id"];
  return typeof h === "string" && /^[A-Za-z0-9._-]{8,64}$/.test(h) ? h : crypto.randomUUID();
}

async function bootstrap(dbOverride?: unknown) {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ genReqId });
  await app.register(cookie);
  (app as any).db = dbOverride ?? db;
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

interface Seed {
  role: string;
  mfaMethod?: "totp" | "email";
  passwordHash?: string | null;
  deactivated?: boolean;
}

async function seed(db: any, s: Seed) {
  const { tenants, users } = await import("@aivo/db");
  const { encryptSecret } = await import("@aivo/security");
  const { generateTotpSecret } = await import("../src/services/mfa-totp.js");
  const { base32Secret } = generateTotpSecret("admin-login-causes");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Admin Login ${stamp()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const method = s.mfaMethod ?? "totp";
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `admin-login-${stamp()}@example.test`,
      name: "Cause Tester",
      role: s.role,
      emailVerified: true,
      passwordHash: s.passwordHash === undefined ? await argon2.hash(PASSWORD) : s.passwordHash,
      passwordChangedAt: new Date(),
      mfaEnabled: true,
      mfaMethod: method,
      ...(method === "totp" ? { totpSecretEncrypted: encryptSecret(base32Secret) } : {}),
      ...(s.deactivated ? { deactivatedAt: new Date() } : {}),
    } as any)
    .returning();
  return { tenant, user };
}

async function cleanup(db: any, userIds: string[], tenantIds: string[]) {
  const { users, tenants, sessions, mfaCodes, adminSessions } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  if (userIds.length) {
    await db.delete(mfaCodes).where(inArray(mfaCodes.userId, userIds));
    await db.delete(adminSessions).where(inArray(adminSessions.userId, userIds));
    await db.delete(sessions).where(inArray(sessions.userId, userIds));
    await db.delete(users).where(inArray(users.id, userIds));
  }
  if (tenantIds.length) await db.delete(tenants).where(inArray(tenants.id, tenantIds));
}

/**
 * Capture the structured admin_login lines written during `fn`. pino's
 * sonic-boom destination writes to fd 1 via fs.write/fs.writeSync, not
 * process.stdout.write, so both fs hooks are intercepted.
 */
async function captureAdminLoginLogs<T>(fn: () => Promise<T>): Promise<{ result: T; lines: Record<string, any>[]; raw: string }> {
  const chunks: string[] = [];
  const text = (c: unknown) => (typeof c === "string" ? c : Buffer.from(c as Uint8Array).toString("utf8"));
  const f = fs as any;
  const origSync = f.writeSync;
  const origWrite = f.write;
  const origStdout = process.stdout.write.bind(process.stdout);
  f.writeSync = (fd: number, chunk: unknown, ...rest: unknown[]) => {
    if (fd === 1) chunks.push(text(chunk));
    return origSync.call(fs, fd, chunk, ...rest);
  };
  f.write = (fd: number, chunk: unknown, ...rest: unknown[]) => {
    if (fd === 1) chunks.push(text(chunk));
    return origWrite.call(fs, fd, chunk, ...rest);
  };
  (process.stdout as any).write = (chunk: unknown, ...rest: unknown[]) => {
    chunks.push(text(chunk));
    return (origStdout as any)(chunk, ...rest);
  };
  try {
    const result = await fn();
    await new Promise((r) => setTimeout(r, 50));
    const raw = chunks.join("");
    const lines = raw
      .split("\n")
      .filter((l) => l.includes('"admin_login"'))
      .map((l) => JSON.parse(l) as Record<string, any>);
    return { result, lines, raw };
  } finally {
    f.writeSync = origSync;
    f.write = origWrite;
    (process.stdout as any).write = origStdout;
  }
}

async function login(app: any, email: string, password: string, requestId: string) {
  return app.inject({
    method: "POST",
    url: "/api/auth/admin-login",
    headers: { "x-request-id": requestId, "x-internal-key": "aivo-internal-dev-key" },
    payload: { email, password },
  });
}

test("PLATFORM_ADMIN and SUPPORT both progress to a platform MFA challenge", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const admin = await seed(db, { role: "PLATFORM_ADMIN" });
  const support = await seed(db, { role: "SUPPORT" });
  try {
    for (const { user } of [admin, support]) {
      const rid = `req-${stamp()}`;
      const { result: res, lines } = await captureAdminLoginLogs(() => login(app, user.email, PASSWORD, rid));
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.mfaPending, true);
      assert.equal(typeof body.mfaToken, "string");
      assert.equal(body.mfaMethod, "totp");
      assert.equal(res.headers["x-request-id"], rid);
      const line = lines.find((l) => l.requestId === rid);
      assert.ok(line, "one admin_login line under the request id");
      assert.equal(line!.cause, "mfa_pending");
      assert.equal(line!.userId, user.id);
    }
  } finally {
    await cleanup(db, [admin.user.id, support.user.id], [admin.tenant.id, support.tenant.id]);
    await teardown(app, db);
  }
});

test("credential-shaped refusals are one generic 401 externally, distinct causes internally", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const ok = await seed(db, { role: "PLATFORM_ADMIN" });
  const noHash = await seed(db, { role: "PLATFORM_ADMIN", passwordHash: null });
  const badHash = await seed(db, { role: "PLATFORM_ADMIN", passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$truncated" });
  const teacher = await seed(db, { role: "TEACHER" });
  const gone = await seed(db, { role: "SUPPORT", deactivated: true });
  const all = [ok, noHash, badHash, teacher, gone];
  try {
    const cases: Array<[string, string, string]> = [
      [`nobody-${stamp()}@example.test`, PASSWORD, "user_not_found"],
      [noHash.user.email, PASSWORD, "no_password_hash"],
      [badHash.user.email, PASSWORD, "password_hash_unverifiable"],
      [ok.user.email, "wrong-password", "password_mismatch"],
      [teacher.user.email, PASSWORD, "role_not_platform"],
      [gone.user.email, PASSWORD, "deactivated"],
    ];
    const bodies = new Set<string>();
    for (const [email, password, cause] of cases) {
      const rid = `req-${stamp()}`;
      const { result: res, lines, raw } = await captureAdminLoginLogs(() => login(app, email, password, rid));
      assert.equal(res.statusCode, 401, `${cause}: ${res.body}`);
      bodies.add(res.body);
      const line = lines.find((l) => l.requestId === rid);
      assert.ok(line, `${cause}: logged`);
      assert.equal(line!.cause, cause);
      assert.ok(!raw.includes(email), `${cause}: email never logged`);
      assert.ok(!raw.includes(password), `${cause}: password never logged`);
    }
    assert.equal(bodies.size, 1, "every refusal body is identical");
    assert.deepEqual(JSON.parse([...bodies][0]!), { error: "Invalid credentials" });
  } finally {
    await cleanup(db, all.map((s) => s.user.id), all.map((s) => s.tenant.id));
    await teardown(app, db);
  }
});

test("DISTRICT_ADMIN is refused on the platform surface with the typed wrong-surface 403", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const district = await seed(db, { role: "DISTRICT_ADMIN" });
  try {
    const rid = `req-${stamp()}`;
    const { result: res, lines } = await captureAdminLoginLogs(() => login(app, district.user.email, PASSWORD, rid));
    assert.equal(res.statusCode, 403, res.body);
    const body = res.json() as any;
    assert.equal(body.wrongSurface, "district");
    assert.ok(!("mfaToken" in body) && !("accessToken" in body), "nothing issued");
    assert.equal(lines.find((l) => l.requestId === rid)?.cause, "wrong_surface_district");
  } finally {
    await cleanup(db, [district.user.id], [district.tenant.id]);
    await teardown(app, db);
  }
});

test("email-factor delivery failure → 503 MFA_DELIVERY_FAILED, logged as mfa_delivery_failed", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const op = await seed(db, { role: "PLATFORM_ADMIN", mfaMethod: "email" });
  try {
    const rid = `req-${stamp()}`;
    const { result: res, lines } = await captureAdminLoginLogs(() => login(app, op.user.email, PASSWORD, rid));
    assert.equal(res.statusCode, 503, res.body);
    const body = res.json() as any;
    assert.equal(body.code, "MFA_DELIVERY_FAILED");
    assert.ok(!("mfaToken" in body));
    const line = lines.find((l) => l.requestId === rid);
    assert.equal(line?.cause, "mfa_delivery_failed");
    assert.equal(line?.stage, "mfa");
    assert.equal(line?.level, "error");
  } finally {
    await cleanup(db, [op.user.id], [op.tenant.id]);
    await teardown(app, db);
  }
});

test("a DB exception → 503 ADMIN_LOGIN_UNAVAILABLE with the SQLSTATE logged, no SQL or email echoed", { skip: SKIP }, async () => {
  const email = `db-down-${stamp()}@example.test`;
  const failingDb = {
    select() {
      const cause = Object.assign(new Error("relation \"users\" does not exist"), { code: "42P01" });
      throw Object.assign(new Error(`Failed query: select "id" from "users" where lower(email) = $1\nparams: ${email}`), { cause });
    },
  };
  const { app, db } = await bootstrap(failingDb);
  try {
    const rid = `req-${stamp()}`;
    const { result: res, lines, raw } = await captureAdminLoginLogs(() => login(app, email, PASSWORD, rid));
    assert.equal(res.statusCode, 503, res.body);
    assert.deepEqual(res.json(), { error: "Sign-in is temporarily unavailable.", code: "ADMIN_LOGIN_UNAVAILABLE" });
    assert.equal(res.headers["x-request-id"], rid);
    const line = lines.find((l) => l.requestId === rid);
    assert.equal(line?.cause, "exception");
    assert.equal(line?.stage, "lookup");
    assert.equal(line?.dbCode, "42P01");
    assert.ok(!raw.includes(email), "email never logged");
    assert.ok(!raw.includes("Failed query"), "SQL never logged");
  } finally {
    await teardown(app, db);
  }
});
