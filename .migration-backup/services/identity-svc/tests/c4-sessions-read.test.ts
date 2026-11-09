/**
 * Redesign addendum C4 (workstream WS1): the platform console's settings
 * "Sessions" tab reads identity-svc GET /api/auth/sessions. A read failure
 * must answer 503 temporarily_unavailable — never `sessions: []`, which
 * reads as "signed out everywhere" — and a successful read carries readAt.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const SKIP = !process.env.DATABASE_URL;
const FIXTURE_DIR = process.env.WS1_FIXTURE_DIR;

function capture(name: string, res: { statusCode: number; json: () => unknown }) {
  if (!FIXTURE_DIR) return;
  mkdirSync(FIXTURE_DIR, { recursive: true });
  writeFileSync(
    path.join(FIXTURE_DIR, `${name}.json`),
    JSON.stringify({ status: res.statusCode, body: res.json() }, null, 2) + "\n",
  );
}

test("GET /api/auth/sessions: readAt on success, typed 503 on read failure", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb, closeDb, tenants, users, sessions } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerAuthRoutes } = await import("../src/routes/auth");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await app.ready();
  try {
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `c4-sessions-${crypto.randomBytes(4).toString("hex")}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: `c4-sessions+${crypto.randomBytes(4).toString("hex")}@example.com`,
        name: "Session Reader",
        role: "PARENT",
      } as any)
      .returning();
    await db.insert(sessions).values({
      userId: user.id,
      refreshToken: crypto.randomBytes(16).toString("hex"),
      expiresAt: new Date(Date.now() + 3_600_000),
    } as any);
    const token = await signJWT({ sub: user.id, role: "PARENT", tenantId: tenant.id } as any);
    const headers = { authorization: `Bearer ${token}` };

    const ok = await app.inject({ method: "GET", url: "/api/auth/sessions", headers });
    assert.equal(ok.statusCode, 200, ok.body);
    const body = ok.json() as any;
    assert.equal(body.sessions.length, 1);
    assert.ok(!Number.isNaN(Date.parse(body.readAt)), "readAt is ISO");
    capture("identity-sessions.200", ok);

    // The route resolves app.db per request: swap in a handle whose queries throw.
    (app as any).db = new Proxy({}, { get: () => () => { throw new Error("db down"); } });
    const down = await app.inject({ method: "GET", url: "/api/auth/sessions", headers });
    assert.equal(down.statusCode, 503, down.body);
    assert.deepEqual(down.json(), {
      error: "temporarily_unavailable",
      code: "temporarily_unavailable",
      retryable: true,
      source: "sessions",
    });
    capture("identity-sessions.503", down);
  } finally {
    (app as any).db = db;
    await app.close();
    await closeDb(db);
  }
});
