/**
 * PATCH /api/admin-svc/tenants/:id — organization profile edit.
 *
 * Proves: rename updates the row + writes the tenant.updated audit; missing
 * bearer 401; a role without tenant:write 403; unknown tenant 404; empty/invalid
 * payloads 400. DB-backed; skipped when DATABASE_URL is unset (mirrors the other
 * admin-svc suites).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerPlatformRoutes } = await import("../src/routes/platform.js");
  const app = Fastify();
  registerPlatformRoutes(app, db);
  await app.ready();
  const admin = await signJWT({ sub: "00000000-0000-0000-0000-0000000000ad", role: "PLATFORM_ADMIN", email: "admin@aivo.dev" } as any);
  const support = await signJWT({ sub: "00000000-0000-0000-0000-0000000000ae", role: "SUPPORT", email: "support@aivo.dev" } as any);
  return { app, admin: `Bearer ${admin}`, support: `Bearer ${support}` };
}

async function seedTenant(db: any): Promise<string> {
  const { tenants } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: `Org ${Date.now()}-${Math.random().toString(16).slice(2, 8)}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return t.id as string;
}

test("rename updates the tenant and writes a tenant.updated audit", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, admin } = await bootstrap(db);
  try {
    const { sql } = await import("drizzle-orm");
    const id = await seedTenant(db);
    const res = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/tenants/${id}`,
      headers: { authorization: admin },
      payload: { name: "Renamed Org" },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().tenant.name, "Renamed Org");

    const rows: any = await db.execute(sql`SELECT name FROM tenants WHERE id = ${id}`);
    const row = (Array.isArray(rows) ? rows : rows.rows)[0];
    assert.equal(row.name, "Renamed Org");

    const audits: any = await db.execute(
      sql`SELECT action FROM admin_audit_log WHERE action = 'tenant.updated' AND resource_id = ${id}`,
    );
    assert.ok((Array.isArray(audits) ? audits : audits.rows).length >= 1, "tenant.updated audit present");
  } finally {
    await app.close();
    await closeDb(db);
  }
});

test("401 missing bearer; 403 without tenant:write; 404 unknown; 400 empty", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, admin, support } = await bootstrap(db);
  try {
    const id = await seedTenant(db);

    const missing = await app.inject({ method: "PATCH", url: `/api/admin-svc/tenants/${id}`, payload: { name: "X" } });
    assert.equal(missing.statusCode, 401);

    const forbidden = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/tenants/${id}`,
      headers: { authorization: support },
      payload: { name: "X" },
    });
    assert.equal(forbidden.statusCode, 403);

    const notFound = await app.inject({
      method: "PATCH",
      url: "/api/admin-svc/tenants/00000000-0000-0000-0000-0000000000ff",
      headers: { authorization: admin },
      payload: { name: "X" },
    });
    assert.equal(notFound.statusCode, 404);

    const empty = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/tenants/${id}`,
      headers: { authorization: admin },
      payload: {},
    });
    assert.equal(empty.statusCode, 400);

    const tooShort = await app.inject({
      method: "PATCH",
      url: `/api/admin-svc/tenants/${id}`,
      headers: { authorization: admin },
      payload: { name: "a" },
    });
    assert.equal(tooShort.statusCode, 400);
  } finally {
    await app.close();
    await closeDb(db);
  }
});
