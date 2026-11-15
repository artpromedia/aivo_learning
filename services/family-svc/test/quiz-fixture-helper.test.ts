/**
 * Staging fixture-control route POST /api/__test__/quiz-fixture (test-helpers.ts).
 *
 * Verifies the idempotent converge to "this learner sees this quiz as assigned and
 * unsubmitted": full converge from nothing (teacher exists, no linkage/quiz) makes the quiz
 * appear unsubmitted in GET /api/family/learner/quizzes; a second call converges to the SAME
 * quiz with no duplicate link/quiz/questions; a learner submission is cleared by the next
 * call (the "unsubmit inverse" that lives only behind the test gate); a teacher of another
 * tenant converges the same rows but the route reports the quiz as not available to the
 * learner (the learner list does not show it and the take answers 404); requests without the
 * correct x-fixture-auth header get an anonymous 404; and with FIXTURE_AUTH_TOKEN unset the
 * route is never registered (one warn, token never logged) while seed-team-fixture stays.
 * Runs vs Postgres.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

const FIXTURE_TOKEN = "quiz-fixture-e2e-test-token";

/** Minimal logger capturing warn lines so the single-warn contract is testable. */
function makeCaptureLogger(warns: string[]): any {
  const logger: any = {
    level: "info",
    fatal: () => {},
    error: () => {},
    warn: (...args: unknown[]) => {
      warns.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    },
    info: () => {},
    debug: () => {},
    trace: () => {},
    silent: () => {},
    child: () => logger,
  };
  return logger;
}

let originalRouteLogger: any;

async function bootstrap(opts: { fixtureToken: string | undefined; warns?: string[] }) {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
  await initKeys();

  // The helper registration reads env at call time; pin the gate inputs so the
  // suite is deterministic regardless of the harness env.
  process.env.FAMILY_TEST_MODE = "1";
  if (process.env.NODE_ENV === "production") delete process.env.NODE_ENV;
  delete process.env.SEED_DATABASE_URL; // use the service db in tests
  if (opts.fixtureToken === undefined) delete process.env.FIXTURE_AUTH_TOKEN;
  else process.env.FIXTURE_AUTH_TOKEN = opts.fixtureToken;

  const db = createDb(process.env.DATABASE_URL!);
  // family-svc runs Fastify with `logger: false`; the route writes through
  // familyRouteLog (P1 review), so the capture logger is swapped in there.
  const { familyRouteLog } = await import("../src/lib/route-log.js");
  originalRouteLogger ??= familyRouteLog.logger;
  familyRouteLog.logger = opts.warns ? makeCaptureLogger(opts.warns) : originalRouteLogger;
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  registerTestHelperRoutes(app);
  await app.ready();
  return { app, db };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

/** Seed the minimum the fixture route expects to already exist: tenant, teacher, learner. */
async function seedActors(db: any, stamp: number) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [t] = await db.insert(tenants).values({ name: `qf-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Fixture Teacher", role: "TEACHER", email: `qf-teacher-${stamp}@test.local` } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Fixture Parent", role: "PARENT", email: `qf-parent-${stamp}@test.local` } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Fixture Learner", role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Fixture Learner" } as any)
    .returning();
  return { t, teacher, learner };
}

async function cleanup(db: any, tenantId: string) {
  const { eq } = await import("drizzle-orm");
  const { tenants, users, learners, learnerTeachers, teacherQuizzes, quizQuestions, quizSubmissions, quizResponses } =
    await import("@aivo/db");
  await db.delete(quizResponses).where(eq(quizResponses.tenantId, tenantId));
  await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, tenantId));
  await db.delete(quizQuestions).where(eq(quizQuestions.tenantId, tenantId));
  await db.delete(teacherQuizzes).where(eq(teacherQuizzes.tenantId, tenantId));
  await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, tenantId));
  await db.delete(learners).where(eq(learners.tenantId, tenantId));
  await db.delete(users).where(eq(users.tenantId, tenantId));
  await db.delete(tenants).where(eq(tenants.id, tenantId));
}

test("quiz fixture: full converge from nothing, idempotent re-run, unsubmit inverse", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap({ fixtureToken: FIXTURE_TOKEN });
  const { eq, and } = await import("drizzle-orm");
  const { learnerTeachers, teacherQuizzes, quizQuestions, quizSubmissions } = await import("@aivo/db");
  const stamp = Date.now();
  const { t, teacher, learner } = await seedActors(db, stamp);

  try {
    const authHeaders = { "x-fixture-auth": FIXTURE_TOKEN };
    const call = (payload: Record<string, unknown>) =>
      app.inject({ method: "POST", url: "/api/__test__/quiz-fixture", headers: authHeaders, payload });
    const learnerAuth = async () => ({
      authorization: `Bearer ${await tokenFor({ sub: learner.id, role: "LEARNER", tenantId: t.id })}`,
    });

    // 0. Unknown teacher email → 422 with a named detail (nothing created).
    const noTeacher = await call({ teacherEmail: `qf-nobody-${stamp}@test.local`, learnerId: learner.id });
    assert.equal(noTeacher.statusCode, 422, noTeacher.body);
    assert.equal((noTeacher.json() as any).detail, "teacher_not_found");

    // 1. Full converge from nothing: teacher exists but no linkage, no quiz.
    const first = await call({ teacherEmail: teacher.email, learnerId: learner.id });
    assert.equal(first.statusCode, 200, first.body);
    const f = first.json() as any;
    assert.equal(f.title, "E2E Fixture Quiz");
    assert.equal(f.linked, true);
    assert.equal(f.published, true);
    assert.equal(f.questionCount, 2);
    assert.equal(f.submissionsCleared, 0);
    assert.ok(f.quizId, "quizId returned");
    assert.equal(f.availableToLearner, true, "teacher and learner share a tenant: the learner can be shown and open the quiz");
    assert.equal("unavailableReason" in f, false);

    // The learner's own list read (teacher-quizzes.ts) now surfaces the quiz — unsubmitted.
    const list1 = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: await learnerAuth() });
    assert.equal(list1.statusCode, 200, list1.body);
    const rows1 = (list1.json() as any).quizzes;
    assert.deepEqual(rows1.map((q: any) => q.id), [f.quizId]);
    assert.equal(rows1[0].title, "E2E Fixture Quiz");
    assert.equal(rows1[0].questionCount, 2);
    assert.equal(rows1[0].submitted, false);
    assert.equal(rows1[0].score, null);

    // 2. Idempotent second call: same quizId, still 2 questions, no duplicate rows.
    const second = await call({ teacherEmail: teacher.email, learnerId: learner.id });
    assert.equal(second.statusCode, 200, second.body);
    const s = second.json() as any;
    assert.equal(s.quizId, f.quizId, "second converge returns the SAME quiz");
    assert.equal(s.questionCount, 2);
    assert.equal(s.submissionsCleared, 0);
    const links = await db
      .select()
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learner.id), eq(learnerTeachers.teacherUserId, teacher.id)));
    assert.equal(links.length, 1, "no duplicate learner_teachers link");
    assert.equal(links[0].status, "ACCEPTED");
    const quizzes = await db.select().from(teacherQuizzes).where(eq(teacherQuizzes.teacherUserId, teacher.id));
    assert.equal(quizzes.length, 1, "no duplicate quiz");
    assert.equal(quizzes[0].status, "published");
    const questions = await db.select().from(quizQuestions).where(eq(quizQuestions.quizId, f.quizId));
    assert.equal(questions.length, 2, "no duplicate questions");
    assert.deepEqual(questions.map((q: any) => q.type).sort(), ["multiple_choice", "true_false"]);
    const mc = questions.find((q: any) => q.type === "multiple_choice");
    assert.ok(Array.isArray(mc.options) && mc.options.length >= 2, "multiple_choice carries options");
    assert.ok(mc.correctAnswer, "multiple_choice carries an answer key");

    // 3. Converge repairs a broken link state (REVOKED → ACCEPTED, still one row).
    await db.update(learnerTeachers).set({ status: "REVOKED" } as any).where(eq(learnerTeachers.id, links[0].id));
    const repair = await call({ teacherEmail: teacher.email, learnerId: learner.id });
    assert.equal(repair.statusCode, 200, repair.body);
    const relinks = await db
      .select()
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learner.id), eq(learnerTeachers.teacherUserId, teacher.id)));
    assert.equal(relinks.length, 1);
    assert.equal(relinks[0].status, "ACCEPTED");

    // 4. Unsubmit inverse: after the learner submits, the next converge clears it.
    const take = await app.inject({ method: "GET", url: `/api/family/quizzes/${f.quizId}`, headers: await learnerAuth() });
    assert.equal(take.statusCode, 200, take.body);
    const takeQs = (take.json() as any).questions as { id: string }[];
    const sub = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${f.quizId}/submit`,
      headers: await learnerAuth(),
      // B02: the submit route validates each answer against its question type
      // (a multiple_choice response must be one of the authored options), so
      // answer per type instead of "true" for everything.
      payload: { answers: takeQs.map((q) => ({ questionId: q.id, response: q.type === "multiple_choice" ? String(q.options?.[0] ?? "") : q.type === "true_false" ? "true" : "fixture" })) },
    });
    assert.equal(sub.statusCode, 201, sub.body);
    const listSubmitted = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: await learnerAuth() });
    assert.equal((listSubmitted.json() as any).quizzes[0].submitted, true);

    const third = await call({ teacherEmail: teacher.email, learnerId: learner.id });
    assert.equal(third.statusCode, 200, third.body);
    assert.equal((third.json() as any).submissionsCleared, 1, "exactly the one submission was cleared");
    assert.equal((third.json() as any).quizId, f.quizId);
    const remaining = await db
      .select()
      .from(quizSubmissions)
      .where(and(eq(quizSubmissions.quizId, f.quizId), eq(quizSubmissions.learnerId, learner.id)));
    assert.equal(remaining.length, 0, "no submission rows remain");
    const listCleared = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: await learnerAuth() });
    const clearedRow = (listCleared.json() as any).quizzes.find((q: any) => q.id === f.quizId);
    assert.equal(clearedRow.submitted, false, "learner sees the quiz as unsubmitted again");
    assert.equal(clearedRow.score, null);
  } finally {
    await cleanup(db, t.id);
    await app.close();
  }
});

test("quiz fixture: a teacher of another tenant converges the rows and reports the quiz as NOT available to the learner", { skip: SKIP }, async () => {
  // Staging run 43769604940: the fixture teacher registered themself (their
  // own tenant) and the learner is in the parent's family tenant. The route
  // answered linked + published and the controller reported the alias READY,
  // while the learner's take answered 404 for that quiz.
  const { app, db } = await bootstrap({ fixtureToken: FIXTURE_TOKEN });
  const { eq, and } = await import("drizzle-orm");
  const { learnerTeachers, teacherQuizzes } = await import("@aivo/db");
  const stamp = Date.now();
  const teacherSide = await seedActors(db, stamp);
  const learnerSide = await seedActors(db, stamp + 1);
  const { learner } = learnerSide;
  const { teacher } = teacherSide;

  try {
    const call = () =>
      app.inject({
        method: "POST",
        url: "/api/__test__/quiz-fixture",
        headers: { "x-fixture-auth": FIXTURE_TOKEN },
        payload: { teacherEmail: teacher.email, learnerId: learner.id },
      });
    const first = await call();
    assert.equal(first.statusCode, 200, first.body);
    const f = first.json() as any;
    // The rows are written as the product writes them...
    assert.equal(f.linked, true);
    assert.equal(f.published, true);
    assert.equal(f.questionCount, 2);
    const [link] = await db
      .select()
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learner.id), eq(learnerTeachers.teacherUserId, teacher.id)));
    assert.equal(link.tenantId, learnerSide.t.id, "the link carries the LEARNER's tenant");
    const [quiz] = await db.select().from(teacherQuizzes).where(eq(teacherQuizzes.id, f.quizId));
    assert.equal(quiz.tenantId, teacherSide.t.id, "the quiz carries the TEACHER's tenant, as the quiz builder stamps it");
    // ...and the route says the learner cannot be shown or open that quiz.
    assert.equal(f.availableToLearner, false);
    assert.equal(f.unavailableReason, "quiz_in_another_tenant");

    // The report is the learner's own experience: not listed, and the one 404.
    const auth = { authorization: `Bearer ${await tokenFor({ sub: learner.id, role: "LEARNER", tenantId: learnerSide.t.id })}` };
    const list = await app.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: auth });
    assert.equal(list.statusCode, 200, list.body);
    assert.deepEqual((list.json() as any).quizzes, [], "another tenant's quiz is not listed for the learner");
    const take = await app.inject({ method: "GET", url: `/api/family/quizzes/${f.quizId}`, headers: auth });
    assert.equal(take.statusCode, 404, take.body);
    assert.equal(take.body, JSON.stringify({ error: "Quiz not available" }));

    // Idempotent: the same quiz and the same honest answer on a re-run.
    const second = (await call()).json() as any;
    assert.equal(second.quizId, f.quizId);
    assert.equal(second.availableToLearner, false);
    assert.equal(second.unavailableReason, "quiz_in_another_tenant");
  } finally {
    await cleanup(db, learnerSide.t.id);
    await cleanup(db, teacherSide.t.id);
    await app.close();
  }
});

test("quiz fixture: missing or wrong x-fixture-auth header → anonymous 404, no side effects", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap({ fixtureToken: FIXTURE_TOKEN });
  const { eq } = await import("drizzle-orm");
  const { learnerTeachers, teacherQuizzes } = await import("@aivo/db");
  const stamp = Date.now();
  const { t, teacher, learner } = await seedActors(db, stamp);

  try {
    const payload = { teacherEmail: teacher.email, learnerId: learner.id };

    // No header at all.
    const noHeader = await app.inject({ method: "POST", url: "/api/__test__/quiz-fixture", payload });
    assert.equal(noHeader.statusCode, 404);
    assert.deepEqual(noHeader.json(), { error: "Not found" });

    // Wrong token (same length and a different length both fail identically).
    for (const bad of ["quiz-fixture-e2e-test-tokeX", "nope"]) {
      const wrong = await app.inject({
        method: "POST",
        url: "/api/__test__/quiz-fixture",
        headers: { "x-fixture-auth": bad },
        payload,
      });
      assert.equal(wrong.statusCode, 404);
      assert.deepEqual(wrong.json(), { error: "Not found" });
    }

    // Rejected calls converged nothing.
    assert.equal((await db.select().from(learnerTeachers).where(eq(learnerTeachers.tenantId, t.id))).length, 0);
    assert.equal((await db.select().from(teacherQuizzes).where(eq(teacherQuizzes.tenantId, t.id))).length, 0);
  } finally {
    await cleanup(db, t.id);
    await app.close();
  }
});

test("quiz fixture: FIXTURE_AUTH_TOKEN unset → route absent, one warn, seed route still registered", { skip: SKIP }, async () => {
  const warns: string[] = [];
  const { app } = await bootstrap({ fixtureToken: undefined, warns });

  try {
    // The new route was never registered — even a would-be-valid call 404s at the router.
    const res = await app.inject({
      method: "POST",
      url: "/api/__test__/quiz-fixture",
      headers: { "x-fixture-auth": FIXTURE_TOKEN },
      payload: { teacherEmail: "x@test.local", learnerId: "00000000-0000-4000-8000-000000000000" },
    });
    assert.equal(res.statusCode, 404);

    // Exactly ONE warn about the unset token, and it never prints a token value.
    const tokenWarns = warns.filter((w) => w.includes("FIXTURE_AUTH_TOKEN"));
    assert.equal(tokenWarns.length, 1, `expected one warn, got: ${JSON.stringify(warns)}`);
    assert.ok(!tokenWarns[0].includes(FIXTURE_TOKEN), "warn never contains a token value");

    // The pre-existing seed route is untouched by the new gate (checked via the
    // route table so the assertion causes no seed side effects).
    assert.equal(app.hasRoute({ method: "POST", url: "/api/__test__/seed-team-fixture" }), true);
    assert.equal(app.hasRoute({ method: "POST", url: "/api/__test__/quiz-fixture" }), false);
  } finally {
    await app.close();
  }
});

test("teacher classroom fixture: idempotent classroom and learner enrollment", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap({ fixtureToken: FIXTURE_TOKEN });
  const { eq, and } = await import("drizzle-orm");
  const { classrooms, classroomEnrollments, schools } = await import("@aivo/db");
  const stamp = Date.now();
  const { t, teacher, learner } = await seedActors(db, stamp);
  try {
    const call = (payload: Record<string, unknown>) =>
      app.inject({
        method: "POST",
        url: "/api/__test__/teacher-classroom",
        headers: { "x-fixture-auth": FIXTURE_TOKEN },
        payload,
      });
    const first = await call({ teacherEmail: teacher.email, learnerId: learner.id });
    assert.equal(first.statusCode, 200, first.body);
    const f = first.json() as any;
    assert.equal(f.reused, false);
    assert.equal(f.enrolled, true);
    assert.ok(f.classroomId);
    assert.ok(f.schoolId);
    const second = await call({ teacherEmail: teacher.email, learnerId: learner.id });
    assert.equal(second.statusCode, 200, second.body);
    const s = second.json() as any;
    assert.equal(s.classroomId, f.classroomId);
    assert.equal(s.schoolId, f.schoolId);
    assert.equal(s.reused, true);
    assert.equal(s.enrolled, false);
    const [school] = await db
      .select({ tenantId: schools.tenantId })
      .from(schools)
      .where(and(eq(schools.tenantId, t.id), eq(schools.name, "E2E Fixture School")));
    const [createdClassroom] = await db
      .select()
      .from(classrooms)
      .where(eq(classrooms.teacherId, teacher.id));
    assert.equal(createdClassroom.tenantId, school.tenantId);
    assert.equal(
      (await db.select().from(classrooms).where(eq(classrooms.teacherId, teacher.id))).length,
      1,
    );
    assert.equal(
      (await db.select().from(classroomEnrollments).where(eq(classroomEnrollments.learnerId, learner.id))).length,
      1,
    );
    assert.equal(
      (await db.select().from(schools).where(and(eq(schools.tenantId, t.id), eq(schools.name, "E2E Fixture School")))).length,
      1,
    );
  } finally {
    await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, (await db.select({ id: classrooms.id }).from(classrooms).where(eq(classrooms.teacherId, teacher.id)).limit(1))[0]?.id));
    await db.delete(classrooms).where(eq(classrooms.teacherId, teacher.id));
    await db.delete(schools).where(eq(schools.tenantId, t.id));
    await cleanup(db, t.id);
    await app.close();
  }
});

test("teacher classroom fixture: a cross-tenant learner skips enrollment, the classroom still converges", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap({ fixtureToken: FIXTURE_TOKEN });
  const { eq } = await import("drizzle-orm");
  const { classrooms, classroomEnrollments, schools } = await import("@aivo/db");
  const stamp = Date.now();
  const teacherSide = await seedActors(db, stamp);
  const learnerSide = await seedActors(db, stamp + 1);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/__test__/teacher-classroom",
      headers: { "x-fixture-auth": FIXTURE_TOKEN },
      payload: { teacherEmail: teacherSide.teacher.email, learnerId: learnerSide.learner.id },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.ok(body.classroomId);
    assert.equal(body.enrolled, false);
    assert.equal(body.enrollmentSkipped, "cross_tenant");
    assert.equal(
      (await db.select().from(classroomEnrollments).where(eq(classroomEnrollments.learnerId, learnerSide.learner.id))).length,
      0,
    );
    // An unknown learner is still a fixture error, never a silent classroom.
    const unknown = await app.inject({
      method: "POST",
      url: "/api/__test__/teacher-classroom",
      headers: { "x-fixture-auth": FIXTURE_TOKEN },
      payload: { teacherEmail: teacherSide.teacher.email, learnerId: "00000000-0000-4000-8000-000000000000" },
    });
    assert.equal(unknown.statusCode, 422);
    assert.equal((unknown.json() as any).detail, "learner_not_found");
  } finally {
    await db.delete(classrooms).where(eq(classrooms.teacherId, teacherSide.teacher.id));
    await db.delete(schools).where(eq(schools.tenantId, teacherSide.t.id));
    await cleanup(db, learnerSide.t.id);
    await cleanup(db, teacherSide.t.id);
    await app.close();
  }
});
