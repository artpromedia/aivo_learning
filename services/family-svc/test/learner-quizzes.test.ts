/**
 * Learner-scoped quiz list (GET /api/family/learner/quizzes). Verifies the discovery scope is
 * fail-closed: a LEARNER sees ONLY published quizzes from teachers they are actually connected to
 * (ACCEPTED learner_teachers link OR active classroom enrollment), drafts are never listed, a
 * stranger/PENDING-linked learner sees nothing, non-learner roles get 403, and the learner's own
 * submission status (submitted + score) rides along after a submit. Runs vs Postgres.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  await app.ready();
  return { app, db };
}
async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

test("learner quiz list: linked/classroom scope, drafts hidden, strangers empty, roles fail closed", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const {
    tenants, users, learners, learnerTeachers, schools, classrooms, classroomEnrollments,
    teacherQuizzes, quizQuestions, quizSubmissions, quizResponses,
  } = await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `lq-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacherA] = await db.insert(users).values({ tenantId: t.id, name: "Ms. Link", role: "TEACHER", email: `lq-ta-${stamp}@test.local` } as any).returning();
  const [teacherB] = await db.insert(users).values({ tenantId: t.id, name: "Mr. Class", role: "TEACHER", email: `lq-tb-${stamp}@test.local` } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", role: "PARENT", email: `lq-p-${stamp}@test.local` } as any).returning();
  const mkLearner = async (name: string) => {
    const [u] = await db.insert(users).values({ tenantId: t.id, name, role: "LEARNER" } as any).returning();
    const [l] = await db.insert(learners).values({ tenantId: t.id, userId: u.id, parentId: parent.id, name } as any).returning();
    return l;
  };
  const learnerLinked = await mkLearner("Linked Learner");
  const learnerStranger = await mkLearner("Stranger Learner");
  const learnerClass = await mkLearner("Classroom Learner");

  // learnerLinked ↔ teacherA: ACCEPTED (grants visibility).
  await db.insert(learnerTeachers).values({ tenantId: t.id, learnerId: learnerLinked.id, teacherEmail: teacherA.email, teacherUserId: teacherA.id, invitedBy: parent.id, status: "ACCEPTED", acceptedAt: new Date() } as any);
  // learnerStranger ↔ teacherA: PENDING only (must NOT grant visibility).
  await db.insert(learnerTeachers).values({ tenantId: t.id, learnerId: learnerStranger.id, teacherEmail: teacherA.email, teacherUserId: teacherA.id, invitedBy: parent.id, status: "PENDING" } as any);
  // learnerClass is actively enrolled in teacherB's classroom (no learner_teachers row).
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `LQ School ${stamp}` } as any).returning();
  const [room] = await db
    .insert(classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "Room 1", teacherId: teacherB.id })
    .returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: learnerClass.id } as any);

  try {
    const authA = { authorization: `Bearer ${await tokenFor({ sub: teacherA.id, role: "TEACHER", tenantId: t.id, email: teacherA.email })}` };
    const authB = { authorization: `Bearer ${await tokenFor({ sub: teacherB.id, role: "TEACHER", tenantId: t.id, email: teacherB.email })}` };

    // Teacher A: one published quiz (2 questions) + one draft (never listed).
    const mk = async (auth: any, title: string) => (await app.inject({ method: "POST", url: "/api/family/teacher/quizzes", headers: auth, payload: { title } })).json().quiz.id as string;
    const quizPub = await mk(authA, "Fractions check");
    const quizDraft = await mk(authA, "Secret draft");
    const quizB = await mk(authB, "Classroom quiz");
    const addQ = (auth: any, quizId: string, payload: any) => app.inject({ method: "POST", url: `/api/family/teacher/quizzes/${quizId}/questions`, headers: auth, payload });
    const q1 = (await addQ(authA, quizPub, { type: "true_false", prompt: "1/2 > 1/4?", correctAnswer: "true", points: 1 })).json() as any;
    const q2 = (await addQ(authA, quizPub, { type: "short_answer", prompt: "Half of 10?", correctAnswer: "5|five", points: 1 })).json() as any;
    await addQ(authA, quizDraft, { type: "true_false", prompt: "Draft?", correctAnswer: "true", points: 1 });
    await addQ(authB, quizB, { type: "true_false", prompt: "Classroom?", correctAnswer: "true", points: 1 });
    for (const id of [quizPub, quizB]) {
      const pub = await app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${id}`, headers: id === quizB ? authB : authA, payload: { status: "published" } });
      assert.equal(pub.statusCode, 200, pub.body);
    }

    const learnerToken = async (l: { id: string }) => ({ authorization: `Bearer ${await tokenFor({ sub: l.id, role: "LEARNER", tenantId: t.id })}` });

    // 1. Unauthenticated → 401.
    const anon = await app.inject({ method: "GET", url: "/api/family/learner/quizzes" });
    assert.equal(anon.statusCode, 401);

    // 2. Non-learner roles are rejected (fail closed) — even the quiz's author.
    const asTeacher = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: authA });
    assert.equal(asTeacher.statusCode, 403);

    // 3. ACCEPTED-linked learner sees EXACTLY the published quiz — with question
    //    count, not yet submitted — and never the draft or the other teacher's quiz.
    const linked = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: await learnerToken(learnerLinked) });
    assert.equal(linked.statusCode, 200, linked.body);
    const linkedRows = (linked.json() as any).quizzes;
    assert.deepEqual(linkedRows.map((q: any) => q.id), [quizPub]);
    assert.equal(linkedRows[0].title, "Fractions check");
    assert.equal(linkedRows[0].questionCount, 2);
    assert.equal(linkedRows[0].submitted, false);
    assert.equal(linkedRows[0].score, null);
    assert.ok(!("correctAnswer" in linkedRows[0]), "list rows never carry an answer key");

    // 4. PENDING-linked / stranger learner sees NOTHING.
    const stranger = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: await learnerToken(learnerStranger) });
    assert.equal(stranger.statusCode, 200);
    assert.deepEqual((stranger.json() as any).quizzes, []);

    // 5. Classroom enrollment grants visibility into the classroom teacher's
    //    published quiz — and only that one.
    const classroom = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: await learnerToken(learnerClass) });
    assert.equal(classroom.statusCode, 200);
    assert.deepEqual((classroom.json() as any).quizzes.map((q: any) => q.id), [quizB]);

    // 6. After the learner submits (self-submit: LEARNER token, no learnerId in
    //    the body), the list reflects submitted + their own score.
    const sub = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${quizPub}/submit`,
      headers: await learnerToken(learnerLinked),
      payload: { answers: [
        { questionId: q1.question.id, response: "true" },
        { questionId: q2.question.id, response: "wrong" },
      ] },
    });
    assert.equal(sub.statusCode, 201, sub.body);
    const after = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: await learnerToken(learnerLinked) });
    const row = (after.json() as any).quizzes.find((q: any) => q.id === quizPub);
    assert.equal(row.submitted, true);
    assert.equal(row.score, 1);
    assert.equal(row.maxScore, 2);
    assert.equal(row.pctCorrect, 50);
    assert.ok(row.submittedAt, "submittedAt is carried for a submitted quiz");

    // 7. The stranger's list is STILL empty after someone else submitted —
    //    submission rows never widen discovery scope.
    const strangerAfter = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: await learnerToken(learnerStranger) });
    assert.deepEqual((strangerAfter.json() as any).quizzes, []);

    // 8. IDOR: a LEARNER token naming another learner in the body is refused
    //    and writes nothing — the learner id always comes from the token.
    const submissionCount = async () =>
      (await db.select({ id: quizSubmissions.id }).from(quizSubmissions).where(eq(quizSubmissions.quizId, quizPub))).length;
    const before = await submissionCount();
    const forged = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${quizPub}/submit`,
      headers: await learnerToken(learnerStranger),
      payload: { learnerId: learnerLinked.id, answers: [{ questionId: q1.question.id, response: "true" }] },
    });
    assert.equal(forged.statusCode, 403, forged.body);
    assert.equal(await submissionCount(), before, "a forged submission writes no quiz_submissions row");

    // 9. A learner whose only link to the author is PENDING cannot submit
    //    to that author's quiz for themselves either.
    const unlinked = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${quizPub}/submit`,
      headers: await learnerToken(learnerStranger),
      payload: { answers: [{ questionId: q1.question.id, response: "true" }] },
    });
    // Unassigned answers exactly like an unknown quiz (owner decision
    // 2026-11-14): existence of a published but unassigned quiz stays hidden.
    assert.equal(unlinked.statusCode, 404, unlinked.body);
    assert.deepEqual(unlinked.json(), { error: "Quiz not available" });

    // 10. A classroom learner cannot submit to a linked-only teacher's quiz.
    const crossQuiz = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${quizPub}/submit`,
      headers: await learnerToken(learnerClass),
      payload: { answers: [{ questionId: q1.question.id, response: "true" }] },
    });
    assert.equal(crossQuiz.statusCode, 404, crossQuiz.body);
    assert.deepEqual(crossQuiz.json(), { error: "Quiz not available" });
    assert.equal(await submissionCount(), before, "denied submissions write nothing");

    // 11. Naming your own learner id explicitly is still accepted.
    const own = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${quizB}/submit`,
      headers: await learnerToken(learnerClass),
      payload: { learnerId: learnerClass.id, answers: [] },
    });
    assert.equal(own.statusCode, 201, own.body);
  } finally {
    await db.delete(quizResponses).where(eq(quizResponses.tenantId, t.id));
    await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, t.id));
    await db.delete(quizQuestions).where(eq(quizQuestions.tenantId, t.id));
    await db.delete(teacherQuizzes).where(eq(teacherQuizzes.tenantId, t.id));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, t.id));
    for (const l of await db.select({ id: learners.id }).from(learners).where(eq(learners.tenantId, t.id))) {
      await db.delete(classroomEnrollments).where(eq(classroomEnrollments.learnerId, l.id));
    }
    for (const s of await db.select({ id: schools.id }).from(schools).where(eq(schools.tenantId, t.id))) {
      await db.delete(classrooms).where(eq(classrooms.schoolId, s.id));
    }
    await db.delete(schools).where(eq(schools.tenantId, t.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});
