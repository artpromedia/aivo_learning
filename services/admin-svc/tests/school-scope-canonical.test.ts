/**
 * Canonical multi-campus school scope — route-level matrix (school-scope
 * canonicalization, docs/school-scope-canonicalization.md).
 *
 * A REAL district tenant with TWO schools records (every id a distinct
 * UUID — never the tenant id), durable school_admin_assignments, and the
 * school-overview + classroom routes behind the enterprise namespace wall,
 * exactly as index.ts wires them. Pins:
 *
 *   POSITIVE
 *   - district admin reads BOTH campuses of their own tenant;
 *   - a single-school admin reads their assigned campus;
 *   - a multi-school admin switches between assigned campuses;
 *   - a SPED lead reads their authorized campus;
 *   - an impersonation token (customer role + tenant + impersonatedBy)
 *     passes the same gates and the sensitive-read audit attributes the
 *     OPERATOR with the subject on-behalf-of;
 *   - a legacy-alias id (school_tenant_aliases) resolves to the canonical
 *     campus;
 *   - the overview's learner count is CAMPUS-scoped, not tenant-wide.
 *
 *   NEGATIVE (fails closed, structured codes)
 *   - school admin → unassigned campus of the SAME tenant → school_not_assigned;
 *   - school admin → another tenant's school → school_not_in_tenant;
 *   - district admin → another tenant's school → school_not_in_tenant;
 *   - revoked assignment + stale token → assignment_revoked;
 *   - unknown role → 403; missing tenant claim → 403 tenant_claim_required
 *     (the owner route policy refuses it before the scope resolver runs);
 *   - the OLD equality (token tenant id used AS the path school id) no
 *     longer authorizes anything.
 *
 * DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    users,
    tenants,
    schools,
    schoolTenantAliases,
    schoolAdminAssignments,
    learners,
    adminAuditLog,
  } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolOverviewRoutes } = await import("../src/routes/school-overview");
  const { registerClassroomRoutes } = await import("../src/routes/classrooms");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const { InMemoryClassroomStore } = await import("../src/stores/classroom-store");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  const classroomStore = new InMemoryClassroomStore();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerSchoolOverviewRoutes(ent, db);
    registerClassroomRoutes(ent, db, classroomStore);
  });
  await app.ready();

  const stamp = Date.now();
  // The organization — a DISTRICT tenant, never addressed as a school.
  const [district] = await db
    .insert(tenants)
    .values({ name: `Canonical District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [otherDistrict] = await db
    .insert(tenants)
    .values({ name: `Other District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  // Two REAL campuses of the district + one foreign school.
  const [campusA] = await db
    .insert(schools)
    .values({ tenantId: district.id, name: `Campus A ${stamp}` } as any)
    .returning();
  const [campusB] = await db
    .insert(schools)
    .values({ tenantId: district.id, name: `Campus B ${stamp}` } as any)
    .returning();
  const [foreignSchool] = await db
    .insert(schools)
    .values({ tenantId: otherDistrict.id, name: `Foreign ${stamp}` } as any)
    .returning();
  assert.notEqual(campusA.id, district.id);
  assert.notEqual(campusB.id, district.id);

  const mkUser = async (role: string, tag: string, schoolId?: string) => {
    const [u] = await db
      .insert(users)
      .values({
        email: `${tag}-${stamp}@aivo.dev`,
        name: tag,
        role,
        tenantId: district.id,
        ...(schoolId ? { schoolId } : {}),
        passwordHash:
          "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      } as any)
      .returning();
    return u;
  };

  const districtAdmin = await mkUser("DISTRICT_ADMIN", "canon-district-admin");
  const singleAdmin = await mkUser("SCHOOL_ADMIN", "canon-single-admin", campusA.id);
  const multiAdmin = await mkUser("SCHOOL_ADMIN", "canon-multi-admin", campusA.id);
  const spedLead = await mkUser("SPED_LEAD", "canon-sped-lead", campusA.id);
  const revokedAdmin = await mkUser("SCHOOL_ADMIN", "canon-revoked-admin");

  // Durable assignments — the authority the routes re-verify.
  await db.insert(schoolAdminAssignments).values([
    { tenantId: district.id, userId: singleAdmin.id, schoolId: campusA.id, role: "SCHOOL_ADMIN" },
    { tenantId: district.id, userId: multiAdmin.id, schoolId: campusA.id, role: "SCHOOL_ADMIN" },
    { tenantId: district.id, userId: multiAdmin.id, schoolId: campusB.id, role: "SCHOOL_ADMIN" },
    { tenantId: district.id, userId: spedLead.id, schoolId: campusA.id, role: "SPED_LEAD" },
    {
      tenantId: district.id,
      userId: revokedAdmin.id,
      schoolId: campusB.id,
      role: "SCHOOL_ADMIN",
      removedAt: new Date(),
    },
  ] as any);

  // Campus-scoped learners: 2 in campus A, 1 in campus B — the overview
  // must count PER CAMPUS, never tenant-wide.
  const mkLearner = async (name: string, schoolId: string) => {
    const parent = await mkUser("PARENT", `${name}-parent`);
    const learnerUser = await mkUser("LEARNER", `${name}-user`);
    const [row] = await db
      .insert(learners)
      .values({
        tenantId: district.id,
        userId: learnerUser.id,
        parentId: parent.id,
        schoolId,
        name,
      } as any)
      .returning();
    return row;
  };
  await mkLearner(`canon-a1-${stamp}`, campusA.id);
  await mkLearner(`canon-a2-${stamp}`, campusA.id);
  await mkLearner(`canon-b1-${stamp}`, campusB.id);

  const token = (u: { id: string; email: string | null }, role: string, extra: Record<string, unknown> = {}) =>
    signJWT({ sub: u.id, role, email: u.email ?? "", tenantId: district.id, ...extra } as any);

  return {
    app,
    db,
    tenants: { district, otherDistrict },
    schools: { campusA, campusB, foreignSchool },
    actors: { districtAdmin, singleAdmin, multiAdmin, spedLead, revokedAdmin },
    tables: { schoolTenantAliases, adminAuditLog },
    token,
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("district admin reads BOTH campuses of their tenant; learner counts are campus-scoped", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const t = await ctx.token(ctx.actors.districtAdmin, "DISTRICT_ADMIN");
    const a = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusA.id}/overview`,
      headers: { Authorization: `Bearer ${t}` },
    });
    assert.equal(a.statusCode, 200, a.body);
    const bodyA = a.json() as {
      schoolId: string;
      schoolName: string | null;
      counts: { learners: number };
      sources: Record<string, { state: string }>;
    };
    assert.equal(bodyA.schoolId, ctx.schools.campusA.id);
    assert.equal(bodyA.counts.learners, 2, JSON.stringify(bodyA.counts));
    // The multi-campus audit narrowing (details ->> 'schoolId') must be a
    // WORKING query — empty is honest, unavailable means it broke.
    assert.notEqual(
      bodyA.sources.auditActivity?.state,
      "unavailable",
      JSON.stringify(bodyA.sources.auditActivity),
    );

    const b = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusB.id}/overview`,
      headers: { Authorization: `Bearer ${t}` },
    });
    assert.equal(b.statusCode, 200, b.body);
    assert.equal((b.json() as any).counts.learners, 1);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("single-school admin reads their assigned campus; multi-school admin switches", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const single = await ctx.token(ctx.actors.singleAdmin, "SCHOOL_ADMIN", {
      schoolId: ctx.schools.campusA.id,
    });
    const res = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusA.id}/overview`,
      headers: { Authorization: `Bearer ${single}` },
    });
    assert.equal(res.statusCode, 200, res.body);

    const multi = await ctx.token(ctx.actors.multiAdmin, "SCHOOL_ADMIN", {
      schoolId: ctx.schools.campusA.id,
      availableSchoolIds: [ctx.schools.campusA.id, ctx.schools.campusB.id],
    });
    for (const campus of [ctx.schools.campusA, ctx.schools.campusB]) {
      const r = await ctx.app.inject({
        method: "GET",
        url: `/admin/schools/${campus.id}/overview`,
        headers: { Authorization: `Bearer ${multi}` },
      });
      assert.equal(r.statusCode, 200, `campus ${campus.id}: ${r.body}`);
      assert.equal((r.json() as any).schoolId, campus.id);
    }
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("SPED lead reads their authorized campus only", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const t = await ctx.token(ctx.actors.spedLead, "SPED_LEAD", {
      schoolId: ctx.schools.campusA.id,
    });
    const ok = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusA.id}/overview`,
      headers: { Authorization: `Bearer ${t}` },
    });
    assert.equal(ok.statusCode, 200, ok.body);
    const denied = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusB.id}/overview`,
      headers: { Authorization: `Bearer ${t}` },
    });
    assert.equal(denied.statusCode, 403, denied.body);
    assert.equal((denied.json() as any).error, "school_not_assigned");
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("impersonation token passes the gates and audits operator attribution", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { desc, eq, and } = await import("drizzle-orm");
  try {
    const operatorId = "eeee0000-1111-4222-8333-00000000ee01";
    const t = await ctx.token(ctx.actors.singleAdmin, "SCHOOL_ADMIN", {
      schoolId: ctx.schools.campusA.id,
      impersonatedBy: operatorId,
    });
    const res = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusA.id}/overview`,
      headers: { Authorization: `Bearer ${t}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    // The sensitive-read audit row names the OPERATOR as actor and the
    // customer subject as on-behalf-of (impersonation attribution survives
    // canonicalization).
    const [row] = await ctx.db
      .select({
        actorId: ctx.tables.adminAuditLog.actorId,
        onBehalfOfId: ctx.tables.adminAuditLog.onBehalfOfId,
      })
      .from(ctx.tables.adminAuditLog)
      .where(
        and(
          eq(ctx.tables.adminAuditLog.tenantId, ctx.tenants.district.id),
          eq(ctx.tables.adminAuditLog.action, "school_sped_overview_view"),
        ),
      )
      .orderBy(desc(ctx.tables.adminAuditLog.seq))
      .limit(1);
    assert.ok(row, "sensitive-read audit row exists");
    assert.equal(row.actorId, operatorId);
    assert.equal(row.onBehalfOfId, ctx.actors.singleAdmin.id);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("legacy alias id resolves to the canonical campus", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    // Simulate a migrated single-school tenant: a legacy tenant whose id
    // used to double as the school id, mapped to a canonical schools row.
    const { tenants: tenantsTable, schools: schoolsTable } = await import("@aivo/db");
    const [legacyTenant] = await ctx.db
      .insert(tenantsTable)
      .values({ name: `Legacy Aliased ${Date.now()}`, type: "B2B_SCHOOL" } as any)
      .returning();
    const [canonical] = await ctx.db
      .insert(schoolsTable)
      .values({ tenantId: legacyTenant.id, name: "Legacy Canonical Campus" } as any)
      .returning();
    await ctx.db.insert(ctx.tables.schoolTenantAliases).values({
      legacyTenantId: legacyTenant.id,
      schoolId: canonical.id,
      tenantId: legacyTenant.id,
      createdSchool: true,
    } as any);
    const { users: usersTable } = await import("@aivo/db");
    const [legacyAdmin] = await ctx.db
      .insert(usersTable)
      .values({
        email: `legacy-alias-admin-${Date.now()}@aivo.dev`,
        name: "Legacy Admin",
        role: "SCHOOL_ADMIN",
        tenantId: legacyTenant.id,
        passwordHash:
          "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      } as any)
      .returning();
    const { signJWT } = await import("@aivo/security");
    const t = await signJWT({
      sub: legacyAdmin.id,
      role: "SCHOOL_ADMIN",
      email: legacyAdmin.email,
      tenantId: legacyTenant.id,
    } as any);
    // Request by the LEGACY id — the response answers with the CANONICAL id.
    const res = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${legacyTenant.id}/overview`,
      headers: { Authorization: `Bearer ${t}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as { schoolId: string; schoolName: string | null };
    assert.equal(body.schoolId, canonical.id);
    assert.equal(body.schoolName, "Legacy Canonical Campus");
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("negative matrix: unassigned campus, cross-tenant, revoked, unknown role, missing tenant, old equality", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    // School admin → unassigned campus of the SAME tenant.
    const single = await ctx.token(ctx.actors.singleAdmin, "SCHOOL_ADMIN", {
      schoolId: ctx.schools.campusA.id,
    });
    const unassigned = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusB.id}/overview`,
      headers: { Authorization: `Bearer ${single}` },
    });
    assert.equal(unassigned.statusCode, 403, unassigned.body);
    assert.equal((unassigned.json() as any).error, "school_not_assigned");

    // School admin → another tenant's school.
    const foreign = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.foreignSchool.id}/overview`,
      headers: { Authorization: `Bearer ${single}` },
    });
    assert.equal(foreign.statusCode, 403, foreign.body);
    assert.equal((foreign.json() as any).error, "school_not_in_tenant");

    // District admin → another tenant's school.
    const districtToken = await ctx.token(ctx.actors.districtAdmin, "DISTRICT_ADMIN");
    const districtForeign = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.foreignSchool.id}/overview`,
      headers: { Authorization: `Bearer ${districtToken}` },
    });
    assert.equal(districtForeign.statusCode, 403, districtForeign.body);
    assert.equal((districtForeign.json() as any).error, "school_not_in_tenant");

    // Revoked assignment with an old token still naming the school.
    const revoked = await ctx.token(ctx.actors.revokedAdmin, "SCHOOL_ADMIN", {
      schoolId: ctx.schools.campusB.id,
    });
    const revokedRes = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusB.id}/overview`,
      headers: { Authorization: `Bearer ${revoked}` },
    });
    assert.equal(revokedRes.statusCode, 403, revokedRes.body);
    assert.equal((revokedRes.json() as any).error, "assignment_revoked");

    // Unknown role — refused at the enterprise namespace wall (403).
    const teacher = await ctx.token(ctx.actors.singleAdmin, "TEACHER");
    const teacherRes = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusA.id}/overview`,
      headers: { Authorization: `Bearer ${teacher}` },
    });
    assert.equal(teacherRes.statusCode, 403, teacherRes.body);

    // Missing tenant claim — refused by the owner route policy (typed 403)
    // before the scope resolver runs; nothing is served.
    const { signJWT } = await import("@aivo/security");
    const noTenant = await signJWT({
      sub: ctx.actors.singleAdmin.id,
      role: "SCHOOL_ADMIN",
      email: ctx.actors.singleAdmin.email,
      schoolId: ctx.schools.campusA.id,
    } as any);
    const noTenantRes = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusA.id}/overview`,
      headers: { Authorization: `Bearer ${noTenant}` },
    });
    assert.equal(noTenantRes.statusCode, 403, noTenantRes.body);
    assert.equal((noTenantRes.json() as any).code, "tenant_claim_required");

    // The OLD equality: the district tenant id used AS the path school id
    // (payload.tenantId === :schoolId) authorizes NOTHING now — the id
    // names no school record.
    const equality = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.tenants.district.id}/overview`,
      headers: { Authorization: `Bearer ${districtToken}` },
    });
    assert.equal(equality.statusCode, 403, equality.body);
    assert.equal((equality.json() as any).error, "school_not_in_tenant");
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("classroom writes key on the canonical campus and stay campus-isolated", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const multi = await ctx.token(ctx.actors.multiAdmin, "SCHOOL_ADMIN", {
      schoolId: ctx.schools.campusA.id,
      availableSchoolIds: [ctx.schools.campusA.id, ctx.schools.campusB.id],
    });
    const created = await ctx.app.inject({
      method: "POST",
      url: `/admin/schools/${ctx.schools.campusA.id}/classrooms`,
      headers: { Authorization: `Bearer ${multi}` },
      payload: { name: "Canonical Room", grade: "4" },
    });
    assert.equal(created.statusCode, 201, created.body);
    const cls = created.json() as { id: string; schoolId: string };
    assert.equal(cls.schoolId, ctx.schools.campusA.id);

    // Visible in campus A's list, absent from campus B's.
    const listA = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusA.id}/classrooms`,
      headers: { Authorization: `Bearer ${multi}` },
    });
    assert.equal(listA.statusCode, 200, listA.body);
    assert.ok((listA.json() as any).classrooms.some((c: any) => c.id === cls.id));
    const listB = await ctx.app.inject({
      method: "GET",
      url: `/admin/schools/${ctx.schools.campusB.id}/classrooms`,
      headers: { Authorization: `Bearer ${multi}` },
    });
    assert.equal(listB.statusCode, 200, listB.body);
    assert.ok(!(listB.json() as any).classrooms.some((c: any) => c.id === cls.id));
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});
