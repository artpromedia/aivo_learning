/** Exact pending-submission review: real route auth, Postgres, locking and retry receipts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DB_CERTIFICATION_REQUIRED, dbSuiteSkip, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

test("teacher submission review is exact, authorized, versioned, atomic and replay-safe", { skip: SKIP }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const tables = await import("@aivo/db");
  const { createDb, tenants, users, learners, learnerTeachers, teacherQuizzes, quizQuestions, quizSubmissions, quizResponses, auditEvents, idempotencyKeys } = tables;
  const { eq, and, sql } = await import("drizzle-orm");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  await app.ready();
  const suffix = randomUUID();
  const [tenant] = await db.insert(tenants).values({ name: `quiz-review-${suffix}`, type: "B2B_DISTRICT" } as any).returning();
  const [foreignTenant] = await db.insert(tenants).values({ name: `quiz-review-foreign-${suffix}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db.insert(users).values({ tenantId: tenant.id, name: "Review Teacher", role: "TEACHER", email: `review-${suffix}@example.test` } as any).returning();
  const [otherTeacher] = await db.insert(users).values({ tenantId: tenant.id, name: "Other Teacher", role: "TEACHER", email: `review-other-${suffix}@example.test` } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "Review Parent", role: "PARENT", email: `review-parent-${suffix}@example.test` } as any).returning();
  const [learnerUser] = await db.insert(users).values({ tenantId: tenant.id, name: "Review Learner", role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Review Learner" } as any).returning();
  const [link] = await db.insert(learnerTeachers).values({ tenantId: tenant.id, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id, status: "ACCEPTED", acceptedAt: new Date() } as any).returning();
  const [quiz] = await db.insert(teacherQuizzes).values({ tenantId: tenant.id, teacherUserId: teacher.id, title: "Existing pending review", status: "published" } as any).returning();
  const authored = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const questions = await db.insert(quizQuestions).values([
    { tenantId: tenant.id, quizId: quiz.id, type: "short_answer", prompt: "Explain your reasoning", correctAnswer: "recorded answer", points: 2, sortOrder: 0, createdAt: authored },
    { tenantId: tenant.id, quizId: quiz.id, type: "true_false", prompt: "A second response", correctAnswer: "true", points: 2, sortOrder: 1, createdAt: authored },
  ] as any).returning();
  const authFor = async (sub = teacher.id, tenantId = tenant.id, role = "TEACHER") => ({ authorization: `Bearer ${await signJWT({ sub, tenantId, role }, "5m")}` });
  const auth = await authFor();
  const pending = async (overrides: Record<string, unknown> = {}) => {
    const [submission] = await db.insert(quizSubmissions).values({ tenantId: tenant.id, quizId: quiz.id, learnerId: learner.id, status: "submitted", maxScore: 4, submittedAt: new Date(Date.now() - 60 * 60 * 1000), ...overrides } as any).returning();
    const responses = await db.insert(quizResponses).values(questions.map((q) => ({ tenantId: tenant.id, submissionId: submission.id, questionId: q.id, response: q.type === "true_false" ? "true" : "Learner response" } as any))).returning();
    return { submission, responses };
  };
  const url = (id: string) => `/api/family/teacher/quizzes/${quiz.id}/submissions/${id}`;
  const read = async (id: string, headers: any = auth) => app.inject({ method: "GET", url: url(id), headers });
  const review = async (record: Awaited<ReturnType<typeof pending>>, version: string, key: string, options: { scores?: any[]; headers?: any } = {}) => app.inject({
    method: "POST", url: `${url(record.submission.id)}/review`,
    headers: { ...auth, "if-match": `"${version}"`, "idempotency-key": key, ...options.headers },
    payload: { scores: options.scores ?? record.responses.map((r, i) => ({ responseId: r.id, pointsEarned: i === 0 ? 1 : 2 })) },
  });
  const persisted = async (id: string) => (await db.select().from(quizSubmissions).where(eq(quizSubmissions.id, id)))[0];

  try {
    await t.test("exact detail names the requested learner, submission and answer rows", async () => {
      const record = await pending();
      const res = await read(record.submission.id);
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.learner.id, learner.id);
      assert.equal(body.submission.id, record.submission.id);
      assert.deepEqual(body.responses.map((r: any) => r.id).sort(), record.responses.map((r) => r.id).sort());
      assert.equal(body.canReview, true);
      assert.equal(body.questionSource, "current_authored_questions");
      assert.equal(res.headers.etag, `"${body.version}"`);
      assert.equal(res.headers["cache-control"], "private, no-store");
      assert.equal((await read(record.submission.id, {})).statusCode, 401);
      assert.equal((await read(record.submission.id, await authFor(otherTeacher.id))).statusCode, 404);
      assert.equal((await read(record.submission.id, await authFor(teacher.id, foreignTenant.id))).statusCode, 404);
      assert.equal((await read(record.submission.id, await authFor(teacher.id, tenant.id, "PARENT"))).statusCode, 403);
      assert.equal((await review(record, body.version, randomUUID(), { headers: await authFor(otherTeacher.id) })).statusCode, 404);
      assert.equal((await review(record, body.version, randomUUID(), { headers: await authFor(teacher.id, foreignTenant.id) })).statusCode, 404);
      assert.equal((await review(record, body.version, randomUUID(), { headers: await authFor(teacher.id, tenant.id, "PARENT") })).statusCode, 403);
      assert.equal((await read(randomUUID())).statusCode, 404);
      assert.equal((await app.inject({ method: "GET", url: `/api/family/teacher/quizzes/${randomUUID()}/submissions/${record.submission.id}`, headers: auth })).statusCode, 404);
    });

    await t.test("exact read and review work on the non-bypassing app_runtime RLS role", async (rt) => {
      let runtimeDb: ReturnType<typeof createDb> | undefined;
      let runtimeApp: ReturnType<typeof Fastify> | undefined;
      try {
        try {
          const fallback = new URL(process.env.DATABASE_URL!);
          fallback.username = "app_runtime";
          fallback.password = "";
          if (DB_CERTIFICATION_REQUIRED && !process.env.AIVO_RLS_RUNTIME_DATABASE_URL)
            throw new Error("DB certification requires explicitly provisioned AIVO_RLS_RUNTIME_DATABASE_URL");
          runtimeDb = createDb(process.env.AIVO_RLS_RUNTIME_DATABASE_URL ?? fallback.toString());
          const roles = await runtimeDb.execute(sql`select current_user as name, r.rolsuper, r.rolbypassrls,
            (select tableowner from pg_tables where schemaname = 'public' and tablename = 'learners') as owner
            from pg_roles r where r.rolname = current_user`);
          const role = (roles as any)[0];
          if (role.name !== "app_runtime" || role.rolsuper || role.rolbypassrls || role.owner === role.name)
            throw new Error("app_runtime must be a non-owner, non-bypassing role");
        } catch (error) {
          const reason = "RLS submission-review prerequisite unavailable: " + (error as Error).message;
          if (DB_CERTIFICATION_REQUIRED) prerequisiteSkipOrFail(reason);
          return rt.skip(reason);
        }
        const hidden = await runtimeDb!.select({ id: learners.id }).from(learners).where(eq(learners.id, learner.id));
        assert.equal(hidden.length, 0, "the runtime connection must really enforce unscoped learner RLS");
        runtimeApp = Fastify({ logger: false });
        (runtimeApp as any).db = runtimeDb;
        await registerTeacherQuizRoutes(runtimeApp);
        await runtimeApp.ready();
        const record = await pending();
        const detail = await runtimeApp.inject({ method: "GET", url: url(record.submission.id), headers: auth });
        assert.equal(detail.statusCode, 200, detail.body);
        assert.equal(detail.json<any>().learner.id, learner.id);
        const version = detail.json<any>().version;
        const request = { method: "POST" as const, url: url(record.submission.id) + "/review",
          headers: { ...auth, "if-match": version, "idempotency-key": randomUUID() },
          payload: { scores: record.responses.map((r) => ({ responseId: r.id, pointsEarned: 1 })) } };
        const saved = await runtimeApp.inject(request);
        assert.equal(saved.statusCode, 200, saved.body);
        const replay = await runtimeApp.inject(request);
        assert.equal(replay.statusCode, 200, replay.body);
        assert.equal(replay.json<any>().deduped, true);
        await db.update(learnerTeachers).set({ status: "REVOKED" } as any).where(eq(learnerTeachers.id, link.id));
        try {
          assert.equal((await runtimeApp.inject({ method: "GET", url: url(record.submission.id), headers: auth })).statusCode, 403);
          assert.equal((await runtimeApp.inject(request)).statusCode, 403);
        } finally {
          await db.update(learnerTeachers).set({ status: "ACCEPTED" } as any).where(eq(learnerTeachers.id, link.id));
        }
      } finally {
        await runtimeApp?.close();
        await tables.closeDb(runtimeDb);
      }
    });

    await t.test("explicit points persist, emit one audit, clear pending and replay the same receipt", async () => {
      const record = await pending();
      const version = (await read(record.submission.id)).json<any>().version;
      const key = randomUUID();
      const first = await review(record, version, key);
      assert.equal(first.statusCode, 200, first.body);
      const body = first.json<any>();
      assert.equal(body.submission.score, 3);
      assert.equal(body.submission.maxScore, 4);
      assert.equal(body.submission.pctCorrect, 75);
      assert.equal(body.submission.status, "graded");
      assert.equal(body.deduped, false);
      assert.ok(body.submission.gradedAt);
      assert.equal((await read(record.submission.id)).json<any>().version, body.version);
      assert.equal((await read(record.submission.id)).json<any>().canReview, false);
      const second = await review(record, version, key);
      assert.equal(second.statusCode, 200, second.body);
      assert.equal(second.json<any>().deduped, true);
      assert.equal(second.json<any>().submission.gradedAt, body.submission.gradedAt);
      const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, tenant.id), eq(auditEvents.resourceId, record.submission.id), eq(auditEvents.eventType, "GRADE_RECORDED")));
      assert.equal(audits.length, 1);
      assert.ok(!JSON.stringify(audits[0].details).includes("Learner response"));
      const conflict = await review(record, version, key, { scores: record.responses.map((r) => ({ responseId: r.id, pointsEarned: 0 })) });
      assert.equal(conflict.statusCode, 409);
      assert.equal(conflict.json<any>().error, "idempotency_key_conflict");
    });

    await t.test("missing precondition, invalid/missing response scores and over-max awards do not mutate", async () => {
      const record = await pending();
      const version = (await read(record.submission.id)).json<any>().version;
      const noVersion = await app.inject({ method: "POST", url: `${url(record.submission.id)}/review`, headers: { ...auth, "idempotency-key": randomUUID() }, payload: { scores: [] } });
      assert.equal(noVersion.statusCode, 428);
      const noKey = await app.inject({ method: "POST", url: `${url(record.submission.id)}/review`, headers: { ...auth, "if-match": version }, payload: { scores: [] } });
      assert.equal(noKey.statusCode, 400);
      assert.equal((await review(record, version, randomUUID(), { scores: [] })).statusCode, 400);
      assert.equal((await review(record, version, randomUUID(), { scores: [{ responseId: record.responses[0].id, pointsEarned: 1 }, { responseId: record.responses[0].id, pointsEarned: 1 }] })).statusCode, 400);
      assert.equal((await review(record, version, randomUUID(), { scores: record.responses.map((r) => ({ responseId: r.id, pointsEarned: 3 })) })).statusCode, 400);
      assert.equal((await persisted(record.submission.id)).gradedAt, null);
      assert.equal((await persisted(record.submission.id)).score, 0);
    });

    await t.test("stale authored questions produce a version conflict and incompatible denominator is refused", async () => {
      const record = await pending();
      const version = (await read(record.submission.id)).json<any>().version;
      await db.update(quizQuestions).set({ prompt: "Changed after the review screen loaded" }).where(eq(quizQuestions.id, questions[0].id));
      const stale = await review(record, version, randomUUID());
      assert.equal(stale.statusCode, 412, stale.body);
      assert.equal(stale.json<any>().error, "version_conflict");
      assert.equal((await persisted(record.submission.id)).gradedAt, null);
      const incompatible = await pending({ maxScore: 99 });
      const incompatibleRead = (await read(incompatible.submission.id)).json<any>();
      assert.equal(incompatibleRead.canReview, false);
      assert.equal(incompatibleRead.reviewBlockedReason, "question_set_changed");
      const current = incompatibleRead.version;
      const drift = await review(incompatible, current, randomUUID());
      assert.equal(drift.statusCode, 409);
      assert.equal(drift.json<any>().error, "question_set_changed");
    });

    await t.test("normal auto-graded and unsubmitted records cannot be reopened", async () => {
      for (const fields of [{ status: "graded", gradedAt: new Date(), score: 4, pctCorrect: 100 }, { status: "in_progress", submittedAt: null }]) {
        const record = await pending(fields);
        const detail = (await read(record.submission.id)).json<any>();
        assert.equal(detail.canReview, false);
        const res = await review(record, detail.version, randomUUID());
        assert.equal(res.statusCode, 409, res.body);
        assert.equal(res.json<any>().error, "submission_not_pending");
        assert.equal((await persisted(record.submission.id)).status, fields.status);
      }
    });

    await t.test("concurrent retries persist only one grade and one audit", async () => {
      const record = await pending();
      const version = (await read(record.submission.id)).json<any>().version;
      const key = randomUUID();
      const results = await Promise.all([review(record, version, key), review(record, version, key)]);
      assert.ok(results.every((r) => r.statusCode === 200), results.map((r) => r.body).join("\n"));
      assert.deepEqual(results.map((r) => r.json<any>().deduped).sort(), [false, true]);
      const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, tenant.id), eq(auditEvents.resourceId, record.submission.id), eq(auditEvents.eventType, "GRADE_RECORDED")));
      assert.equal(audits.length, 1);
    });

    await t.test("an audit failure rolls back the grade and retry receipt", async () => {
      const record = await pending();
      const version = (await read(record.submission.id)).json<any>().version;
      const key = randomUUID();
      const originalTransaction = db.transaction.bind(db);
      const wrap = (tx: any): any => new Proxy(tx, {
        get(target, property) {
          if (property === "insert") return (table: any) => { if (table === auditEvents) throw new Error("injected audit storage failure"); return target.insert(table); };
          if (property === "transaction") return (callback: any) => target.transaction((inner: any) => callback(wrap(inner)));
          const value = Reflect.get(target, property, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      (db as any).transaction = (callback: any) => originalTransaction((tx) => callback(wrap(tx)));
      try {
        const failed = await review(record, version, key);
        assert.equal(failed.statusCode, 500, failed.body);
      } finally { (db as any).transaction = originalTransaction; }
      assert.equal((await persisted(record.submission.id)).gradedAt, null);
      assert.equal((await persisted(record.submission.id)).score, 0);
      const receipts = await db.select().from(idempotencyKeys).where(and(eq(idempotencyKeys.tenantId, tenant.id), eq(idempotencyKeys.idempotencyKey, key)));
      assert.equal(receipts.length, 0);
      const retry = await review(record, version, key);
      assert.equal(retry.statusCode, 200, retry.body);
    });

    await t.test("revoked access denies exact reads and cached-receipt replay", async () => {
      const record = await pending();
      const version = (await read(record.submission.id)).json<any>().version;
      const key = randomUUID();
      assert.equal((await review(record, version, key)).statusCode, 200);
      await db.update(learnerTeachers).set({ status: "REVOKED" } as any).where(eq(learnerTeachers.id, link.id));
      assert.equal((await read(record.submission.id)).statusCode, 403);
      assert.equal((await review(record, version, key)).statusCode, 403);
    });
  } finally {
    await db.delete(idempotencyKeys).where(eq(idempotencyKeys.tenantId, tenant.id));
    await db.delete(quizResponses).where(eq(quizResponses.tenantId, tenant.id));
    await db.delete(quizSubmissions).where(eq(quizSubmissions.tenantId, tenant.id));
    await db.delete(quizQuestions).where(eq(quizQuestions.tenantId, tenant.id));
    await db.delete(teacherQuizzes).where(eq(teacherQuizzes.tenantId, tenant.id));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, tenant.id));
    await db.delete(learners).where(eq(learners.tenantId, tenant.id));
    await db.delete(users).where(eq(users.tenantId, tenant.id));
    await db.delete(tenants).where(eq(tenants.id, tenant.id));
    await db.delete(tenants).where(eq(tenants.id, foreignTenant.id));
    await app.close();
  }
});
