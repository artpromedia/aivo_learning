/**
 * D-27 (docs/qa/acceptance-ledger.md): a classroom link sync never links a
 * teacher to a learner outside the caller's tenant, nor to a learner id that
 * does not exist. Both are reported as rejected, not linked and not a 500.
 * Covers the shared sync and the district classroom create route.
 * Real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";

const SKIP = !process.env.DATABASE_URL;

async function fixture() {
  const { createDb, tenants, users, schools, learners } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [district] = await db.insert(tenants).values({ name: `D27 District ${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [family] = await db.insert(tenants).values({ name: `D27 Family ${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [admin] = await db
    .insert(users)
    .values({ email: `d27-da-${stamp}@aivo.test`, name: "Dana", role: "DISTRICT_ADMIN", tenantId: district.id } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({ email: `d27-t-${stamp}@aivo.test`, name: "Terry", role: "TEACHER", tenantId: district.id } as any)
    .returning();
  const [localParent] = await db
    .insert(users)
    .values({ email: `d27-lp-${stamp}@aivo.test`, name: "Local Parent", role: "PARENT", tenantId: district.id } as any)
    .returning();
  const [otherParent] = await db
    .insert(users)
    .values({ email: `d27-op-${stamp}@aivo.test`, name: "Other Parent", role: "PARENT", tenantId: family.id } as any)
    .returning();
  const [school] = await db.insert(schools).values({ tenantId: district.id, name: `D27 School ${stamp}` } as any).returning();
  const [local] = await db
    .insert(learners)
    .values({ tenantId: district.id, userId: localParent.id, parentId: localParent.id, schoolId: school.id, name: "Local" } as any)
    .returning();
  const [foreign] = await db
    .insert(learners)
    .values({ tenantId: family.id, userId: otherParent.id, parentId: otherParent.id, name: "Foreign" } as any)
    .returning();
  return { db, district, admin, teacher, school, local, foreign };
}

async function linkedLearners(db: any, teacherId: string): Promise<string[]> {
  const { learnerTeachers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select({ learnerId: learnerTeachers.learnerId }).from(learnerTeachers).where(eq(learnerTeachers.teacherUserId, teacherId));
  return rows.map((r: { learnerId: string }) => r.learnerId).sort();
}

test("D-27: the link sync rejects foreign-tenant and missing learner ids", { skip: SKIP }, async () => {
  const f = await fixture();
  const { closeDb, syncClassroomTeacherLinks } = await import("@aivo/db");
  const missing = randomUUID();
  try {
    const result = await f.db.transaction((tx: any) =>
      syncClassroomTeacherLinks(tx, {
        tenantId: f.district.id,
        actorUserId: f.admin.id,
        currentTeacherIds: [f.teacher.id],
        currentLearnerIds: [f.local.id, f.foreign.id, missing],
        source: "district",
      }),
    );
    assert.equal(result.added, 1);
    assert.deepEqual(
      [...result.rejected].sort((a, b) => a.id.localeCompare(b.id)),
      [
        { kind: "learner", id: f.foreign.id, reason: "not_found" },
        { kind: "learner", id: missing, reason: "not_found" },
      ].sort((a, b) => a.id.localeCompare(b.id)),
    );
    assert.deepEqual(await linkedLearners(f.db, f.teacher.id), [f.local.id]);
  } finally {
    await closeDb(f.db);
  }
});

test("D-27: district classroom create links only the tenant's learners and reports the rest", { skip: SKIP }, async () => {
  const f = await fixture();
  const { closeDb, classroomEnrollments } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin");
  const { registerDistrictRoutes } = await import("../src/routes/district");
  const app = Fastify();
  (app as any).db = f.db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await app.ready();
  const missing = randomUUID();
  try {
    const token = await signJWT({ sub: f.admin.id, role: "DISTRICT_ADMIN", email: f.admin.email, name: f.admin.name, tenantId: f.district.id } as any);
    const res = await app.inject({
      method: "POST",
      url: "/api/district/classrooms",
      headers: { authorization: `Bearer ${token}` },
      payload: { schoolId: f.school.id, name: "Room 27", teacherId: f.teacher.id, learnerIds: [f.local.id, f.foreign.id, missing] },
    });
    assert.ok(res.statusCode === 200 || res.statusCode === 201, res.body);
    const body = res.json();
    const rejectedIds = (body.teacherLinkRejected as Array<{ id: string; reason: string }>).map((r) => r.id).sort();
    assert.deepEqual(rejectedIds, [f.foreign.id, missing].sort());
    assert.deepEqual(await linkedLearners(f.db, f.teacher.id), [f.local.id]);
    const enrolled = await f.db.select().from(classroomEnrollments).where(eq(classroomEnrollments.classroomId, body.classroom.id));
    assert.deepEqual(enrolled.map((e: any) => e.learnerId), [f.local.id]);
  } finally {
    await app.close();
    await closeDb(f.db);
  }
});
