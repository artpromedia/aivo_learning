/**
 * Teacher points/letter-grade gradebook — categories → assignments → scores → weighted grade.
 * Runs against a real Postgres (skips when DATABASE_URL is unset).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherGradebookRoutes } = await import("../src/routes/teacher-gradebook.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherGradebookRoutes(app);
  await app.ready();
  return { app, db };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("teacher gradebook: category + assignment + score → weighted grade", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, gradeCategories, gradeAssignments, gradeScores, auditEvents } =
    await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `gb-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: t.id, name: "Ms. Grade", role: "TEACHER", email: `gb-teacher-${stamp}@test.local` } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Parent", role: "PARENT", email: `gb-parent-${stamp}@test.local` } as any).returning();
  const [luser] = await db.insert(users).values({ tenantId: t.id, name: "Sam Score", role: "LEARNER" } as any).returning();
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `gb-school-${stamp}` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: luser.id, parentId: parent.id, name: "Sam Score", schoolId: school.id } as any).returning();
  const [classroom] = await db.insert(classrooms).values({ schoolId: school.id, name: "Room A", teacherId: teacher.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: classroom.id, learnerId: learner.id } as any);

  try {
    const token = await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: t.id, email: teacher.email, name: "Ms. Grade" });
    const auth = { authorization: `Bearer ${token}` };

    // 1. Create a weighted category.
    const catRes = await app.inject({ method: "POST", url: "/api/family/teacher/grade-categories", headers: auth, payload: { name: "Exams", weight: 70 } });
    assert.equal(catRes.statusCode, 201, catRes.body);
    const categoryId = (catRes.json() as any).category.id;

    // 2. Create an assignment in that category.
    const aRes = await app.inject({ method: "POST", url: "/api/family/teacher/grade-assignments", headers: auth, payload: { title: "Midterm", categoryId, maxPoints: 100 } });
    assert.equal(aRes.statusCode, 201, aRes.body);
    const assignmentId = (aRes.json() as any).assignment.id;

    // 3. The score grid lists the roster learner with no score yet.
    const gridRes = await app.inject({ method: "GET", url: `/api/family/teacher/grade-assignments/${assignmentId}/scores`, headers: auth });
    assert.equal(gridRes.statusCode, 200, gridRes.body);
    const grid = gridRes.json() as any;
    assert.ok(grid.scores.find((s: any) => s.learnerId === learner.id), "roster learner appears in the score grid");

    // 4. Enter a score: 90/100.
    const putRes = await app.inject({ method: "PUT", url: `/api/family/teacher/grade-assignments/${assignmentId}/scores`, headers: auth, payload: { scores: [{ learnerId: learner.id, pointsEarned: 90 }] } });
    assert.equal(putRes.statusCode, 200, putRes.body);
    assert.equal((putRes.json() as any).saved, 1);

    // 5. Computed gradebook → weighted 90, letter A-.
    const gRes = await app.inject({ method: "GET", url: "/api/family/teacher/grades", headers: auth });
    assert.equal(gRes.statusCode, 200, gRes.body);
    const g = gRes.json() as any;
    const row = g.learners.find((l: any) => l.learnerId === learner.id);
    assert.ok(row, "learner in computed gradebook");
    assert.equal(row.weightedGrade, 90);
    assert.equal(row.letterGrade, "A-");
    assert.equal(row.categoryAverages.Exams, 90);

    // 6. A learner NOT on the roster is rejected from scoring (scope guard).
    const putBad = await app.inject({ method: "PUT", url: `/api/family/teacher/grade-assignments/${assignmentId}/scores`, headers: auth, payload: { scores: [{ learnerId: "00000000-0000-0000-0000-000000000000", pointsEarned: 50 }] } });
    assert.equal(putBad.statusCode, 200);
    assert.equal((putBad.json() as any).saved, 0, "off-roster learner score ignored");

    // 7. FERPA: each grade change is audited.
    const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, t.id), eq(auditEvents.eventType, "GRADE_RECORDED")));
    assert.ok(audits.length >= 1, "grade change is audited");
    assert.equal((audits[0].details as any)?.assignmentId, assignmentId);

    // 8. Isolation: a different teacher in the tenant cannot read this teacher's assignment/grades.
    const teacherB = (await db.insert(users).values({ tenantId: t.id, name: "Mr. Other", role: "TEACHER", email: `gb-other-${stamp}@test.local` } as any).returning())[0];
    const authB = { authorization: `Bearer ${await tokenFor({ sub: teacherB.id, role: "TEACHER", tenantId: t.id, email: teacherB.email })}` };
    const isoScores = await app.inject({ method: "GET", url: `/api/family/teacher/grade-assignments/${assignmentId}/scores`, headers: authB });
    assert.equal(isoScores.statusCode, 404, "another teacher cannot read this assignment's scores");
    const isoGrades = await app.inject({ method: "GET", url: "/api/family/teacher/grades", headers: authB });
    assert.equal(isoGrades.statusCode, 200);
    assert.equal((isoGrades.json() as any).learners.length, 0, "another teacher sees none of this teacher's gradebook");
  } finally {
    await db.delete(gradeScores).where(eq(gradeScores.tenantId, t.id));
    await db.delete(gradeAssignments).where(eq(gradeAssignments.tenantId, t.id));
    await db.delete(gradeCategories).where(eq(gradeCategories.tenantId, t.id));
    await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, classroom.id));
    await db.delete(classrooms).where(eq(classrooms.id, classroom.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(schools).where(eq(schools.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});
