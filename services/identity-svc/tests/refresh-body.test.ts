/**
 * Native (cookieless) refresh-token support tests.
 *
 * Covers the mobile side of POST /api/auth/refresh: the handler must accept
 * `{ refreshToken }` in the JSON body when no cookie is present (React Native
 * has no cookie jar, and the BFF passthrough never forwards Set-Cookie back
 * to the device), while the cookie keeps absolute precedence whenever it IS
 * present. Also covers the issuing side: /api/auth/login only returns the raw
 * refresh token in the body when the request self-identifies with
 * `x-aivo-client: native` — web responses stay cookie-only.
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other
 * identity-svc tests).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import argon2 from "argon2";

const SKIP = !process.env.DATABASE_URL;

function hashRefreshToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth");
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

type Seed = { tenantId: string; userId: string; email: string; password: string };

/** A plain PARENT (no MFA, public login surface) in a fresh B2C tenant. */
async function seedUser(db: any): Promise<Seed> {
  const { tenants, users } = await import("@aivo/db");
  const password = "Str0ng-Passw0rd!42xz";
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Refresh Test ${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      type: "B2C_FAMILY",
    } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      email: `refresh+${crypto.randomBytes(4).toString("hex")}@example.com`,
      name: "Refresh Tester",
      role: "PARENT",
      passwordHash: await argon2.hash(password),
      passwordChangedAt: new Date(),
    } as any)
    .returning();
  return { tenantId: tenant.id, userId: user.id, email: user.email, password };
}

/** Insert a sessions row directly (bypassing login) with a known raw token. */
async function seedSession(db: any, userId: string, expiresAt: Date): Promise<string> {
  const { sessions } = await import("@aivo/db");
  const raw = crypto.randomUUID();
  await db.insert(sessions).values({
    userId,
    refreshToken: hashRefreshToken(raw),
    expiresAt,
  });
  return raw;
}

async function cleanup(db: any, seed: Seed) {
  const { tenants, users, sessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.delete(sessions).where(eq(sessions.userId, seed.userId));
  await db.delete(users).where(eq(users.id, seed.userId));
  await db.delete(tenants).where(eq(tenants.id, seed.tenantId));
}

test(
  "login: `x-aivo-client: native` returns the refresh token in the body (and it works for a body refresh)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedUser(db);
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        headers: { "x-aivo-client": "native" },
        payload: { email: seed.email, password: seed.password },
      });
      assert.equal(login.statusCode, 200);
      const body = login.json() as any;
      assert.ok(typeof body.accessToken === "string" && body.accessToken.length > 0);
      // Native marker present → the raw refresh token rides in the body...
      assert.ok(typeof body.refreshToken === "string" && body.refreshToken.length > 0);
      // ...while the cookie is still set (server behavior is additive only).
      assert.ok(String(login.headers["set-cookie"] ?? "").includes("refreshToken="));

      // The body token then drives a cookieless refresh (no cookie header at all).
      const refresh = await app.inject({
        method: "POST",
        url: "/api/auth/refresh",
        payload: { refreshToken: body.refreshToken },
      });
      assert.equal(refresh.statusCode, 200);
      const refreshed = refresh.json() as any;
      assert.ok(typeof refreshed.accessToken === "string" && refreshed.accessToken.length > 0);
      // No rotation today: the handler re-uses the session row, so the
      // response must NOT invent a new refresh token.
      assert.equal(refreshed.refreshToken, undefined);
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test(
  "login: without the native header the response is cookie-only (no refreshToken field)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedUser(db);
    try {
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: seed.email, password: seed.password },
      });
      assert.equal(login.statusCode, 200);
      const body = login.json() as any;
      assert.ok(typeof body.accessToken === "string" && body.accessToken.length > 0);
      // Web contract unchanged: the raw refresh token never appears in the body.
      assert.ok(!("refreshToken" in body), "web login body must not leak the refresh token");
      assert.ok(String(login.headers["set-cookie"] ?? "").includes("refreshToken="));
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test("refresh: a valid body token mints a fresh access token", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedUser(db);
  try {
    const raw = await seedSession(db, seed.userId, new Date(Date.now() + 60 * 60 * 1000));
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: raw },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as any;
    assert.ok(typeof body.accessToken === "string" && body.accessToken.length > 0);
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

test("refresh: an unknown body token is rejected with 401", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: crypto.randomUUID() },
    });
    assert.equal(res.statusCode, 401);
  } finally {
    await teardown(app, db);
  }
});

test("refresh: an expired session presented via body is rejected with 401", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const seed = await seedUser(db);
  try {
    const raw = await seedSession(db, seed.userId, new Date(Date.now() - 1000));
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: raw },
    });
    assert.equal(res.statusCode, 401);
  } finally {
    await cleanup(db, seed);
    await teardown(app, db);
  }
});

test(
  "refresh: the cookie wins — a body token is IGNORED whenever a cookie is present",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const seed = await seedUser(db);
    try {
      const raw = await seedSession(db, seed.userId, new Date(Date.now() + 60 * 60 * 1000));
      // A garbage cookie + a perfectly valid body token must FAIL: were the
      // body consulted when a cookie is present, a crafted request body could
      // override a browser's own session.
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/refresh",
        cookies: { refreshToken: crypto.randomUUID() },
        payload: { refreshToken: raw },
      });
      assert.equal(res.statusCode, 401);
      // And the plain cookie path still works exactly as before.
      const viaCookie = await app.inject({
        method: "POST",
        url: "/api/auth/refresh",
        cookies: { refreshToken: raw },
      });
      assert.equal(viaCookie.statusCode, 200);
      assert.ok(typeof (viaCookie.json() as any).accessToken === "string");
    } finally {
      await cleanup(db, seed);
      await teardown(app, db);
    }
  },
);

test(
  "refresh: a LEARNER session re-mints WITH the learnerId claim (and fails closed without a learner row)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenants, users, learners, sessions } = await import("@aivo/db");
    const crypto2 = crypto;
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `Learner Refresh ${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        email: `p-${crypto2.randomBytes(4).toString("hex")}@test.aivo.local`,
        name: "Parent",
        role: "PARENT",
        tenantId: tenant.id,
        passwordHash: await argon2.hash("x"),
        emailVerifiedAt: new Date(),
      } as any)
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({
        email: `l-${crypto2.randomBytes(4).toString("hex")}@test.aivo.local`,
        name: "Kid",
        role: "LEARNER",
        tenantId: tenant.id,
        passwordHash: await argon2.hash("x"),
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, parentId: parent.id, userId: learnerUser.id, name: "Kid T" } as any)
      .returning();
    const raw = crypto2.randomUUID();
    await db.insert(sessions).values({
      userId: learnerUser.id,
      refreshToken: hashRefreshToken(raw),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    } as any);
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/auth/refresh",
        payload: { refreshToken: raw },
      });
      assert.equal(res.statusCode, 200);
      const accessToken = (res.json() as any).accessToken as string;
      // The claim pin-login's original token carried must survive refresh —
      // learner-scoped endpoints key on it.
      const claims = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
      assert.equal(claims.learnerId, learner.id);
      assert.equal(claims.role, "LEARNER");

      // Fail closed: a LEARNER user whose learner row is gone must NOT get a
      // claimless token that half-works.
      const { eq } = await import("drizzle-orm");
      await db.delete(learners).where(eq(learners.id, learner.id));
      const res2 = await app.inject({
        method: "POST",
        url: "/api/auth/refresh",
        payload: { refreshToken: raw },
      });
      assert.equal(res2.statusCode, 401);
    } finally {
      const { eq } = await import("drizzle-orm");
      await db.delete(sessions).where(eq(sessions.userId, learnerUser.id));
      await db.delete(learners).where(eq(learners.userId, learnerUser.id)).catch?.(() => {});
      await db.delete(users).where(eq(users.id, learnerUser.id));
      await db.delete(users).where(eq(users.id, parent.id));
      await db.delete(tenants).where(eq(tenants.id, tenant.id));
      await teardown(app, db);
    }
  },
);
