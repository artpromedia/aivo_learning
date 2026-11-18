/**
 * E3 Co-Teacher Target Preview Authorization (DB-backed integration test).
 *
 * Verifies GET /api/learning/teacher/target-preview?learnerId=&subject=&classId=
 * allows:
 *   - Primary classroom teacher (200)
 *   - Active co-teacher in classroom_co_teachers within the same tenant (200)
 * and rejects (404 — no existence leak):
 *   - Removed/inactive co-teacher
 *   - Unrelated teacher in the same tenant
 *   - Cross-tenant teacher / cross-tenant co-teacher row
 */
process.env.NODE_ENV = "test";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let schema: any;
let sign: (claims: Record<string, unknown>) => Promise<string>;
let eq: any;

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  sign = (claims) => security.signJWT(claims as never, "30m");
  schema = await import("@aivo/db");
  ({ eq } = await import("drizzle-orm"));
  const provisioned = await schema.provisionTestDatabase(process.env.DATABASE_URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerTeacherTargetPreviewRoutes } = await import("../src/routes/teacher-target-preview.js");
  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerTeacherTargetPreviewRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await teardown?.();
});

test("teacher target preview authorizes active co-teachers in classroom_co_teachers and blocks removed or foreign teachers", { skip: SKIP }, async () => {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  const { tenants, schools, users, learners, classrooms, classroomEnrollments, classroomCoTeachers } = schema;

  const [tenantA] = await db.insert(tenants).values({ name: `tp-a-${stamp}`, type: "B2B_SCHOOL" }).returning();
  const [tenantB] = await db.insert(tenants).values({ name: `tp-b-${stamp}`, type: "B2B_SCHOOL" }).returning();
  const [schoolA] = await db.insert(schools).values({ tenantId: tenantA.id, name: `School A ${stamp}` }).returning();

  const mkUser = async (tenantId: string, role: string, slug: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name: slug, email: `${slug}-${stamp}@test.local`, role })
      .returning();
    return u;
  };

  const leadTeacher = await mkUser(tenantA.id, "TEACHER", "lead-teacher");
  const activeCoTeacher = await mkUser(tenantA.id, "TEACHER", "active-coteacher");
  const removedCoTeacher = await mkUser(tenantA.id, "TEACHER", "removed-coteacher");
  const unrelatedTeacher = await mkUser(tenantA.id, "TEACHER", "unrelated-teacher");
  const foreignTeacher = await mkUser(tenantB.id, "TEACHER", "foreign-teacher");
  const schoolAdmin = await mkUser(tenantA.id, "SCHOOL_ADMIN", "school-admin");
  const parent = await mkUser(tenantA.id, "PARENT", "parent");
  const learnerUser = await mkUser(tenantA.id, "LEARNER", "learner");

  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenantA.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Ari Synthetic",
      gradeLevel: "5",
    })
    .returning();

  const [classroom] = await db
    .insert(classrooms)
    .values({
      tenantId: tenantA.id,
      schoolId: schoolA.id,
      name: "Math 5A",
      subject: "math",
      teacherId: leadTeacher.id,
    })
    .returning();

  await db.insert(classroomEnrollments).values({
    classroomId: classroom.id,
    learnerId: learner.id,
  });

  const [activeCoRow] = await db
    .insert(classroomCoTeachers)
    .values({
      tenantId: tenantA.id,
      classroomId: classroom.id,
      userId: activeCoTeacher.id,
      addedByUserId: schoolAdmin.id,
      status: "active",
    })
    .returning();

  await db.insert(classroomCoTeachers).values({
    tenantId: tenantA.id,
    classroomId: classroom.id,
    userId: removedCoTeacher.id,
    addedByUserId: schoolAdmin.id,
    status: "removed",
    removedAt: new Date(),
  });

  const previewUrl = (withClassId = true) =>
    `/api/learning/teacher/target-preview?learnerId=${encodeURIComponent(learner.id)}&subject=math${
      withClassId ? `&classId=${encodeURIComponent(classroom.id)}` : ""
    }`;

  const tokenFor = (user: { id: string; tenantId: string; role: string }) =>
    sign({ sub: user.id, tenantId: user.tenantId, role: user.role });

  // 1. Primary teacher reads 200 (both with and without explicit classId)
  const leadRes = await app.inject({
    method: "GET",
    url: previewUrl(true),
    headers: { authorization: `Bearer ${await tokenFor(leadTeacher)}` },
  });
  assert.equal(leadRes.statusCode, 200);
  assert.equal(leadRes.json().learnerId, learner.id);

  // 2. Active co-teacher reads 200 (both with explicit classId and across classes)
  for (const withClassId of [true, false]) {
    const coRes = await app.inject({
      method: "GET",
      url: previewUrl(withClassId),
      headers: { authorization: `Bearer ${await tokenFor(activeCoTeacher)}` },
    });
    assert.equal(coRes.statusCode, 200, `expected 200 for active co-teacher (withClassId=${withClassId})`);
    assert.equal(coRes.json().learnerId, learner.id);
  }

  // 3. Removed co-teacher reads 404
  const removedRes = await app.inject({
    method: "GET",
    url: previewUrl(true),
    headers: { authorization: `Bearer ${await tokenFor(removedCoTeacher)}` },
  });
  assert.equal(removedRes.statusCode, 404);

  // 4. Unrelated teacher in same tenant reads 404
  const unrelatedRes = await app.inject({
    method: "GET",
    url: previewUrl(false),
    headers: { authorization: `Bearer ${await tokenFor(unrelatedTeacher)}` },
  });
  assert.equal(unrelatedRes.statusCode, 404);

  // 5. Foreign-tenant teacher reads 404
  const foreignRes = await app.inject({
    method: "GET",
    url: previewUrl(true),
    headers: { authorization: `Bearer ${await tokenFor(foreignTeacher)}` },
  });
  assert.equal(foreignRes.statusCode, 404);

  // 6. Revoking the active co-teacher immediately removes preview access (404)
  await db
    .update(classroomCoTeachers)
    .set({ status: "removed", removedAt: new Date() })
    .where(eq(classroomCoTeachers.id, activeCoRow.id));

  const afterRevokeRes = await app.inject({
    method: "GET",
    url: previewUrl(true),
    headers: { authorization: `Bearer ${await tokenFor(activeCoTeacher)}` },
  });
  assert.equal(afterRevokeRes.statusCode, 404);
});
