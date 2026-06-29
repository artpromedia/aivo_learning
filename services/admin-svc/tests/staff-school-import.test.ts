/**
 * §15 — school + teacher bulk CSV import (DB-backed).
 *
 * Schools: idempotent upsert by name. Teachers: NEW teachers get a token-hashed
 * invite (the canonical district_admin_invites + accept-invite flow — account +
 * school assignment created on accept) with the teacher-invite email
 * auto-enqueued; EXISTING accounts are updated in place. Re-running is idempotent
 * (a pending invite is not duplicated).
 *
 * COMMS_SVC_URL is read at module load, so the comms stub is started and env set
 * before the route module is imported (shared cached setup). Skipped when
 * DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof build>> | null = null;
const invites: Array<{ to: string; inviteUrl: string; schoolName?: string }> = [];

async function build() {
  const Fastify = (await import("fastify")).default;
  // Comms stub for teacher-invite — capture every email enqueue.
  const comms = Fastify();
  comms.post("/api/comms/internal/teacher-invite", async (req) => {
    invites.push(req.body as any);
    return { ok: true };
  });
  await comms.listen({ port: 0, host: "127.0.0.1" });
  process.env.COMMS_SVC_URL = `http://127.0.0.1:${(comms.server.address() as any).port}`;
  process.env.INTERNAL_SERVICE_KEY = "test-internal-key";

  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerStaffSchoolImportRoutes } = await import("../src/routes/staff-school-import.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerStaffSchoolImportRoutes(app, db);
  await app.ready();

  // A real admin user — district_admin_invites.invited_by FKs users.id.
  const { users } = await import("@aivo/db");
  const [admin] = await db
    .insert(users)
    .values({ name: "CSV Admin", role: "PLATFORM_ADMIN", email: `csv-admin-${Date.now()}@aivo.dev` } as any)
    .returning();
  return { app, db, comms, adminId: admin.id as string, signJWT };
}

async function setup() {
  if (!cached) cached = await build();
  return cached;
}

async function seedTenant(db: any): Promise<string> {
  const { tenants } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: `csv-imp-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return t.id as string;
}

async function token(role: string, tenantId: string): Promise<string> {
  const { signJWT, adminId } = await setup().then(async (s) => ({ signJWT: s.signJWT, adminId: s.adminId }));
  return signJWT({ sub: adminId, role, email: "csv-admin@aivo.dev", tenantId } as any);
}

test("role gating: 401 missing token, 403 non-admin", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app } = await setup();
  const miss = await app.inject({ method: "POST", url: "/api/admin-svc/schools/import/run", payload: { csvText: "" } });
  assert.equal(miss.statusCode, 401);
  const parent = await token("PARENT", "t");
  const forbid = await app.inject({
    method: "POST",
    url: "/api/admin-svc/teachers/import/run",
    headers: { authorization: `Bearer ${parent}` },
    payload: { csvText: "" },
  });
  assert.equal(forbid.statusCode, 403);
});

test("school import: create then idempotent update by name", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { sql } = await import("drizzle-orm");
  const tenantId = await seedTenant(db);
  const auth = `Bearer ${await token("DISTRICT_ADMIN", tenantId)}`;
  const csv = "name,city,state,zip,principal_email\nNorth High,Riverside,CA,92501,p@north.org\nWest Elementary,Lake,CA,92500,p@west.org\n";

  const validate = await app.inject({ method: "POST", url: "/api/admin-svc/schools/import/validate", headers: { authorization: auth }, payload: { csvText: csv } });
  assert.equal(validate.statusCode, 200, validate.body);
  assert.equal(validate.json().summary.validRows, 2);

  const run = await app.inject({ method: "POST", url: "/api/admin-svc/schools/import/run", headers: { authorization: auth }, payload: { csvText: csv } });
  assert.equal(run.statusCode, 200, run.body);
  assert.equal(run.json().created, 2);

  const csv2 = "name,city,state,zip\nNorth High,Riverside,CA,92599\nWest Elementary,Lake,CA,92500\n";
  const run2 = await app.inject({ method: "POST", url: "/api/admin-svc/schools/import/run", headers: { authorization: auth }, payload: { csvText: csv2 } });
  assert.equal(run2.json().created, 0);
  assert.equal(run2.json().updated, 2);

  const rows: any = await db.execute(sql`SELECT count(*)::int n FROM schools WHERE tenant_id = ${tenantId}`);
  assert.equal((Array.isArray(rows) ? rows : rows.rows)[0].n, 2);
});

test("teacher import: invites new teachers (+email), updates existing, idempotent", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { sql } = await import("drizzle-orm");
  const { users } = await import("@aivo/db");
  const tenantId = await seedTenant(db);
  const auth = `Bearer ${await token("DISTRICT_ADMIN", tenantId)}`;
  invites.length = 0;

  // Seed a school + a pre-existing teacher (amy) to exercise the update path.
  await app.inject({ method: "POST", url: "/api/admin-svc/schools/import/run", headers: { authorization: auth }, payload: { csvText: "name\nNorth High\n" } });
  await db.insert(users).values({ tenantId, email: "amy@x.org", name: "Old Amy", role: "TEACHER" } as any);

  const csv =
    "email,first_name,last_name,role,school_name\n" +
    "amy@x.org,Amy,Ng,teacher,North High\n" + // existing → update + assign
    "bob@x.org,Bob,Lee,sped_lead,North High\n" + // new → invite (SPED_LEAD)
    "carol@x.org,Carol,Vu,teacher,Ghost School\n"; // new → invite, unresolved school
  const run = await app.inject({ method: "POST", url: "/api/admin-svc/teachers/import/run", headers: { authorization: auth }, payload: { csvText: csv } });
  assert.equal(run.statusCode, 200, run.body);
  const body = run.json();
  assert.equal(body.invited, 2); // bob + carol
  assert.equal(body.updated, 1); // amy
  assert.equal(body.assigned, 1); // amy → North High
  assert.equal(body.emailsSent, 2); // both invite emails enqueued
  assert.deepEqual(body.unresolvedSchools, ["Ghost School"]);

  // Two invite emails captured by the comms stub, addressed to the new teachers.
  const invitedEmails = invites.map((i) => i.to).sort();
  assert.deepEqual(invitedEmails, ["bob@x.org", "carol@x.org"]);
  assert.ok(invites.every((i) => i.inviteUrl.includes("/accept-invite?token=")));

  // Invite rows persisted with the mapped role + resolved school.
  const inv: any = await db.execute(
    sql`SELECT email, role, school_id FROM district_admin_invites WHERE tenant_id = ${tenantId} ORDER BY email`,
  );
  const ir = Array.isArray(inv) ? inv : inv.rows;
  assert.equal(ir.length, 2);
  assert.equal(ir[0].email, "bob@x.org");
  assert.equal(ir[0].role, "SPED_LEAD");
  assert.ok(ir[0].school_id); // bob → North High resolved
  assert.equal(ir[1].email, "carol@x.org");
  assert.equal(ir[1].school_id, null); // carol → unresolved school

  // No user rows were pre-created for the invited teachers (created on accept).
  const u: any = await db.execute(
    sql`SELECT count(*)::int n FROM users WHERE tenant_id = ${tenantId} AND email IN ('bob@x.org','carol@x.org')`,
  );
  assert.equal((Array.isArray(u) ? u : u.rows)[0].n, 0);

  // Re-run → idempotent: amy updated again, bob/carol already pending (no dup).
  invites.length = 0;
  const run2 = await app.inject({ method: "POST", url: "/api/admin-svc/teachers/import/run", headers: { authorization: auth }, payload: { csvText: csv } });
  const b2 = run2.json();
  assert.equal(b2.invited, 0);
  assert.equal(b2.alreadyInvited, 2);
  assert.equal(b2.updated, 1);
  assert.equal(invites.length, 0); // no duplicate emails

  const inv2: any = await db.execute(sql`SELECT count(*)::int n FROM district_admin_invites WHERE tenant_id = ${tenantId}`);
  assert.equal((Array.isArray(inv2) ? inv2 : inv2.rows)[0].n, 2);
});

test("validate flags missing required columns + bad email", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const auth = `Bearer ${await token("DISTRICT_ADMIN", await seedTenant(db))}`;
  const csv = "email,first_name\nnotanemail,Amy\n";
  const res = await app.inject({ method: "POST", url: "/api/admin-svc/teachers/import/validate", headers: { authorization: auth }, payload: { csvText: csv } });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(body.missingColumns.includes("last_name"));
  assert.ok(body.issues.some((i: any) => i.code === "email_invalid"));
  assert.equal(body.summary.validRows, 0);
});

test.after(async () => {
  if (cached) {
    const { closeDb } = await import("@aivo/db");
    await cached.app.close();
    await cached.comms.close();
    await closeDb(cached.db);
  }
});
