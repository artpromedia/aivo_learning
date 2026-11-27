/**
 * D-25 (docs/qa/acceptance-ledger.md): POST /api/district/classrooms returns,
 * logs and records the roster ids the teacher-link sync could not use.
 * Real Postgres on DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

test("D-25: district classroom create returns and records rejected roster ids", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const t = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { and, eq } = await import("drizzle-orm");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const db = t.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await app.ready();
  try {
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const [tenant] = await db.insert(t.tenants).values({ name: `D25 District ${stamp}`, type: "B2B_DISTRICT" } as any).returning();
    const [admin] = await db
      .insert(t.users)
      .values({ email: `d25-da-${stamp}@aivo.test`, name: "Dana", role: "DISTRICT_ADMIN", tenantId: tenant.id, passwordHash: "x" } as any)
      .returning();
    const [teacher] = await db
      .insert(t.users)
      .values({ email: `d25-t-${stamp}@aivo.test`, name: "Terry", role: "TEACHER", tenantId: tenant.id } as any)
      .returning();
    const [school] = await db.insert(t.schools).values({ tenantId: tenant.id, name: `D25 School ${stamp}` } as any).returning();
    const [learner] = await db
      .insert(t.learners)
      .values({ tenantId: tenant.id, userId: teacher.id, parentId: admin.id, schoolId: school.id, name: "Lee" } as any)
      .returning();
    const token = await signJWT({ sub: admin.id, role: "DISTRICT_ADMIN", email: admin.email, name: admin.name, tenantId: tenant.id } as any);
    const res = await app.inject({
      method: "POST",
      url: "/api/district/classrooms",
      headers: { authorization: `Bearer ${token}` },
      payload: { schoolId: school.id, name: "Room 9", teacherId: teacher.id, learnerIds: [learner.id, "bogus-learner"] },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().teacherLinkRejected, [{ kind: "learner", id: "bogus-learner", reason: "invalid_id" }]);
    const links = await db
      .select()
      .from(t.learnerTeachers)
      .where(and(eq(t.learnerTeachers.teacherUserId, teacher.id), eq(t.learnerTeachers.learnerId, learner.id)));
    assert.equal(links.length, 1, "the valid learner is still linked");
    const classroomId = res.json().classroom?.id as string;
    const enrollments = await db
      .select()
      .from(t.classroomEnrollments)
      .where(and(eq(t.classroomEnrollments.classroomId, classroomId), eq(t.classroomEnrollments.learnerId, learner.id)));
    assert.equal(enrollments.length, 1, "D-26: the valid learner is enrolled in the created classroom");
  } finally {
    await app.close();
    await t.closeDb(db);
  }
});
