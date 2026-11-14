/**
 * B15 — the complete teacher quiz question builder contract: PATCH (edit),
 * reorder, duplicate and guarded delete. Real Postgres, real route auth.
 *
 * Invariants proven here:
 *   - author + tenant scoping on every mutation (another teacher / tenant → 404);
 *   - every mutation bumps the quiz version; a stale If-Match is a 412; a
 *     learner's in-flight take with the old quizVersion gets 409 on submit;
 *   - the resulting ordering is always a complete, unique permutation;
 *   - published-attempt snapshots are immutable: a question with recorded
 *     responses cannot be edited or deleted (409 question_has_submissions),
 *     and historical submissions keep their exact rows and totals;
 *   - duplicate inserts right after the source and replays on Idempotency-Key.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

test("quiz question builder: edit, reorder, duplicate, delete with version guards and immutable snapshots", { skip: SKIP }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, learnerTeachers, teacherQuizzes, quizQuestions, quizSubmissions, quizResponses, idempotencyKeys } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  await app.ready();
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db.insert(tenants).values({ name: `qb-${suffix}`, type: "B2B_DISTRICT" } as any).returning();
  const [foreign] = await db.insert(tenants).values({ name: `qb-f-${suffix}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: tenant.id, name: "T", role: "TEACHER", email: `qb-t-${suffix}@test.local` } as any).returning();
  const [other] = await db.insert(users).values({ tenantId: tenant.id, name: "O", role: "TEACHER", email: `qb-o-${suffix}@test.local` } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "P", role: "PARENT", email: `qb-p-${suffix}@test.local` } as any).returning();
  const [learnerUser] = await db.insert(users).values({ tenantId: tenant.id, name: "L", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "L" } as any).returning();
  await db.insert(learnerTeachers).values({ tenantId: tenant.id, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED", acceptedAt: new Date() } as any);
  const auth = { authorization: `Bearer ${await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id }, "5m")}` };
  const otherAuth = { authorization: `Bearer ${await signJWT({ sub: other.id, role: "TEACHER", tenantId: tenant.id }, "5m")}` };
  const foreignAuth = { authorization: `Bearer ${await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: foreign.id }, "5m")}` };
  const learnerAuth = { authorization: `Bearer ${await signJWT({ sub: learnerUser.id, role: "LEARNER", tenantId: tenant.id }, "5m")}` };

  const created = await app.inject({ method: "POST", url: "/api/family/teacher/quizzes", headers: auth, payload: { title: "Builder" } });
  const quizId = created.json().quiz.id as string;
  const add = (payload: Record<string, unknown>, headers: Record<string, string> = {}) => app.inject({ method: "POST", url: `/api/family/teacher/quizzes/${quizId}/questions`, headers: { ...auth, ...headers }, payload });
  const patch = (id: string, payload: Record<string, unknown>, headers: Record<string, string> = {}) => app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${quizId}/questions/${id}`, headers: { ...auth, ...headers }, payload });
  const reorder = (order: unknown, headers: Record<string, string> = {}) => app.inject({ method: "POST", url: `/api/family/teacher/quizzes/${quizId}/questions/reorder`, headers: { ...auth, ...headers }, payload: { order } });
  const duplicate = (id: string, headers: Record<string, string> = {}) => app.inject({ method: "POST", url: `/api/family/teacher/quizzes/${quizId}/questions/${id}/duplicate`, headers: { ...auth, ...headers } });
  const del = (id: string, headers: Record<string, string> = {}) => app.inject({ method: "DELETE", url: `/api/family/teacher/quizzes/${quizId}/questions/${id}`, headers: { ...auth, ...headers } });
  const quizVersion = async () => (await db.select().from(teacherQuizzes).where(eq(teacherQuizzes.id, quizId)))[0].updatedAt.toISOString();
  const ordered = async () => (await db.select().from(quizQuestions).where(eq(quizQuestions.quizId, quizId)).orderBy(quizQuestions.sortOrder, quizQuestions.id)).map((q) => ({ id: q.id, sortOrder: q.sortOrder, prompt: q.prompt }));

  try {
    let q1 = "", q2 = "", q3 = "";
    await t.test("create validates the key against the type and appends in order", async () => {
      const bad = await add({ type: "multiple_choice", prompt: "2+2", options: ["3", "4"], correctAnswer: "5" });
      assert.equal(bad.statusCode, 400);
      assert.equal(bad.json().error, "correctAnswer_not_an_option");
      assert.equal((await add({ type: "true_false", prompt: "x", correctAnswer: "maybe" })).json().error, "correctAnswer_invalid");
      assert.equal((await add({ type: "short_answer", prompt: "x", correctAnswer: "y", points: 0 })).json().error, "points_invalid");
      const v0 = await quizVersion();
      q1 = (await add({ type: "multiple_choice", prompt: "Q1", options: ["3", "4"], correctAnswer: "4", points: 2 })).json().question.id;
      q2 = (await add({ type: "true_false", prompt: "Q2", correctAnswer: "true" })).json().question.id;
      const third = await add({ type: "short_answer", prompt: "Q3", correctAnswer: "water|h2o" });
      assert.equal(third.statusCode, 201, third.body);
      q3 = third.json().question.id;
      assert.deepEqual((await ordered()).map((q) => q.sortOrder), [0, 1, 2], "appended in order (the old create wrote 0/1 only)");
      assert.notEqual(await quizVersion(), v0, "creating a question bumps the quiz version");
      assert.equal(third.json().version, await quizVersion());
    });

    await t.test("PATCH edits with author/tenant scope and a version guard", async () => {
      const version = await quizVersion();
      assert.equal((await patch(q1, { prompt: "Q1 edited" }, otherAuth)).statusCode, 404, "another author cannot edit");
      assert.equal((await patch(q1, { prompt: "Q1 edited" }, foreignAuth)).statusCode, 404, "another tenant cannot edit");
      assert.equal((await patch(q1, { prompt: "Q1 edited" }, learnerAuth)).statusCode, 403);
      const stale = await patch(q1, { prompt: "Q1 edited" }, { "if-match": `"2000-01-01T00:00:00.000Z"` });
      assert.equal(stale.statusCode, 412, stale.body);
      assert.equal(stale.json().error, "version_conflict");
      assert.equal((await patch(q1, {})).statusCode, 400, "no editable fields");
      const invalid = await patch(q1, { correctAnswer: "7" });
      assert.equal(invalid.statusCode, 400, invalid.body);
      assert.equal(invalid.json().error, "correctAnswer_not_an_option");
      const ok = await patch(q1, { prompt: "Q1 edited", options: ["3", "4", "5"], correctAnswer: "5", points: 3 }, { "if-match": `"${version}"` });
      assert.equal(ok.statusCode, 200, ok.body);
      assert.equal(ok.json().question.prompt, "Q1 edited");
      assert.equal(ok.json().question.correctAnswer, "5");
      assert.notEqual(ok.json().version, version, "edit bumped the quiz version");
      // The learner-facing take version changed too: a stale in-flight take cannot submit.
      await app.inject({ method: "PATCH", url: `/api/family/teacher/quizzes/${quizId}`, headers: auth, payload: { status: "published" } });
      const take = await app.inject({ method: "GET", url: `/api/family/quizzes/${quizId}`, headers: learnerAuth });
      assert.equal(take.statusCode, 200, take.body);
      const takeVersion = take.json().quizVersion as string;
      const v2 = await quizVersion();
      await patch(q2, { prompt: "Q2 edited" }, { "if-match": `"${v2}"` });
      const staleSubmit = await app.inject({ method: "POST", url: `/api/family/quizzes/${quizId}/submit`, headers: learnerAuth, payload: { quizVersion: takeVersion, answers: [] } });
      assert.equal(staleSubmit.statusCode, 409, staleSubmit.body);
      assert.equal(staleSubmit.json().error, "quiz_version_changed");
    });

    await t.test("reorder requires a complete unique permutation of this quiz's questions", async () => {
      assert.equal((await reorder([q1, q1, q2])).statusCode, 400, "duplicate id");
      assert.equal((await reorder([q1, q2])).json().error, "order_incomplete");
      assert.equal((await reorder([q1, q2, randomUUID()])).json().error, "order_incomplete");
      assert.equal((await reorder("nope")).statusCode, 400);
      const ok = await reorder([q3, q1, q2]);
      assert.equal(ok.statusCode, 200, ok.body);
      assert.deepEqual((await ordered()).map((q) => q.id), [q3, q1, q2]);
      assert.deepEqual((await ordered()).map((q) => q.sortOrder), [0, 1, 2]);
      assert.equal((await reorder([q1, q2, q3], otherAuth)).statusCode, 404);
    });

    await t.test("duplicate inserts right after the source, copies the key, replays on Idempotency-Key", async () => {
      const key = `dup-${randomUUID()}`;
      const dup = await duplicate(q1, { "idempotency-key": key });
      assert.equal(dup.statusCode, 201, dup.body);
      const copyId = dup.json().question.id as string;
      assert.equal(dup.json().question.correctAnswer, "5");
      assert.deepEqual((await ordered()).map((q) => q.id), [q3, q1, copyId, q2], "inserted directly after its source");
      assert.deepEqual((await ordered()).map((q) => q.sortOrder), [0, 1, 2, 3], "ordering stays unique and dense");
      const replay = await duplicate(q1, { "idempotency-key": key });
      assert.equal(replay.statusCode, 200);
      assert.equal(replay.json().question.id, copyId);
      assert.equal(replay.json().deduped, true);
      assert.equal((await ordered()).length, 4, "replay created nothing");
      assert.equal((await duplicate(randomUUID())).statusCode, 404);
      assert.equal((await duplicate(q1, otherAuth)).statusCode, 404);
      // Clean the copy so the submission below has three questions.
      assert.equal((await del(copyId)).statusCode, 200);
      assert.deepEqual((await ordered()).map((q) => q.id), [q3, q1, q2]);
    });

    await t.test("a question with recorded responses is immutable: edit/delete 409, history preserved", async () => {
      const take = await app.inject({ method: "GET", url: `/api/family/quizzes/${quizId}`, headers: learnerAuth });
      const submit = await app.inject({ method: "POST", url: `/api/family/quizzes/${quizId}/submit`, headers: learnerAuth, payload: { quizVersion: take.json().quizVersion, answers: [{ questionId: q1, response: "5" }, { questionId: q2, response: "true" }, { questionId: q3, response: "water" }] } });
      assert.equal(submit.statusCode, 201, submit.body);
      const submissionId = submit.json().submissionId as string;
      assert.equal(submit.json().score, 5);
      const edit = await patch(q1, { correctAnswer: "4" });
      assert.equal(edit.statusCode, 409, edit.body);
      assert.equal(edit.json().error, "question_has_submissions");
      assert.equal(edit.json().recovery, "duplicate");
      const remove = await del(q1);
      assert.equal(remove.statusCode, 409);
      assert.equal(remove.json().error, "question_has_submissions");
      // The historical submission is byte-for-byte intact.
      const [sub] = await db.select().from(quizSubmissions).where(eq(quizSubmissions.id, submissionId));
      assert.equal(sub.score, 5);
      const rows = await db.select().from(quizResponses).where(eq(quizResponses.submissionId, submissionId));
      assert.equal(rows.length, 3);
      const [q1row] = await db.select().from(quizQuestions).where(eq(quizQuestions.id, q1));
      assert.equal(q1row.correctAnswer, "5", "the graded key did not change under the submission");
      // Reordering is still allowed (it does not change grading) and the
      // author may duplicate to author a changed version.
      assert.equal((await reorder([q1, q2, q3])).statusCode, 200);
      const dup = await duplicate(q1);
      assert.equal(dup.statusCode, 201);
      assert.equal((await patch(dup.json().question.id, { correctAnswer: "4" })).statusCode, 200, "the copy is editable");
    });
  } finally {
    await db.delete(quizResponses).where(eq(quizResponses.tenantId, tenant.id));
    await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, tenant.id));
    await db.delete(quizQuestions).where(eq(quizQuestions.tenantId, tenant.id));
    await db.delete(teacherQuizzes).where(eq(teacherQuizzes.tenantId, tenant.id));
    await db.delete(idempotencyKeys).where(eq(idempotencyKeys.tenantId, tenant.id));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, tenant.id));
    for (const tid of [tenant.id, foreign.id]) {
      await db.delete(learners).where(eq(learners.tenantId, tid));
      await db.delete(users).where(eq(users.tenantId, tid));
      await db.delete(tenants).where(eq(tenants.id, tid));
    }
    await app.close();
  }
});
