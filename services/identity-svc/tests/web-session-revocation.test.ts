/**
 * identity-svc → web app session revocation (POST /api/internal/sessions/revoke).
 *
 * Part 1 (no infrastructure): the helper posts `{ userId, reason }` with the
 * internal service secret on `x-service-token`, retries once on a network
 * error / timeout / 5xx and never on a 4xx, never throws, logs
 * `web_session_revoke_failed` without the user's email, and is a no-op when
 * WEB_INTERNAL_URL is unset (one warning per process in production, silent
 * elsewhere).
 *
 * Part 2 (real Postgres; skipped without DATABASE_URL): the routes that end a
 * user's access call it after their database change, with the right reason —
 * password reset completion, revoke-all, platform staff deactivation, SCIM
 * deactivation, and additional-role grant/revoke.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  notifyWebSessionsRevoked,
  configureWebSessionRevocationForTests,
  webRevocationReasonForChange,
  type FetchLike,
  type WebSessionRevocationLogger,
} from "../src/lib/web-session-revocation.js";

const SKIP_DB = !process.env.DATABASE_URL;
const TEST_SECRET = "web-revocation-test-secret";
const WEB_URL = "http://web-learner.test.internal:3000";

// A test-only shared secret, so the header assertion never touches a real one.
process.env.INTERNAL_SERVICE_TOKEN = TEST_SECRET;
delete process.env.WEB_INTERNAL_URL;

interface Captured {
  url: string;
  method: string | undefined;
  redirect: string | undefined;
  headers: Record<string, string>;
  body: { userId?: unknown; reason?: unknown };
}

function recorder(responses: Array<number | "network" | "throw-sync"> = [200]) {
  const calls: Captured[] = [];
  let i = 0;
  const impl: FetchLike = (url, init) => {
    const step = responses[Math.min(i, responses.length - 1)];
    i += 1;
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, key) => {
      headers[key] = value;
    });
    calls.push({ url, method: init.method, redirect: init.redirect, headers, body: JSON.parse(String(init.body)) });
    if (step === "throw-sync") throw new Error("synchronous client failure");
    if (step === "network") return Promise.reject(new TypeError("fetch failed"));
    return Promise.resolve(new Response(JSON.stringify(step < 300 ? { revoked: true } : { error: "x" }), { status: step }));
  };
  return { calls, impl };
}

function memoryLogger() {
  const lines: Array<{ level: "warn" | "error"; data: Record<string, unknown>; message: string }> = [];
  const logger: WebSessionRevocationLogger = {
    warn: (data, message) => lines.push({ level: "warn", data, message }),
    error: (data, message) => lines.push({ level: "error", data, message }),
  };
  return { lines, logger };
}

async function withNodeEnv<T>(value: string | undefined, fn: () => Promise<T>): Promise<T> {
  const prev = process.env.NODE_ENV;
  if (value === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = value;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prev;
  }
}

after(() => configureWebSessionRevocationForTests(null));

// ── Part 1: the helper ─────────────────────────────────────────────────────

test("posts { userId, reason } with the internal secret to the web revoke endpoint", async () => {
  const { calls, impl } = recorder([200]);
  const out = await notifyWebSessionsRevoked("user-123", "role_changed", {
    baseUrl: `${WEB_URL}/`,
    fetchImpl: impl,
  });
  assert.deepEqual(out, { status: "revoked", attempts: 1 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${WEB_URL}/api/internal/sessions/revoke`);
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].redirect, "error", "a redirect must never carry the secret elsewhere");
  assert.equal(calls[0].headers["x-service-token"], TEST_SECRET);
  assert.equal(calls[0].headers["content-type"], "application/json");
  assert.deepEqual(calls[0].body, { userId: "user-123", reason: "role_changed" });
});

test("reads WEB_INTERNAL_URL when no base URL is passed", async () => {
  const { calls, impl } = recorder([200]);
  process.env.WEB_INTERNAL_URL = WEB_URL;
  try {
    const out = await notifyWebSessionsRevoked("user-env", "deactivated", { fetchImpl: impl });
    assert.equal(out.status, "revoked");
    assert.equal(calls[0].url, `${WEB_URL}/api/internal/sessions/revoke`);
  } finally {
    delete process.env.WEB_INTERNAL_URL;
  }
});

test("retries exactly once on a 5xx and on a network error", async () => {
  const fiveXx = recorder([503, 200]);
  const a = await notifyWebSessionsRevoked("u-5xx", "password_reset", {
    baseUrl: WEB_URL,
    fetchImpl: fiveXx.impl,
    retryDelayMs: 0,
  });
  assert.deepEqual(a, { status: "revoked", attempts: 2 });
  assert.equal(fiveXx.calls.length, 2);

  const network = recorder(["network", 200]);
  const b = await notifyWebSessionsRevoked("u-net", "password_reset", {
    baseUrl: WEB_URL,
    fetchImpl: network.impl,
    retryDelayMs: 0,
  });
  assert.deepEqual(b, { status: "revoked", attempts: 2 });
  assert.equal(network.calls.length, 2);
});

test("a 4xx is not retried and is logged as web_session_revoke_failed", async () => {
  const { calls, impl } = recorder([401, 200]);
  const { lines, logger } = memoryLogger();
  const out = await notifyWebSessionsRevoked("u-401", "sessions_revoked", {
    baseUrl: WEB_URL,
    fetchImpl: impl,
    retryDelayMs: 0,
    logger,
  });
  assert.equal(calls.length, 1, "4xx must not be retried");
  assert.equal(out.status, "failed");
  assert.equal(lines.length, 1);
  assert.equal(lines[0].message, "web_session_revoke_failed");
  assert.equal(lines[0].data.event, "web_session_revoke_failed");
  assert.equal(lines[0].data.reason, "sessions_revoked");
  assert.equal(lines[0].data.httpStatus, 401);
});

test("never throws: repeated network failures, timeouts and a throwing client resolve as failed", async () => {
  const { lines, logger } = memoryLogger();

  const down = recorder(["network", "network", "network"]);
  const a = await notifyWebSessionsRevoked("u-down", "deactivated", {
    baseUrl: WEB_URL,
    fetchImpl: down.impl,
    retryDelayMs: 0,
    logger,
  });
  assert.equal(a.status, "failed");
  assert.equal(down.calls.length, 2, "one attempt plus exactly one retry");

  const hang: FetchLike = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    });
  const started = Date.now();
  // AbortSignal.timeout's timer is unref'd and the fake request holds no
  // socket, so keep the loop alive the way a real in-flight request would.
  const keepAlive = setInterval(() => {}, 1_000);
  const b = await notifyWebSessionsRevoked("u-hang", "deactivated", {
    baseUrl: WEB_URL,
    fetchImpl: hang,
    timeoutMs: 25,
    retryDelayMs: 0,
    logger,
  }).finally(() => clearInterval(keepAlive));
  assert.equal(b.status, "failed");
  assert.equal(b.status === "failed" && b.cause, "timeout");
  assert.ok(Date.now() - started < 2_000, "the per-attempt timeout bounds the call");

  const sync = recorder(["throw-sync", "throw-sync"]);
  const c = await notifyWebSessionsRevoked("u-sync", "deactivated", {
    baseUrl: WEB_URL,
    fetchImpl: sync.impl,
    retryDelayMs: 0,
    logger,
  });
  assert.equal(c.status, "failed");

  const throwingLogger: WebSessionRevocationLogger = {
    warn: () => {
      throw new Error("log sink down");
    },
    error: () => {
      throw new Error("log sink down");
    },
  };
  const d = await notifyWebSessionsRevoked("u-log", "deactivated", {
    baseUrl: WEB_URL,
    fetchImpl: recorder([500, 500]).impl,
    retryDelayMs: 0,
    logger: throwingLogger,
  });
  assert.equal(d.status, "failed");

  assert.equal(lines.length, 3);
  for (const line of lines) {
    assert.equal(line.message, "web_session_revoke_failed");
    assert.equal(line.data.reason, "deactivated");
    assert.ok(!JSON.stringify(line.data).includes("@"), "a failure log never carries an email");
  }
});

test("failure logs carry the user id and reason, never the email", async () => {
  const { lines, logger } = memoryLogger();
  await notifyWebSessionsRevoked("8a3c0f62-0000-4000-8000-000000000001", "password_reset", {
    baseUrl: WEB_URL,
    fetchImpl: recorder([500, 502]).impl,
    retryDelayMs: 0,
    logger,
  });
  assert.equal(lines.length, 1);
  assert.deepEqual(
    { ...lines[0].data },
    {
      event: "web_session_revoke_failed",
      reason: "password_reset",
      userId: "8a3c0f62-0000-4000-8000-000000000001",
      cause: "http_502",
      attempts: 2,
      httpStatus: 502,
    },
  );
});

test("an address passed as the user id is refused and never logged or sent", async () => {
  const { calls, impl } = recorder([200]);
  const { lines, logger } = memoryLogger();
  const out = await notifyWebSessionsRevoked("someone@example.test", "deactivated", {
    baseUrl: WEB_URL,
    fetchImpl: impl,
    logger,
  });
  assert.equal(out.status, "failed");
  assert.equal(calls.length, 0);
  assert.equal(lines[0].data.cause, "invalid_user_id");
  assert.ok(!JSON.stringify(lines).includes("example.test"));
});

test("without WEB_INTERNAL_URL nothing is sent: silent outside production", async () => {
  const { calls, impl } = recorder([200]);
  const { lines, logger } = memoryLogger();
  configureWebSessionRevocationForTests({ fetchImpl: impl, logger });
  try {
    await withNodeEnv("test", async () => {
      const out = await notifyWebSessionsRevoked("u-off", "deactivated");
      assert.deepEqual(out, { status: "skipped", cause: "unconfigured" });
    });
    assert.equal(calls.length, 0);
    assert.equal(lines.length, 0);
  } finally {
    configureWebSessionRevocationForTests(null);
  }
});

test("without WEB_INTERNAL_URL in production: no request and exactly one structured warning", async () => {
  const { calls, impl } = recorder([200]);
  const { lines, logger } = memoryLogger();
  configureWebSessionRevocationForTests({ fetchImpl: impl, logger });
  try {
    await withNodeEnv("production", async () => {
      await notifyWebSessionsRevoked("u-prod-1", "deactivated");
      await notifyWebSessionsRevoked("u-prod-2", "role_changed");
    });
    assert.equal(calls.length, 0);
    assert.equal(lines.length, 1, "warns once per process, not per call");
    assert.equal(lines[0].level, "warn");
    assert.equal(lines[0].data.event, "web_session_revoke_unconfigured");
    assert.ok(!("userId" in lines[0].data));
  } finally {
    configureWebSessionRevocationForTests(null);
  }
});

test("production with no internal secret: no request, logged as failed", async () => {
  const { calls, impl } = recorder([200]);
  const { lines, logger } = memoryLogger();
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  const prevKey = process.env.INTERNAL_SERVICE_KEY;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  delete process.env.INTERNAL_SERVICE_KEY;
  try {
    const out = await withNodeEnv("production", () =>
      notifyWebSessionsRevoked("u-nosecret", "deactivated", { baseUrl: WEB_URL, fetchImpl: impl, logger }),
    );
    assert.equal(out.status, "failed");
    assert.equal(calls.length, 0, "an empty secret is never sent");
    assert.equal(lines[0].data.cause, "internal_secret_unconfigured");
  } finally {
    if (prevToken !== undefined) process.env.INTERNAL_SERVICE_TOKEN = prevToken;
    if (prevKey !== undefined) process.env.INTERNAL_SERVICE_KEY = prevKey;
  }
});

test("webRevocationReasonForChange: deactivation, role or tenant change; nothing for cosmetic edits", () => {
  const base = { role: "TEACHER", tenantId: "t1", deactivatedAt: null };
  assert.equal(webRevocationReasonForChange(base, { ...base, deactivatedAt: new Date() }), "deactivated");
  assert.equal(webRevocationReasonForChange(base, { ...base, role: "DISTRICT_ADMIN" }), "role_changed");
  assert.equal(webRevocationReasonForChange(base, { ...base, tenantId: "t2" }), "role_changed");
  assert.equal(webRevocationReasonForChange(base, { ...base }), null);
  assert.equal(webRevocationReasonForChange({ ...base, deactivatedAt: new Date() }, base), null, "reactivation keeps sessions");
  assert.equal(webRevocationReasonForChange(base, undefined), null);
});

// ── Part 2: call sites (real Postgres) ─────────────────────────────────────

const STRONG_PASSWORD = "Rev0ke-Web-Sessi0ns!2026xyz";

function captureWebRevocations() {
  const rec = recorder([200]);
  process.env.WEB_INTERNAL_URL = WEB_URL;
  configureWebSessionRevocationForTests({ fetchImpl: rec.impl });
  return {
    calls: rec.calls,
    bodies: () => rec.calls.map((c) => c.body),
    restore: () => {
      delete process.env.WEB_INTERNAL_URL;
      configureWebSessionRevocationForTests(null);
    },
  };
}

async function seedUser(db: any, role: string, opts: { tenantType?: string } = {}) {
  const { tenants, users } = await import("@aivo/db");
  const tag = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `web-revoke ${tag}`, type: opts.tenantType ?? "B2C_FAMILY" } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `web-revoke-${tag}@example.test`,
      name: `Web Revoke ${role}`,
      role,
      emailVerified: true,
    } as any)
    .returning();
  return { tenant, user };
}

async function authApp() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  return { app, db };
}

async function closeApp(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("password reset completion tells the web app to revoke (password_reset)", { skip: SKIP_DB }, async () => {
  const { app, db } = await authApp();
  const web = captureWebRevocations();
  const realFetch = globalThis.fetch;
  // The breach check calls the network; answer it offline (not breached).
  globalThis.fetch = (async () => new Response("", { status: 404 })) as typeof fetch;
  try {
    const { passwordResetTokens, sessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { user } = await seedUser(db, "PARENT");
    await db.insert(sessions).values({
      userId: user.id,
      refreshToken: crypto.randomBytes(16).toString("hex"),
      expiresAt: new Date(Date.now() + 3_600_000),
    } as any);
    const raw = crypto.randomBytes(32).toString("hex");
    await db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash: crypto.createHash("sha256").update(raw).digest("hex"),
      expiresAt: new Date(Date.now() + 3_600_000),
    } as any);

    const res = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: { token: raw, newPassword: STRONG_PASSWORD },
    });
    assert.equal(res.statusCode, 200, res.body);
    const left = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    assert.equal(left.length, 0, "identity sessions are still revoked");
    assert.deepEqual(web.bodies(), [{ userId: user.id, reason: "password_reset" }]);
    assert.equal(web.calls[0].url, `${WEB_URL}/api/internal/sessions/revoke`);
    assert.equal(web.calls[0].headers["x-service-token"], TEST_SECRET);
  } finally {
    globalThis.fetch = realFetch;
    web.restore();
    await closeApp(app, db);
  }
});

test("revoke-all tells the web app to revoke (sessions_revoked)", { skip: SKIP_DB }, async () => {
  const { app, db } = await authApp();
  const web = captureWebRevocations();
  try {
    const { signJWT } = await import("@aivo/security");
    const { user, tenant } = await seedUser(db, "PARENT");
    const token = await signJWT({ sub: user.id, role: "PARENT", tenantId: tenant.id } as any);
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sessions/revoke-all",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(web.bodies(), [{ userId: user.id, reason: "sessions_revoked" }]);

    // An unauthenticated call changes nothing and notifies nobody.
    const anon = await app.inject({ method: "POST", url: "/api/auth/sessions/revoke-all" });
    assert.equal(anon.statusCode, 401);
    assert.equal(web.calls.length, 1);
  } finally {
    web.restore();
    await closeApp(app, db);
  }
});

test("platform staff deactivation tells the web app to revoke (deactivated)", { skip: SKIP_DB }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerStaffRoutes } = await import("../src/routes/staff.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerStaffRoutes(app);
  await app.ready();
  const web = captureWebRevocations();
  try {
    const { user: admin, tenant } = await seedUser(db, "PLATFORM_ADMIN", { tenantType: "B2B_DISTRICT" });
    const [target] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `web-revoke-support-${crypto.randomBytes(4).toString("hex")}@aivo.test`,
        name: "Support Operator",
        role: "SUPPORT",
      } as any)
      .returning();
    const auth = `Bearer ${await signJWT({ sub: admin.id, role: "PLATFORM_ADMIN", email: admin.email, tenantId: tenant.id } as any)}`;

    const res = await app.inject({
      method: "POST",
      url: `/api/admin/staff/${target.id}/deactivate`,
      headers: { authorization: auth },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(web.bodies(), [{ userId: target.id, reason: "deactivated" }]);

    // Reactivation restores access; it must not revoke anything.
    const react = await app.inject({
      method: "POST",
      url: `/api/admin/staff/${target.id}/reactivate`,
      headers: { authorization: auth },
    });
    assert.equal(react.statusCode, 200, react.body);
    assert.equal(web.calls.length, 1);
  } finally {
    web.restore();
    const { closeDb } = await import("@aivo/db");
    await app.close();
    await closeDb(db);
  }
});

test("SCIM deactivation tells the web app to revoke; a rename does not", { skip: SKIP_DB }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, scimTokens, users } = await import("@aivo/db");
  const { registerScimRoutes } = await import("../src/routes/scim.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerScimRoutes(app);
  await app.ready();
  const web = captureWebRevocations();
  try {
    const { tenant } = await seedUser(db, "DISTRICT_ADMIN", { tenantType: "B2B_DISTRICT" });
    const plain = `scim_${crypto.randomBytes(24).toString("base64url")}`;
    await db.insert(scimTokens).values({
      tenantId: tenant.id,
      tokenHash: crypto.createHash("sha256").update(plain).digest("hex"),
      name: "web-revoke-test",
      prefix: plain.slice(0, 10),
      createdBy: null,
    } as any);
    const [teacher] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `web-revoke-teacher-${crypto.randomBytes(4).toString("hex")}@example.test`,
        name: "Teacher",
        role: "TEACHER",
      } as any)
      .returning();
    const headers = { authorization: `Bearer ${plain}`, "content-type": "application/scim+json" };

    const rename = await app.inject({
      method: "PATCH",
      url: `/scim/v2/Users/${teacher.id}`,
      headers,
      payload: JSON.stringify({ Operations: [{ op: "replace", path: "displayName", value: "Renamed Teacher" }] }),
    });
    assert.equal(rename.statusCode, 200, rename.body);
    assert.equal(web.calls.length, 0, "a rename keeps existing sessions");

    const deactivate = await app.inject({
      method: "PATCH",
      url: `/scim/v2/Users/${teacher.id}`,
      headers,
      payload: JSON.stringify({ Operations: [{ op: "replace", path: "active", value: false }] }),
    });
    assert.equal(deactivate.statusCode, 200, deactivate.body);
    assert.deepEqual(web.bodies(), [{ userId: teacher.id, reason: "deactivated" }]);
  } finally {
    web.restore();
    const { closeDb } = await import("@aivo/db");
    await app.close();
    await closeDb(db);
  }
});

test("additional-role grant and revoke tell the web app to revoke (role_changed)", { skip: SKIP_DB }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerUserRoleRoutes } = await import("../src/routes/user-roles.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerUserRoleRoutes(app);
  await app.ready();
  const web = captureWebRevocations();
  try {
    const { user: admin, tenant } = await seedUser(db, "PLATFORM_ADMIN", { tenantType: "B2B_DISTRICT" });
    const { user: parent } = await seedUser(db, "PARENT");
    const authorization = `Bearer ${await signJWT({ sub: admin.id, role: "PLATFORM_ADMIN", email: admin.email, tenantId: tenant.id } as any)}`;
    const grant = await app.inject({
      method: "POST",
      url: `/api/admin/users/${parent.id}/roles`,
      headers: { authorization, "content-type": "application/json" },
      payload: JSON.stringify({ role: "THERAPIST" }),
    });
    assert.equal(grant.statusCode, 201, grant.body);
    const revoke = await app.inject({
      method: "DELETE",
      url: `/api/admin/users/${parent.id}/roles/THERAPIST`,
      headers: { authorization },
    });
    assert.equal(revoke.statusCode, 200, revoke.body);
    assert.deepEqual(web.bodies(), [
      { userId: parent.id, reason: "role_changed" },
      { userId: parent.id, reason: "role_changed" },
    ]);
  } finally {
    web.restore();
    const { closeDb } = await import("@aivo/db");
    await app.close();
    await closeDb(db);
  }
});
