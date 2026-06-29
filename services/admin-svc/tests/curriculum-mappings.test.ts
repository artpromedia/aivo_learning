/**
 * Curriculum-mapping proxy tests.
 *
 * The jurisdiction routes forward to curriculum-svc's authoring API, but every
 * route is gated by requirePlatformAdmin BEFORE any proxying. The role-gating
 * tests need neither a database nor a running curriculum-svc. A second group
 * (skipped unless DATABASE_URL is set) stands up a stub curriculum-svc and
 * proves the proxy forwards, triggers reload, and writes the admin_audit_log
 * row — mirroring production (CURRICULUM_SVC_URL is bound at import time, so the
 * stub URL is set before the route module loads).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

// ── Role gating (no DB, no upstream) ────────────────────────────────────────

async function bootstrapGate() {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerCurriculumMappingRoutes } = await import("../src/routes/curriculum-mappings");
  const app = Fastify();
  registerCurriculumMappingRoutes(app, undefined);
  await app.ready();
  const parentToken = await signJWT({
    sub: "u_parent",
    role: "PARENT",
    email: "parent@aivo.dev",
    tenantId: "t_demo",
    name: "Parent",
  } as any);
  return { app, parentToken };
}

const ROUTES: Array<{ method: "GET" | "POST" | "PATCH" | "DELETE"; url: string; payload?: unknown }> = [
  { method: "GET", url: "/api/admin-svc/curriculum/jurisdictions" },
  { method: "POST", url: "/api/admin-svc/curriculum/jurisdictions", payload: { id: "x", name: "X" } },
  { method: "PATCH", url: "/api/admin-svc/curriculum/jurisdictions/x", payload: { name: "X" } },
  { method: "DELETE", url: "/api/admin-svc/curriculum/jurisdictions/x" },
  { method: "POST", url: "/api/admin-svc/curriculum/jurisdictions/preview", payload: { country: "US" } },
];

test("curriculum proxy rejects missing token with 401 on every route", async () => {
  const { app } = await bootstrapGate();
  try {
    for (const r of ROUTES) {
      const res = await app.inject({ method: r.method, url: r.url, payload: r.payload as any });
      assert.equal(res.statusCode, 401, `${r.method} ${r.url} should be 401`);
    }
  } finally {
    await app.close();
  }
});

test("curriculum proxy rejects non-platform-admin with 403 on every route", async () => {
  const { app, parentToken } = await bootstrapGate();
  try {
    for (const r of ROUTES) {
      const res = await app.inject({
        method: r.method,
        url: r.url,
        headers: { Authorization: `Bearer ${parentToken}` },
        payload: r.payload as any,
      });
      assert.equal(res.statusCode, 403, `${r.method} ${r.url} should be 403`);
    }
  } finally {
    await app.close();
  }
});

// ── Proxy behaviour against a stub curriculum-svc (DB-backed for the audit) ──

test("create forwards to curriculum-svc, reloads, and audits", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const Fastify = (await import("fastify")).default;

  // Stub curriculum-svc.
  let reloaded = false;
  let lastCreate: any = null;
  const stub = Fastify();
  stub.get("/api/curriculum/admin/districts", async () => ({
    districts: [{ id: "us-ca-x", name: "X USD", state: "CA", country: "US", region: "CA", zipCodes: ["90001"], frameworkCode: "US-CCSS", frameworkName: "Common Core" }],
  }));
  stub.post("/api/curriculum/admin/districts", async (req, reply) => {
    lastCreate = req.body;
    reply.code(201);
    return { status: "ok", kind: "district", id: (req.body as any)?.id };
  });
  stub.post("/api/curriculum/admin/reload", async () => {
    reloaded = true;
    return { status: "reloaded", districts: 1, skills: 0, contentPacks: 0 };
  });
  await stub.listen({ port: 0, host: "127.0.0.1" });
  const addr = stub.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  process.env.CURRICULUM_SVC_URL = `http://127.0.0.1:${port}`;
  process.env.INTERNAL_SERVICE_TOKEN = "aivo-internal-dev-token";

  const { createDb, closeDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerCurriculumMappingRoutes } = await import("../src/routes/curriculum-mappings");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerCurriculumMappingRoutes(app, db);
  await app.ready();

  const adminId = "00000000-0000-0000-0000-0000000000ab";
  const token = await signJWT({ sub: adminId, role: "PLATFORM_ADMIN", email: "admin@aivo.dev", tenantId: null, name: "Admin" } as any);

  try {
    // List proxies through.
    const list = await app.inject({
      method: "GET",
      url: "/api/admin-svc/curriculum/jurisdictions",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().districts[0].id, "us-ca-x");

    // Create forwards + reloads.
    const create = await app.inject({
      method: "POST",
      url: "/api/admin-svc/curriculum/jurisdictions",
      headers: { Authorization: `Bearer ${token}` },
      payload: { id: "us-ca-new", name: "New USD", country: "us", region: "CA", zipCodes: ["90002"] },
    });
    assert.equal(create.statusCode, 201, create.body);
    assert.equal(create.json().reloaded, true);
    assert.equal(reloaded, true);
    assert.equal(lastCreate.id, "us-ca-new");
    assert.equal(lastCreate.country, "US"); // normalised to uppercase

    // Audit row written.
    const { sql } = await import("drizzle-orm");
    const rows: any = await db.execute(
      sql`SELECT action FROM admin_audit_log WHERE action = 'curriculum.jurisdiction.created' AND resource_id = 'us-ca-new'`,
    );
    const audits = Array.isArray(rows) ? rows : rows.rows;
    assert.ok(audits.length >= 1, "curriculum.jurisdiction.created audit present");
  } finally {
    await app.close();
    await stub.close();
    await closeDb(db);
  }
});
