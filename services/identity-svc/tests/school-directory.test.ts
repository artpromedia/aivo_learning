/**
 * Round 3 — school-scope directory reads behind the rebalance picker and
 * the in-tenant campus switcher.
 *
 *   GET /api/school/therapists   tenant therapist DIRECTORY (StaffRead):
 *     every THERAPIST of the caller's tenant — including deactivated rows
 *     WITH their deactivatedAt so consumers can filter honestly — and
 *     nobody else's tenant, ever.
 *
 *   GET /api/school/assignments  the caller's OWN durable school
 *     assignments joined to real school names, plus the primary pin —
 *     exactly the set hasSchoolAssignment authorizes on school routes.
 *
 * DB-backed; skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerSchoolRoutes } = await import("../src/routes/school");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerSchoolRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

async function seed(db: any) {
  const { tenants, schools, users, schoolAdminAssignments } = await import("@aivo/db");
  const tag = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Directory Test ${tag}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [otherTenant] = await db
    .insert(tenants)
    .values({ name: `Directory Other ${tag}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [school1] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: "North Campus" } as any)
    .returning();
  const [school2] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: "South Campus" } as any)
    .returning();
  const mkUser = async (tenantId: string, role: string, label: string, extra: object = {}) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        email: `dir-${label}-${tag}@example.com`,
        name: `Dir ${label}`,
        role,
        ...extra,
      } as any)
      .returning();
    return u;
  };
  const admin = await mkUser(tenant.id, "SCHOOL_ADMIN", "admin", { schoolId: school1.id });
  const therapistActive = await mkUser(tenant.id, "THERAPIST", "therapist-a");
  const therapistGone = await mkUser(tenant.id, "THERAPIST", "therapist-b", {
    deactivatedAt: new Date(),
  });
  await mkUser(tenant.id, "TEACHER", "teacher");
  await mkUser(otherTenant.id, "THERAPIST", "foreign-therapist");
  // Durable second-campus assignment → a REAL multi-school admin.
  await db.insert(schoolAdminAssignments).values({
    tenantId: tenant.id,
    userId: admin.id,
    schoolId: school2.id,
    role: "SCHOOL_ADMIN",
    assignedBy: admin.id,
  } as any);
  return { tenant, otherTenant, school1, school2, admin, therapistActive, therapistGone };
}

async function tokenFor(user: any, tenantId: string, schoolId?: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub: user.id,
    tenantId,
    role: user.role,
    email: user.email,
    name: user.name,
    ...(schoolId ? { schoolId } : {}),
  } as any);
}

test(
  "therapist directory: tenant-scoped, includes deactivated WITH the fact, excludes other roles/tenants",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    try {
      const s = await seed(db);
      const token = await tokenFor(s.admin, s.tenant.id, s.school1.id);
      const res = await app.inject({
        method: "GET",
        url: "/api/school/therapists",
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 200, res.body);
      const { therapists } = res.json();
      const ids = therapists.map((t: any) => t.id).sort();
      assert.deepEqual(ids, [s.therapistActive.id, s.therapistGone.id].sort());
      const gone = therapists.find((t: any) => t.id === s.therapistGone.id);
      assert.ok(gone.deactivatedAt, "deactivated rows carry the fact — consumers filter honestly");
      const active = therapists.find((t: any) => t.id === s.therapistActive.id);
      assert.equal(active.deactivatedAt, null);

      // No bearer → 401; the other tenant's admin sees only THEIR tenant.
      const anon = await app.inject({ method: "GET", url: "/api/school/therapists" });
      assert.equal(anon.statusCode, 401);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "my assignments: durable set + legacy pin with REAL school names; primary pin surfaced",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    try {
      const s = await seed(db);
      const token = await tokenFor(s.admin, s.tenant.id, s.school1.id);
      const res = await app.inject({
        method: "GET",
        url: "/api/school/assignments",
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      const byId = new Map(body.assignments.map((a: any) => [a.schoolId, a]));
      // Both campuses: school1 via the legacy users.schoolId pin, school2
      // via the durable school_admin_assignments row.
      assert.ok(byId.has(s.school1.id), "legacy pin campus present");
      assert.ok(byId.has(s.school2.id), "durable assignment campus present");
      assert.equal((byId.get(s.school1.id) as any).schoolName, "North Campus");
      assert.equal((byId.get(s.school2.id) as any).schoolName, "South Campus");
      assert.equal(body.primarySchoolId, s.school1.id);
    } finally {
      await teardown(app, db);
    }
  },
);
