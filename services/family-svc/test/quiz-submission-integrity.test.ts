/**
 * Audit B01/B02 regressions for the learner-facing teacher-quiz routes
 * (GET /api/family/quizzes/:id, POST /api/family/quizzes/:id/submit,
 * GET /api/family/quizzes/:id/submissions/:submissionId). Real Postgres,
 * real route auth, real constraints (migration 0395).
 *
 * Each case below FAILED on the audit baseline (main 0d6c415f):
 *   - a learner in another tenant could read/submit any published quiz;
 *   - a LEARNER token could submit as any learner by supplying body.learnerId;
 *   - a tenant user with no relationship to the author could take the quiz;
 *   - a repeated correct answer for one question was graded and counted twice;
 *   - unknown/duplicate question ids were silently skipped or counted;
 *   - submission, responses and totals were written outside a transaction.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

/** drizzle wraps the driver error ("Failed query …"); the constraint name lives on the cause. */
const pgErrorMatches = (re: RegExp) => (err: unknown) => {
  const e = err as { message?: string; cause?: { message?: string; constraint_name?: string } };
  return re.test(`${e?.message ?? ""} ${e?.cause?.message ?? ""} ${e?.cause?.constraint_name ?? ""}`);
};

test("quiz submission integrity: identity, tenant, assignment, validation, uniqueness, idempotency", { skip: SKIP }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, learnerTeachers, schools, classrooms, classroomEnrollments, teacherQuizzes, quizQuestions, quizSubmissions, quizResponses, auditEvents, idempotencyKeys } = await import("@aivo/db");
  const { eq, and, sql } = await import("drizzle-orm");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  await app.ready();
  const suffix = randomUUID().slice(0, 8);

  const [tenant] = await db.insert(tenants).values({ name: `qi-${suffix}`, type: "B2B_DISTRICT" } as any).returning();
  const [foreign] = await db.insert(tenants).values({ name: `qi-foreign-${suffix}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: tenant.id, name: "Author", role: "TEACHER", email: `qi-t-${suffix}@test.local` } as any).returning();
  const [strangerTeacher] = await db.insert(users).values({ tenantId: tenant.id, name: "Stranger", role: "TEACHER", email: `qi-s-${suffix}@test.local` } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "P", role: "PARENT", email: `qi-p-${suffix}@test.local` } as any).returning();
  const mkLearner = async (name: string, tenantId = tenant.id, parentId = parent.id) => {
    const [u] = await db.insert(users).values({ tenantId, name, role: "LEARNER" } as any).returning();
    const [l] = await db.insert(learners).values({ tenantId, userId: u.id, parentId, name } as any).returning();
    return { user: u, learner: l };
  };
  const linked = await mkLearner("Linked");
  const unlinked = await mkLearner("Unlinked");
  const classroomKid = await mkLearner("Classroom");
  const [foreignParent] = await db.insert(users).values({ tenantId: foreign.id, name: "FP", role: "PARENT", email: `qi-fp-${suffix}@test.local` } as any).returning();
  const foreignKid = await mkLearner("Foreign", foreign.id, foreignParent.id);
  await db.insert(learnerTeachers).values({ tenantId: tenant.id, learnerId: linked.learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED", acceptedAt: new Date() } as any);
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `QI School ${suffix}` } as any).returning();
  const [room] = await db.insert(classrooms).values({ tenantId: tenant.id, schoolId: school.id, name: "Room", teacherId: teacher.id } as any).returning();
  await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: classroomKid.learner.id } as any);

  const [quiz] = await db.insert(teacherQuizzes).values({ tenantId: tenant.id, teacherUserId: teacher.id, title: "Integrity", status: "published" } as any).returning();
  const [q1, q2, q3] = await db.insert(quizQuestions).values([
    { tenantId: tenant.id, quizId: quiz.id, type: "multiple_choice", prompt: "2+2?", options: ["3", "4"], correctAnswer: "4", points: 2, sortOrder: 0 },
    { tenantId: tenant.id, quizId: quiz.id, type: "true_false", prompt: "Water is wet", correctAnswer: "true", points: 1, sortOrder: 1 },
    { tenantId: tenant.id, quizId: quiz.id, type: "short_answer", prompt: "H2O is?", correctAnswer: "water", points: 1, sortOrder: 2 },
  ] as any).returning();
  const [draft] = await db.insert(teacherQuizzes).values({ tenantId: tenant.id, teacherUserId: teacher.id, title: "Draft", status: "draft" } as any).returning();

  const learnerAuth = async (l: { user: { id: string }; learner: { id: string } }, tenantId = tenant.id, extra: Record<string, unknown> = {}) =>
    ({ authorization: `Bearer ${await signJWT({ sub: l.user.id, role: "LEARNER", tenantId, ...extra }, "5m")}` });
  const roleAuth = async (sub: string, role: string, tenantId = tenant.id) => ({ authorization: `Bearer ${await signJWT({ sub, role, tenantId }, "5m")}` });
  const correct = [
    { questionId: q1.id, response: "4" },
    { questionId: q2.id, response: "true" },
    { questionId: q3.id, response: "Water" },
  ];
  const submit = (headers: Record<string, string>, payload: unknown, extraHeaders: Record<string, string> = {}) =>
    app.inject({ method: "POST", url: `/api/family/quizzes/${quiz.id}/submit`, headers: { ...headers, ...extraHeaders }, payload: payload as any });
  const take = (headers: Record<string, string>, quizId = quiz.id, query = "") =>
    app.inject({ method: "GET", url: `/api/family/quizzes/${quizId}${query}`, headers });

  try {
    await t.test("published quiz is readable only by assigned learners; key never leaves; version is served", async () => {
      const res = await take(await learnerAuth(linked));
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.questions.length, 3);
      assert.ok(body.questions.every((q: any) => !("correctAnswer" in q)));
      assert.match(body.quizVersion, /^quiz-take-v1:/);
      assert.equal((await take(await learnerAuth(classroomKid))).statusCode, 200, "classroom enrollment is an assignment");
      const unassigned = await take(await learnerAuth(unlinked));
      assert.equal(unassigned.statusCode, 404, "same tenant, no relationship to the author → refused as not available");
      assert.deepEqual(unassigned.json(), { error: "Quiz not available" }, "unassigned is indistinguishable from unknown");
      assert.equal((await take(await learnerAuth(foreignKid, foreign.id))).statusCode, 404, "cross-tenant read is hidden");
      assert.equal((await take(await learnerAuth(linked), draft.id)).statusCode, 404, "drafts are not takeable");
      assert.equal((await take(await roleAuth(strangerTeacher.id, "TEACHER"), quiz.id, `?learnerId=${linked.learner.id}`)).statusCode, 403, "an unlinked adult cannot read on the learner's behalf");
      assert.equal((await take(await roleAuth(teacher.id, "TEACHER"), quiz.id, `?learnerId=${linked.learner.id}`)).statusCode, 200, "the linked teacher may read for the learner");
      assert.equal((await take(await roleAuth(teacher.id, "TEACHER"))).statusCode, 400, "an adult must name the learner");
    });

    await t.test("learner identity is bound to the token: a spoofed learnerId is refused", async () => {
      const spoof = await submit(await learnerAuth(linked), { learnerId: unlinked.learner.id, answers: correct });
      assert.equal(spoof.statusCode, 403, spoof.body);
      assert.equal(spoof.json().error, "learner_identity_mismatch");
      const rows = await db.select().from(quizSubmissions).where(eq(quizSubmissions.learnerId, unlinked.learner.id));
      assert.equal(rows.length, 0, "nothing was written for the spoofed learner");
      // Echoing the learner's OWN id (row id or users.id) is fine.
      const ownRow = await submit(await learnerAuth(linked), { learnerId: linked.learner.id, answers: correct });
      assert.equal(ownRow.statusCode, 201, ownRow.body);
      assert.equal(ownRow.json().score, 4);
      const ownUser = await submit(await learnerAuth(linked), { learnerId: linked.user.id, answers: correct });
      assert.equal(ownUser.statusCode, 201, ownUser.body);
      const subs = await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, quiz.id));
      assert.ok(subs.every((s) => s.learnerId === linked.learner.id));
    });

    await t.test("cross-tenant and unassigned submits are refused before any write", async () => {
      const before = (await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, quiz.id))).length;
      assert.equal((await submit(await learnerAuth(foreignKid, foreign.id), { answers: correct })).statusCode, 404);
      assert.equal((await submit(await learnerAuth(unlinked), { answers: correct })).statusCode, 404, "unassigned submit answers like an unknown quiz");
      const stranger = await submit(await roleAuth(strangerTeacher.id, "TEACHER"), { learnerId: linked.learner.id, answers: correct });
      assert.equal(stranger.statusCode, 403);
      const platform = await submit(await roleAuth(randomUUID(), "PLATFORM_ADMIN"), { learnerId: linked.learner.id, answers: correct });
      assert.equal(platform.statusCode, 403, "a tenant/platform role alone is not authorization to record learner evidence");
      const after = (await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, quiz.id))).length;
      assert.equal(after, before);
    });

    await t.test("duplicate, unknown and malformed answers are rejected and nothing is written", async () => {
      const before = (await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, quiz.id))).length;
      const auth = await learnerAuth(linked);
      const dup = await submit(auth, { answers: [...correct, { questionId: q1.id, response: "4" }] });
      assert.equal(dup.statusCode, 400, dup.body);
      assert.equal(dup.json().error, "duplicate_question");
      const unknown = await submit(auth, { answers: [{ questionId: randomUUID(), response: "4" }] });
      assert.equal(unknown.statusCode, 400);
      assert.equal(unknown.json().error, "unknown_question");
      const badType = await submit(auth, { answers: [{ questionId: q1.id, response: { correct: true } }] });
      assert.equal(badType.statusCode, 400);
      assert.equal(badType.json().error, "answer_type_invalid");
      const notOption = await submit(auth, { answers: [{ questionId: q1.id, response: "5" }] });
      assert.equal(notOption.statusCode, 400);
      assert.equal(notOption.json().error, "answer_not_an_option");
      const notArray = await submit(auth, { answers: { [q1.id]: "4" } });
      assert.equal(notArray.statusCode, 400);
      const stale = await submit(auth, { answers: correct, quizVersion: "quiz-take-v1:stale" });
      assert.equal(stale.statusCode, 409);
      assert.equal(stale.json().error, "quiz_version_changed");
      const after = (await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, quiz.id))).length;
      assert.equal(after, before, "no partial submission rows");
    });

    await t.test("every question is graded exactly once; unanswered = 0; totals bounded; response rows unique", async () => {
      const res = await submit(await learnerAuth(linked), { answers: [{ questionId: q1.id, response: "4" }] });
      assert.equal(res.statusCode, 201, res.body);
      const body = res.json() as any;
      assert.equal(body.score, 2);
      assert.equal(body.maxScore, 4);
      assert.equal(body.pctCorrect, 50);
      assert.equal(body.results.length, 3, "one result per authored question");
      const rows = await db.select().from(quizResponses).where(eq(quizResponses.submissionId, body.submissionId));
      assert.equal(rows.length, 3);
      assert.equal(new Set(rows.map((r) => r.questionId)).size, 3);
      // The database itself refuses a second row for the same question.
      await assert.rejects(
        db.insert(quizResponses).values({ tenantId: tenant.id, submissionId: body.submissionId, questionId: q1.id, response: "4", isCorrect: true, pointsEarned: 2 } as any),
        pgErrorMatches(/uq_quiz_responses_submission_question/),
      );
      await assert.rejects(
        db.update(quizSubmissions).set({ score: 99 } as any).where(eq(quizSubmissions.id, body.submissionId)),
        pgErrorMatches(/ck_quiz_submissions_score_bounds/),
      );
      const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, tenant.id), eq(auditEvents.eventType, "QUIZ_SUBMITTED"), eq(auditEvents.resourceId, body.submissionId)));
      assert.equal(audits.length, 1);
    });

    await t.test("Idempotency-Key replays the receipt; a different body under the same key conflicts; concurrent retries grade once", async () => {
      const auth = await learnerAuth(linked);
      const key = `k-${randomUUID()}`;
      const first = await submit(auth, { answers: correct }, { "idempotency-key": key });
      assert.equal(first.statusCode, 201, first.body);
      const replay = await submit(auth, { answers: correct }, { "idempotency-key": key });
      assert.equal(replay.statusCode, 200, replay.body);
      assert.equal(replay.json().submissionId, first.json().submissionId);
      assert.equal(replay.json().deduped, true);
      const conflict = await submit(auth, { answers: [{ questionId: q1.id, response: "3" }] }, { "idempotency-key": key });
      assert.equal(conflict.statusCode, 409);
      assert.equal(conflict.json().error, "idempotency_key_conflict");
      const subs = await db.select().from(quizSubmissions).where(and(eq(quizSubmissions.quizId, quiz.id), eq(quizSubmissions.submissionKey, key)));
      assert.equal(subs.length, 1);

      const raceKey = `race-${randomUUID()}`;
      const results = await Promise.all(Array.from({ length: 6 }, () => submit(auth, { answers: correct }, { "idempotency-key": raceKey })));
      const created = results.filter((r) => r.statusCode === 201);
      const okOrRetry = results.filter((r) => r.statusCode === 200 || r.statusCode === 409);
      assert.equal(created.length, 1, results.map((r) => r.statusCode).join(","));
      assert.equal(created.length + okOrRetry.length, 6);
      const raced = await db.select().from(quizSubmissions).where(and(eq(quizSubmissions.quizId, quiz.id), eq(quizSubmissions.submissionKey, raceKey)));
      assert.equal(raced.length, 1, "exactly one graded submission under the key");
      const receipts = await db.select().from(idempotencyKeys).where(and(eq(idempotencyKeys.tenantId, tenant.id), eq(idempotencyKeys.idempotencyKey, raceKey)));
      assert.equal(receipts.length, 1);
      // Mobile parity: a bad key shape is a 400, not a silent fallback.
      assert.equal((await submit(auth, { answers: correct }, { "idempotency-key": "bad key with spaces" })).statusCode, 400);
    });

    await t.test("the learner's own submission read is bound to the same actor and assignment rule", async () => {
      const auth = await learnerAuth(linked);
      const created = await submit(auth, { answers: correct });
      const id = created.json().submissionId;
      const own = await app.inject({ method: "GET", url: `/api/family/quizzes/${quiz.id}/submissions/${id}`, headers: auth });
      assert.equal(own.statusCode, 200, own.body);
      assert.equal(own.json().submission.id, id);
      assert.ok(own.json().results.every((r: any) => !("correctAnswer" in r)));
      // Another assigned learner cannot read it.
      assert.equal((await app.inject({ method: "GET", url: `/api/family/quizzes/${quiz.id}/submissions/${id}`, headers: await learnerAuth(classroomKid) })).statusCode, 404);
      // The author's results view is tenant-scoped.
      assert.equal((await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quiz.id}/results`, headers: await roleAuth(teacher.id, "TEACHER", foreign.id) })).statusCode, 404);
      assert.equal((await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${quiz.id}/results`, headers: await roleAuth(teacher.id, "TEACHER") })).statusCode, 200);
    });

    await t.test("a failed audit write rolls the submission back (no graded row without a trail)", async () => {
      const auth = await learnerAuth(linked);
      const before = (await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, quiz.id))).length;
      // Make the audit insert fail for this tenant via a transient trigger.
      // A real database-side fault (not a mocked db handle): the audit
      // insert for THIS tenant raises inside the submit transaction.
      await db.execute(sql.raw(`CREATE OR REPLACE FUNCTION qi_fail_audit() RETURNS trigger AS $$ BEGIN IF NEW.event_type = 'QUIZ_SUBMITTED' AND NEW.tenant_id = '${tenant.id}'::uuid THEN RAISE EXCEPTION 'injected audit failure'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`));
      await db.execute(sql`CREATE TRIGGER qi_fail_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION qi_fail_audit()`);
      try {
        const res = await submit(auth, { answers: correct });
        assert.equal(res.statusCode, 500, res.body);
      } finally {
        await db.execute(sql`DROP TRIGGER IF EXISTS qi_fail_audit ON audit_events`);
        await db.execute(sql`DROP FUNCTION IF EXISTS qi_fail_audit()`);
      }
      const after = (await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, quiz.id))).length;
      assert.equal(after, before, "the submission was rolled back with the failed audit");
    });
  } finally {
    await db.delete(quizResponses).where(eq(quizResponses.tenantId, tenant.id));
    await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, tenant.id));
    await db.delete(quizQuestions).where(eq(quizQuestions.tenantId, tenant.id));
    await db.delete(teacherQuizzes).where(eq(teacherQuizzes.tenantId, tenant.id));
    await db.delete(idempotencyKeys).where(eq(idempotencyKeys.tenantId, tenant.id));
    await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, room.id));
    await db.delete(classrooms).where(eq(classrooms.tenantId, tenant.id));
    await db.delete(schools).where(eq(schools.tenantId, tenant.id));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, tenant.id));
    // audit_events is append-only (WORM): rows stay, like every other suite.
    for (const tid of [tenant.id, foreign.id]) {
      await db.delete(learners).where(eq(learners.tenantId, tid));
      await db.delete(users).where(eq(users.tenantId, tid));
      await db.delete(tenants).where(eq(tenants.id, tid));
    }
    await app.close();
  }
});
