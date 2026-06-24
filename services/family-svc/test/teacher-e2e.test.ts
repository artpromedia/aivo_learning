/**
 * Teacher end-to-end: the new instruction-depth surfaces compose in one real flow against
 * Postgres — enroll a learner → roster → weighted gradebook → quiz auto-grade → audit trail.
 * Skips when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  const { registerTeacherGradebookRoutes } = await import("../src/routes/teacher-gradebook.js");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerTeacherRoutes(app);
  await registerTeacherGradebookRoutes(app);
  await registerTeacherQuizRoutes(app);
  await app.ready();
  return { app, db };
}
async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("teacher E2E: enroll → roster → grade → quiz → audit", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and, inArray } = await import("drizzle-orm");
  const dbm = await import("@aivo/db");
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, teacherParentInvites, gradeCategories, gradeAssignments, gradeScores, teacherQuizzes, quizQuestions, quizSubmissions, quizResponses, auditEvents } = dbm;
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `e2e-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: t.id, name: "Ms. E2E", role: "TEACHER", email: `e2e-teacher-${stamp}@test.local` } as any).returning();
  const auth = { authorization: `Bearer ${await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: t.id, email: teacher.email })}` };

  try {
    // 1. Track-1 enroll: create a student + invite the parent.
    const enroll = await app.inject({ method: "POST", url: "/api/teacher/enroll", headers: auth, payload: { learnerName: "Pat E", gradeLevel: "Grade 5", parentEmail: `e2e-parent-${stamp}@test.local` } });
    assert.equal(enroll.statusCode, 201, enroll.body);
    const learnerId = (enroll.json() as any).learner.id;

    // 2. The learner is on the roster + the main students composite.
    const roster = await app.inject({ method: "GET", url: "/api/teacher/roster", headers: auth });
    assert.ok((roster.json() as any[]).some((r) => r.learnerId === learnerId), "enrolled learner on roster");
    const students = await app.inject({ method: "GET", url: "/api/family/teacher/students", headers: auth });
    assert.ok((students.json() as any[]).some((s) => s.id === learnerId), "enrolled learner in students composite");

    // 3. Weighted gradebook: category → assignment → score → computed letter grade.
    const catId = (await app.inject({ method: "POST", url: "/api/family/teacher/grade-categories", headers: auth, payload: { name: "Exams", weight: 100 } })).json() as any;
    const aId = (await app.inject({ method: "POST", url: "/api/family/teacher/grade-assignments", headers: auth, payload: { title: "Final", categoryId: catId.category.id, maxPoints: 100 } })).json() as any;
    const put = await app.inject({ method: "PUT", url: `/api/family/teacher/grade-assignments/${aId.assignment.id}/scores`, headers: auth, payload: { scores: [{ learnerId, pointsEarned: 85 }] } });
    assert.equal((put.json() as any).saved, 1);
    const grades = await app.inject({ method: "GET", url: "/api/family/teacher/grades", headers: auth });
    const gRow = (grades.json() as any).learners.find((l: any) => l.learnerId === learnerId);
    assert.equal(gRow.weightedGrade, 85);
    assert.equal(gRow.letterGrade, "B");

    // 4. Quiz: build → publish → the same learner submits → auto-graded.
    const quizId = ((await app.inject({ method: "POST", url: "/api/family/teacher/quizzes", headers: auth, payload: { title: "Exit ticket" } })).json() as any).quiz.id;
    const q1 = ((await app.inject({ method: "POST", url: `/api/family/teacher/quizzes/${quizId}/questions`, headers: auth, payload: { type: "true_false", prompt: "2+2=4?", correctAnswer: "true" } })).json() as any).question;
    await app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${quizId}`, headers: auth, payload: { status: "published" } });
    const sub = await app.inject({ method: "POST", url: `/api/family/quizzes/${quizId}/submit`, headers: auth, payload: { learnerId, answers: [{ questionId: q1.id, response: "true" }] } });
    assert.equal((sub.json() as any).pctCorrect, 100);

    // 5. The whole flow left an audit trail for this child.
    const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, t.id), inArray(auditEvents.eventType, ["LEARNER_ENROLLED", "GRADE_RECORDED", "QUIZ_SUBMITTED"])));
    const types = new Set(audits.map((a) => a.eventType));
    assert.ok(types.has("LEARNER_ENROLLED") && types.has("GRADE_RECORDED") && types.has("QUIZ_SUBMITTED"), "enroll + grade + quiz all audited");
  } finally {
    await db.delete(quizResponses).where(eq(quizResponses.tenantId, t.id));
    await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, t.id));
    await db.delete(quizQuestions).where(eq(quizQuestions.tenantId, t.id));
    await db.delete(teacherQuizzes).where(eq(teacherQuizzes.tenantId, t.id));
    await db.delete(gradeScores).where(eq(gradeScores.tenantId, t.id));
    await db.delete(gradeAssignments).where(eq(gradeAssignments.tenantId, t.id));
    await db.delete(gradeCategories).where(eq(gradeCategories.tenantId, t.id));
    await db.delete(teacherParentInvites).where(eq(teacherParentInvites.tenantId, t.id));
    const cls = await db.select({ id: classrooms.id }).from(classrooms).where(eq(classrooms.teacherId, teacher.id));
    for (const c of cls) await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, c.id));
    await db.delete(classrooms).where(eq(classrooms.teacherId, teacher.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(schools).where(eq(schools.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});
