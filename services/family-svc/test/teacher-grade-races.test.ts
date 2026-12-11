import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { cleanupTenants } from "./cleanup-tenants.js";

test("teacher score sheets keep roster, feedback and versions bound to the assignment", { skip: dbSuiteSkip() }, async (t) => {
  const { default: Fastify } = await import("fastify");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const { provisionTestDatabase, tenants, users, schools, classrooms, learners, classroomEnrollments,
    gradeAssignments, gradeCategories, learnerTeachers, classroomCoTeachers, teacherQuizzes } = await import("@aivo/db");
  const { registerTeacherGradebookRoutes } = await import("../src/routes/teacher-gradebook.js");
  const { registerTeacherClassLaunchRoutes } = await import("../src/routes/teacher-class-launch.js");
  const { loadRosterFacts } = await import("../src/lib/teacher-roster.js");
  const { quizAvailableToLearner } = await import("../src/routes/teacher-quizzes.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const tenantId = randomUUID();
  const app = Fastify({ logger: false });
  app.decorate("db", db);
  t.after(async () => {
    await app.close();
    try { await cleanupTenants(db, [tenantId]); } finally { await teardown(); }
  });
  await registerTeacherGradebookRoutes(app);
  await registerTeacherClassLaunchRoutes(app);
  await db.insert(tenants).values({ id: tenantId, name: "Score tests" });
  const user = async (role: "TEACHER" | "PARENT" | "LEARNER") =>
    (await db.insert(users).values({ tenantId, name: role, role, email: `${randomUUID()}@example.test` }).returning())[0];
  const teacher = await user("TEACHER");
  const parent = await user("PARENT");
  const [school] = await db.insert(schools).values({ tenantId, name: "School" }).returning();
  const [room] = await db.insert(classrooms).values({ tenantId, name: "Room", schoolId: school.id, teacherId: teacher.id }).returning();
  const enroll = async (enrolledAt: Date) => {
    const [learner] = await db.insert(learners).values({
      tenantId, userId: (await user("LEARNER")).id, parentId: parent.id, schoolId: school.id, name: "Learner",
    }).returning();
    await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: learner.id, enrolledAt });
    return learner.id;
  };
  const learnerId = await enroll(new Date(Date.now() - 60000));
  const second = await enroll(new Date(Date.now() - 60000));
  const future = await enroll(new Date(Date.now() + 3600000));
  const auth = async (scope: string) => ({ authorization: "Bearer " + await signJWT({ tenantId: scope, sub: teacher.id, role: "TEACHER" }, "5m") });
  const headers = await auth(tenantId);
  const base = "/api/family/teacher/grade-assignments";
  const [assignment] = await db.insert(gradeAssignments).values({ tenantId, title: "Math", teacherUserId: teacher.id }).returning();
  const url = base + "/" + assignment.id;
  const grid = async () => (await app.inject({ method: "GET", url: url + "/scores", headers })).json();
  const save = (scores: unknown[], version?: string) => app.inject({
    method: "PUT", url: url + "/scores", headers: { ...headers, ...(version ? { "if-match": '"' + version + '"' } : {}) }, payload: { scores },
  });
  const row = async () => (await grid()).scores.find((s: { learnerId: string }) => s.learnerId === learnerId);
  const readiness = async (id: string) => app.inject({
    method: "GET", url: "/api/family/teacher/classes/" + room.id + "/readiness",
    headers: { authorization: "Bearer " + await signJWT({ tenantId, sub: id, role: "TEACHER" }, "5m") },
  });
  await t.test("a parent invitation never grants class access, an active school co-teacher grant does", async () => {
    const invited = await user("TEACHER");
    await db.insert(learnerTeachers).values({
      tenantId, learnerId, invitedBy: parent.id, teacherUserId: invited.id, teacherEmail: invited.email!, status: "ACCEPTED",
    });
    assert.equal((await readiness(invited.id)).statusCode, 403);
    const coTeacher = await user("TEACHER");
    const [grant] = await db.insert(classroomCoTeachers).values({
      tenantId, classroomId: room.id, userId: coTeacher.id, addedByUserId: teacher.id, status: "active",
    }).returning();
    assert.equal((await readiness(coTeacher.id)).statusCode, 200);
    await db.update(classroomCoTeachers).set({ status: "removed", removedAt: new Date() }).where(eq(classroomCoTeachers.id, grant.id));
    assert.equal((await readiness(coTeacher.id)).statusCode, 403);
  });
  await t.test("a future enrollment stays off the composite roster and class readiness", async () => {
    const facts = await loadRosterFacts(db, { sub: teacher.id, tenantId });
    assert.deepEqual(facts.learners.map(learner => learner.id).sort(), [learnerId, second].sort());
    const response = await readiness(teacher.id);
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(response.json().learners.map((row: { learnerId: string }) => row.learnerId).sort(), [learnerId, second].sort());
  });
  await t.test("a published class quiz is unavailable before enrollment starts", async () => {
    const [quiz] = await db.insert(teacherQuizzes).values({
      tenantId, teacherUserId: teacher.id, title: "Quiz", status: "published",
    }).returning();
    assert.equal(await quizAvailableToLearner(db, { tenantId, id: learnerId }, quiz.id), true);
    assert.equal(await quizAvailableToLearner(db, { tenantId, id: future }, quiz.id), false);
  });
  await t.test("a future enrollment cannot appear or receive a score", async () => {
    assert.equal((await grid()).scores.some((s: { learnerId: string }) => s.learnerId === future), false);
    assert.equal((await save([{ learnerId: future, pointsEarned: 1 }])).json().saved, 0);
  });
  await t.test("omitted feedback survives a points-only edit, explicit null clears it", async () => {
    await save([{ learnerId, pointsEarned: 50, notes: "Review fractions" }]);
    await save([{ learnerId, pointsEarned: 65 }]);
    assert.equal((await row()).notes, "Review fractions");
    await save([{ learnerId, pointsEarned: 65, notes: null }]);
    assert.equal((await row()).notes, null);
  });
  await t.test("one teacher cannot attach another teacher's category or read under a different tenant", async () => {
    const [cat] = await db.insert(gradeCategories).values({ tenantId, teacherUserId: (await user("TEACHER")).id, name: "Private" }).returning();
    assert.equal((await app.inject({ method: "POST", url: base, headers, payload: { title: "Other", categoryId: cat.id } })).statusCode, 400);
    assert.equal((await app.inject({ method: "PATCH", url, headers, payload: { categoryId: cat.id } })).statusCode, 400);
    assert.equal((await app.inject({ method: "GET", url: url + "/scores", headers: await auth(randomUUID()) })).statusCode, 404);
  });
  await t.test("an invalid second score rejects the entire batch", async () => {
    const before = await row();
    assert.equal((await save([{ learnerId, pointsEarned: 70 }, { learnerId: second, pointsEarned: 101 }])).statusCode, 400);
    assert.deepEqual(await row(), before);
  });
  await t.test("two writers viewing one sheet cannot overwrite each other", async () => {
    const version = (await grid()).assignment.scoreVersion;
    const results = await Promise.all([81, 92].map(pointsEarned => save([{ learnerId, pointsEarned }], version)));
    assert.deepEqual(results.map(r => r.statusCode).sort(), [200, 412]);
    assert.equal((await row()).pointsEarned, results[0].statusCode === 200 ? 81 : 92);
    assert.equal((await save([{ learnerId, pointsEarned: 0 }], version)).statusCode, 412);
  });
  await t.test("a changed roster invalidates the previously loaded sheet", async () => {
    const version = (await grid()).assignment.scoreVersion;
    await db.update(classroomEnrollments).set({ removedAt: new Date() }).where(eq(classroomEnrollments.learnerId, second));
    assert.equal((await save([{ learnerId, pointsEarned: 1 }], version)).statusCode, 412);
  });
  await t.test("overlapping assignment edits condition their write on the original version", async () => {
    const edit = (title: string) => app.inject({ method: "PATCH", url,
      headers: { ...headers, "if-match": assignment.updatedAt.toISOString() }, payload: { title } });
    let results!: Promise<number[]>;
    await db.transaction(async (tx) => {
      await tx.select().from(gradeAssignments).where(eq(gradeAssignments.id, assignment.id)).for("update");
      results = Promise.all(["Math A", "Math B"].map(async title => (await edit(title)).statusCode));
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    assert.deepEqual((await results).sort(), [200, 412]);
  });
});
