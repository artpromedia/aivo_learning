/**
 * Teacher quizzes + server-side auto-grading. Verifies the grader against the answer key
 * (multiple_choice / true_false / short_answer incl. case-insensitive + any-of), that the
 * learner view never leaks the key, and that results aggregate. Runs vs Postgres.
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

test("teacher quiz: build → publish → learner submit → server auto-grade", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { tenants, users, learners, learnerTeachers, teacherQuizzes, quizQuestions, quizSubmissions, quizResponses, auditEvents } = await import("@aivo/db");
  const stamp = Date.now();

  const [t] = await db.insert(tenants).values({ name: `qz-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: t.id, name: "Ms. Quiz", role: "TEACHER", email: `qz-teacher-${stamp}@test.local` } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "P", role: "PARENT", email: `qz-parent-${stamp}@test.local` } as any).returning();
  const [luser] = await db.insert(users).values({ tenantId: t.id, name: "Q Learner", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: luser.id, parentId: parent.id, name: "Q Learner" } as any).returning();
  // The authoring teacher has an ACCEPTED link to this learner — the
  // precondition for recording a submission on their behalf.
  await db.insert(learnerTeachers).values({ tenantId: t.id, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED", acceptedAt: new Date() } as any);

  try {
    const auth = { authorization: `Bearer ${await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: t.id, email: teacher.email })}` };

    // 1. Create quiz.
    const qRes = await app.inject({ method: "POST", url: "/api/family/teacher/quizzes", headers: auth, payload: { title: "Geography", subject: "Social Studies" } });
    assert.equal(qRes.statusCode, 201, qRes.body);
    const quizId = (qRes.json() as any).quiz.id;

    // 2. Add three question types.
    const addQ = (payload: any) => app.inject({ method: "POST", url: `/api/family/teacher/quizzes/${quizId}/questions`, headers: auth, payload });
    const q1 = (await addQ({ type: "multiple_choice", prompt: "Capital of France?", options: ["Paris", "Rome", "Berlin"], correctAnswer: "Paris", points: 1 })).json() as any;
    const q2 = (await addQ({ type: "true_false", prompt: "The sky is green.", correctAnswer: "false", points: 1 })).json() as any;
    const q3 = (await addQ({ type: "short_answer", prompt: "Chemical formula for water?", correctAnswer: "h2o|water", points: 1 })).json() as any;
    assert.ok(q1.question.id && q2.question.id && q3.question.id);

    // 3. Publish.
    const pub = await app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${quizId}`, headers: auth, payload: { status: "published" } });
    assert.equal(pub.statusCode, 200);

    // 4. Learner view must NOT leak the answer key. B01: an adult reading the
    // taking view must name the learner they act for (and be linked to them).
    assert.equal((await app.inject({ method: "GET", url: `/api/family/quizzes/${quizId}`, headers: auth })).statusCode, 400, "adult without learnerId is refused");
    const takeRes = await app.inject({ method: "GET", url: `/api/family/quizzes/${quizId}?learnerId=${learner.id}`, headers: auth });
    assert.equal(takeRes.statusCode, 200, takeRes.body);
    const take = takeRes.json() as any;
    assert.equal(take.questions.length, 3);
    assert.ok(!("correctAnswer" in take.questions[0]), "answer key is stripped from the learner view");

    // 5. Submit: q1 correct (Paris), q2 correct (false=false), q3 correct ("Water" → water, case-insensitive).
    const sub = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${quizId}/submit`,
      headers: auth,
      payload: { learnerId: learner.id, answers: [
        { questionId: q1.question.id, response: "Paris" },
        { questionId: q2.question.id, response: "false" },
        { questionId: q3.question.id, response: "Water" },
      ] },
    });
    assert.equal(sub.statusCode, 201, sub.body);
    const s = sub.json() as any;
    assert.equal(s.maxScore, 3);
    assert.equal(s.score, 3, "all three auto-graded correct");
    assert.equal(s.pctCorrect, 100);

    // 6. A wrong answer is graded wrong.
    const sub2 = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${quizId}/submit`,
      headers: auth,
      payload: { learnerId: learner.id, answers: [
        { questionId: q1.question.id, response: "Rome" },   // wrong
        { questionId: q2.question.id, response: "true" },    // wrong
        { questionId: q3.question.id, response: "h2o" },      // correct (any-of)
      ] },
    });
    const s2 = sub2.json() as any;
    assert.equal(s2.score, 1, "only the short-answer is correct");
    assert.equal(s2.pctCorrect, 33);

    // 7. Teacher results aggregate both submissions.
    const resRes = await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quizId}/results`, headers: auth });
    assert.equal(resRes.statusCode, 200);
    const results = resRes.json() as any;
    assert.equal(results.submissions.length, 2);
    assert.ok(results.submissions.every((r: any) => r.name === "Q Learner"));

    // 8. FERPA: each submission is audited.
    const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, t.id), eq(auditEvents.eventType, "QUIZ_SUBMITTED")));
    assert.ok(audits.length >= 2, "each quiz submission is audited");

    // 9. Isolation: a different teacher cannot open this teacher's quiz.
    const teacherB = (await db.insert(users).values({ tenantId: t.id, name: "Mr. Other", role: "TEACHER", email: `qz-other-${stamp}@test.local` } as any).returning())[0];
    const authB = { authorization: `Bearer ${await tokenFor({ sub: teacherB.id, role: "TEACHER", tenantId: t.id, email: teacherB.email })}` };
    const iso = await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quizId}`, headers: authB });
    assert.equal(iso.statusCode, 404, "another teacher cannot open this quiz");

    // 10. Isolation (FERPA write): a teacher with no link to the learner
    // cannot record a submission for them, even on a published quiz.
    const isoSubmit = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${quizId}/submit`,
      headers: authB,
      payload: { learnerId: learner.id, answers: [{ questionId: q1.question.id, response: "Paris" }] },
    });
    assert.equal(isoSubmit.statusCode, 403, "an unlinked teacher cannot submit for this learner");
  } finally {
    const subs = await db.select({ id: quizSubmissions.id }).from(quizSubmissions).where(eq(quizSubmissions.tenantId, t.id));
    if (subs.length) await db.delete(quizResponses).where(eq(quizResponses.tenantId, t.id));
    await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, t.id));
    await db.delete(quizQuestions).where(eq(quizQuestions.tenantId, t.id));
    await db.delete(teacherQuizzes).where(eq(teacherQuizzes.tenantId, t.id));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, t.id));
    await db.delete(learners).where(eq(learners.tenantId, t.id));
    await db.delete(users).where(eq(users.tenantId, t.id));
    await db.delete(tenants).where(eq(tenants.id, t.id));
    await app.close();
  }
});
