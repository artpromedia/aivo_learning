/**
 * §15 — school + teacher bulk CSV import (DB-backed).
 *
 * Proves: role gating; school upsert (create then idempotent update by name);
 * teacher upsert (create user as TEACHER/SPED_LEAD, idempotent by email) with
 * school assignment by name and unresolved-school reporting. Skipped when
 * DATABASE_URL is unset (mirrors the other admin-svc suites).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerStaffSchoolImportRoutes } = await import("../src/routes/staff-school-import.js");
  const app = Fastify();
  registerStaffSchoolImportRoutes(app, db);
  await app.ready();
  return { app, signJWT };
}

async function seedTenant(db: any): Promise<string> {
  const { tenants } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: `csv-imp-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return t.id as string;
}

test("role gating: 401 missing token, 403 non-admin", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, signJWT } = await bootstrap(db);
  try {
    const miss = await app.inject({ method: "POST", url: "/api/admin-svc/schools/import/run", payload: { csvText: "" } });
    assert.equal(miss.statusCode, 401);
    const parent = await signJWT({ sub: "00000000-0000-0000-0000-0000000000bb", role: "PARENT", email: "p@a.dev", tenantId: "t" } as any);
    const forbid = await app.inject({
      method: "POST",
      url: "/api/admin-svc/teachers/import/run",
      headers: { authorization: `Bearer ${parent}` },
      payload: { csvText: "" },
    });
    assert.equal(forbid.statusCode, 403);
  } finally {
    await app.close();
    await closeDb(db);
  }
});

test("school import: create then idempotent update by name", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, signJWT } = await bootstrap(db);
  try {
    const tenantId = await seedTenant(db);
    const token = await signJWT({ sub: "00000000-0000-0000-0000-0000000000da", role: "DISTRICT_ADMIN", email: "da@a.dev", tenantId } as any);
    const csv = "name,city,state,zip,principal_email\nNorth High,Riverside,CA,92501,p@north.org\nWest Elementary,Lake,CA,92500,p@west.org\n";

    const validate = await app.inject({
      method: "POST",
      url: "/api/admin-svc/schools/import/validate",
      headers: { authorization: `Bearer ${token}` },
      payload: { csvText: csv },
    });
    assert.equal(validate.statusCode, 200, validate.body);
    assert.equal(validate.json().summary.validRows, 2);

    const run = await app.inject({
      method: "POST",
      url: "/api/admin-svc/schools/import/run",
      headers: { authorization: `Bearer ${token}` },
      payload: { csvText: csv },
    });
    assert.equal(run.statusCode, 200, run.body);
    assert.equal(run.json().created, 2);

    // Re-run with one changed field → idempotent update, no duplicates.
    const csv2 = "name,city,state,zip\nNorth High,Riverside,CA,92599\nWest Elementary,Lake,CA,92500\n";
    const run2 = await app.inject({
      method: "POST",
      url: "/api/admin-svc/schools/import/run",
      headers: { authorization: `Bearer ${token}` },
      payload: { csvText: csv2 },
    });
    assert.equal(run2.json().created, 0);
    assert.equal(run2.json().updated, 2);

    const rows: any = await db.execute(sql`SELECT count(*)::int n FROM schools WHERE tenant_id = ${tenantId}`);
    assert.equal((Array.isArray(rows) ? rows : rows.rows)[0].n, 2);
  } finally {
    await app.close();
    await closeDb(db);
  }
});

test("teacher import: create users + school assignment, idempotent, unresolved-school report", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, signJWT } = await bootstrap(db);
  try {
    const tenantId = await seedTenant(db);
    const token = await signJWT({ sub: "00000000-0000-0000-0000-0000000000da", role: "DISTRICT_ADMIN", email: "da@a.dev", tenantId } as any);
    // Seed a school for assignment.
    await app.inject({
      method: "POST",
      url: "/api/admin-svc/schools/import/run",
      headers: { authorization: `Bearer ${token}` },
      payload: { csvText: "name\nNorth High\n" },
    });

    const csv =
      "email,first_name,last_name,role,school_name\n" +
      "amy@x.org,Amy,Ng,teacher,North High\n" +
      "bob@x.org,Bob,Lee,sped_lead,Ghost School\n";
    const run = await app.inject({
      method: "POST",
      url: "/api/admin-svc/teachers/import/run",
      headers: { authorization: `Bearer ${token}` },
      payload: { csvText: csv },
    });
    assert.equal(run.statusCode, 200, run.body);
    const body = run.json();
    assert.equal(body.created, 2);
    assert.equal(body.assigned, 1); // only Amy → North High
    assert.deepEqual(body.unresolvedSchools, ["Ghost School"]);

    // Bob is a SPED_LEAD; Amy a TEACHER.
    const roles: any = await db.execute(
      sql`SELECT email, role FROM users WHERE tenant_id = ${tenantId} AND email IN ('amy@x.org','bob@x.org') ORDER BY email`,
    );
    const rr = Array.isArray(roles) ? roles : roles.rows;
    assert.equal(rr[0].role, "TEACHER");
    assert.equal(rr[1].role, "SPED_LEAD");

    // Re-run → idempotent update (no new users), assignment not duplicated.
    const run2 = await app.inject({
      method: "POST",
      url: "/api/admin-svc/teachers/import/run",
      headers: { authorization: `Bearer ${token}` },
      payload: { csvText: csv },
    });
    assert.equal(run2.json().created, 0);
    assert.equal(run2.json().updated, 2);
    assert.equal(run2.json().assigned, 0); // already assigned

    const cnt: any = await db.execute(
      sql`SELECT count(*)::int n FROM users WHERE tenant_id = ${tenantId} AND email IN ('amy@x.org','bob@x.org')`,
    );
    assert.equal((Array.isArray(cnt) ? cnt : cnt.rows)[0].n, 2);
  } finally {
    await app.close();
    await closeDb(db);
  }
});

test("validate flags missing required columns + bad email", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { app, signJWT } = await bootstrap(db);
  try {
    const token = await signJWT({ sub: "00000000-0000-0000-0000-0000000000da", role: "DISTRICT_ADMIN", email: "da@a.dev", tenantId: await seedTenant(db) } as any);
    // teacher CSV missing last_name column + a bad email row.
    const csv = "email,first_name\nnotanemail,Amy\n";
    const res = await app.inject({
      method: "POST",
      url: "/api/admin-svc/teachers/import/validate",
      headers: { authorization: `Bearer ${token}` },
      payload: { csvText: csv },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.ok(body.missingColumns.includes("last_name"));
    assert.ok(body.issues.some((i: any) => i.code === "email_invalid"));
    assert.equal(body.summary.validRows, 0);
  } finally {
    await app.close();
    await closeDb(db);
  }
});
