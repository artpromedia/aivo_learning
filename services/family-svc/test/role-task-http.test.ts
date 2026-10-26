import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

test("task HTTP query, scope, serialization and continuation use current authenticated identity", { skip: dbSuiteSkip() }, async () => {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, createDb, closeDb, tenants, users, learners, learnerTeachers, teacherQuizzes, quizSubmissions } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTherapistRoutes(app);
  await app.ready();
  const tenantId = randomUUID(), teacherId = randomUUID(), otherTeacherId = randomUUID(), parentId = randomUUID(), learnerId = randomUUID(), learnerUserId = randomUUID(), quizId = randomUUID();
  try {
    await db.insert(tenants).values({ id: tenantId, name: "HTTP tasks", slug: `tasks-${tenantId}` });
    await db.insert(users).values([
      { id: teacherId, tenantId, name: "Teacher", email: `${teacherId}@example.test`, role: "TEACHER" },
      { id: otherTeacherId, tenantId, name: "Other", email: `${otherTeacherId}@example.test`, role: "TEACHER" },
      { id: parentId, tenantId, name: "Parent", email: `${parentId}@example.test`, role: "PARENT" },
      { id: learnerUserId, tenantId, name: "Learner", role: "LEARNER" },
    ]);
    await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "HTTP Learner", parentId });
    await db.insert(learnerTeachers).values({ tenantId, learnerId, teacherUserId: teacherId, teacherEmail: `${teacherId}@example.test`, invitedBy: parentId, status: "ACCEPTED" });
    await db.insert(teacherQuizzes).values({ id: quizId, tenantId, teacherUserId: teacherId, title: "HTTP fixture", status: "published" });
    const at = new Date("2026-01-01T12:00:00.000Z");
    const submissionIds = [randomUUID(), randomUUID(), randomUUID()];
    await db.insert(quizSubmissions).values(submissionIds.map((id) => ({ id, tenantId, quizId, learnerId, status: "submitted", submittedAt: at })));
    const token = await signJWT({ sub: teacherId, tenantId, role: "TEACHER" }, "5m");
    const headers = { authorization: `Bearer ${token}` };
    const read = (query: string, h = headers) => app.inject({ method: "GET", url: `/api/family/tasks?${query}`, headers: h });
    assert.equal((await read("role=teacher", {} as any)).statusCode, 401);
    assert.equal((await read("role=caregiver")).statusCode, 403);
    const malformed = { authorization: `Bearer ${await signJWT({ sub: "malformed-principal", tenantId, role: "TEACHER" }, "5m")}` };
    assert.equal((await read("role=teacher", malformed)).statusCode, 403);
    assert.equal((await read("role=teacher&limit=201")).statusCode, 400);
    assert.equal((await read("role=teacher&learnerId=invalid")).statusCode, 400);
    assert.equal((await read(`role=teacher&learnerId=${randomUUID()}`)).statusCode, 403);
    const first = await read(`role=teacher&learnerId=${learnerId}&kind=grading_due&limit=1`);
    assert.equal(first.statusCode, 200, first.body);
    const body = first.json<any>();
    assert.equal(first.headers["cache-control"], "private, no-store");
    assert.equal(body.contractVersion, "role-tasks/2");
    assert.equal(body.scope.learnerId, learnerId);
    assert.equal(body.pagination.consistency, "live-keyset");
    assert.equal(body.tasks.length, 1);
    assert.equal(body.coverage[0].complete, false);
    assert.equal(body.coverage[0].totalCount, null);
    assert.equal(body.coverage[0].returnedCount, 1);
    assert.ok(body.coverage[0].nextCursor);
    assert.equal(body.tasks[0].native, undefined);
    assert.equal(body.tasks[0].actions[0].native, undefined, "no nonexistent native submission screen");
    const cursor = encodeURIComponent(body.coverage[0].nextCursor);
    const next = await read(`role=teacher&learnerId=${learnerId}&kind=grading_due&limit=1&cursor=${cursor}`);
    assert.equal(next.statusCode, 200, next.body);
    assert.notEqual(next.json<any>().tasks[0].id, body.tasks[0].id);
    const other = { authorization: `Bearer ${await signJWT({ sub: otherTeacherId, tenantId, role: "TEACHER" }, "5m")}` };
    assert.equal((await read(`role=teacher&learnerId=${learnerId}&kind=grading_due&cursor=${cursor}`, other)).statusCode, 400);
    assert.equal((await read(`role=teacher&cursor=${cursor}`)).statusCode, 400);
    assert.equal((await read("role=teacher&kind=goal_review_due")).statusCode, 400);
    const runtimeUrl = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
    assert.ok(runtimeUrl, "Explicit non-bypassing runtime connection is required for this integration check");
    const runtimeDb = createDb(runtimeUrl);
    const runtimeApp = Fastify({ logger: false });
    (runtimeApp as any).db = runtimeDb;
    try {
      const { sql, eq } = await import("drizzle-orm");
      const roles = await runtimeDb.execute(sql`select current_user as name, rolsuper, rolbypassrls from pg_roles where rolname = current_user`);
      assert.equal((roles as any)[0].name, "app_runtime");
      assert.equal((roles as any)[0].rolsuper, false);
      assert.equal((roles as any)[0].rolbypassrls, false);
      assert.equal((await runtimeDb.select().from(learners).where(eq(learners.id, learnerId))).length, 0);
      await registerTherapistRoutes(runtimeApp);
      await runtimeApp.ready();
      const visible = await runtimeApp.inject({ method: "GET", url: `/api/family/tasks?role=teacher&learnerId=${learnerId}&kind=grading_due&limit=1`, headers });
      assert.equal(visible.statusCode, 200, visible.body);
      assert.equal(visible.json<any>().tasks[0].learnerName, "HTTP Learner", "protected name hydration uses the current principal context");
      assert.equal((await runtimeDb.select().from(learners).where(eq(learners.id, learnerId))).length, 0, "the request must not leave tenant context on the pool");
    } finally { await runtimeApp.close(); await closeDb(runtimeDb); }
  } finally { await app.close(); await teardown(); }
});
