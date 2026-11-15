/**
 * O16 (owner accepted the recommended default on 2026-11-15) — guardians may
 * use the parent weekly-plan controls.
 *
 * The parent Curriculum hub calls five weekly-plan routes: the list, PATCH
 * correction, retry, withdraw and resolve-conflict. Each now admits a PARENT
 * caller who holds the learner — as its owner (learners.parent_id) or through
 * a live guardian seat — and refuses one whose seat was revoked. Plan
 * creation, the single-plan read and the learning-contexts list stay
 * teacher-only, and a teacher's own authority is unchanged.
 *
 * DB-gated: skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

let _shared: { app: any; db: any; ids: Record<string, string> } | null = null;
let _teardown: (() => Promise<void>) | null = null;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerWeeklyPlanRoutes } = await import("../src/routes/weekly-plans.js");
  const schema = await import("@aivo/db");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerWeeklyPlanRoutes(app);
  await app.ready();

  const [tenant] = await db.insert(schema.tenants).values({ name: `WkG ${RUN}`, type: "B2C_FAMILY" }).returning();
  const user = async (name: string, role: string, tag: string) =>
    (
      await db
        .insert(schema.users)
        .values({ tenantId: tenant.id, name, role, email: `wkg-${tag}-${RUN}@test.local` })
        .returning()
    )[0];
  const teacher = await user("WkG Teacher", "TEACHER", "t");
  const owner = await user("WkG Owner", "PARENT", "o");
  const coParent = await user("WkG CoParent", "PARENT", "c");
  const revoked = await user("WkG Revoked", "PARENT", "r");
  const stranger = await user("WkG Stranger", "PARENT", "s");
  const learnerUser = await user("WkG Learner", "LEARNER", "l");
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: owner.id, name: "WkG Learner", gradeLevel: "3" })
    .returning();
  await db.insert(schema.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: teacher.email,
    teacherUserId: teacher.id,
    invitedBy: owner.id,
    status: "ACCEPTED",
  });
  await db.insert(schema.learnerParents).values([
    {
      tenantId: tenant.id,
      learnerId: learner.id,
      userId: coParent.id,
      isPrimary: false,
      source: "family_invitation",
      status: "ACCEPTED",
      acceptedAt: new Date(),
    },
    {
      tenantId: tenant.id,
      learnerId: learner.id,
      userId: revoked.id,
      isPrimary: false,
      source: "family_invitation",
      status: "REVOKED",
    },
  ] as any);
  const [school] = await db.insert(schema.schools).values({ tenantId: tenant.id, name: `WkG School ${RUN}` }).returning();
  const [classroom] = await db
    .insert(schema.classrooms)
    .values({ schoolId: school.id, tenantId: tenant.id, name: "WkG Room", subject: "math", teacherId: teacher.id })
    .returning();

  const token = (sub: string, role: string) => signJWT({ sub, role, tenantId: tenant.id }, "10m");
  const ids: Record<string, string> = {
    learnerId: learner.id,
    classroomId: classroom.id,
    teacher: await token(teacher.id, "TEACHER"),
    owner: await token(owner.id, "PARENT"),
    coParent: await token(coParent.id, "PARENT"),
    revoked: await token(revoked.id, "PARENT"),
    stranger: await token(stranger.id, "PARENT"),
  };
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db, ids };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

async function teacherPlan(subject: string, extra: Record<string, unknown> = {}) {
  const { app, ids } = await bootstrap();
  const res = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacher}` },
    payload: { contextType: "LEARNER", contextId: ids.learnerId, subject, weekOf: today(), objectives: ["Count to 20"], ...extra },
  });
  assert.equal(res.statusCode, 201, res.body);
  return res.json().plan;
}

function list(token: string, contextType = "LEARNER", contextId?: string) {
  return bootstrap().then(({ app, ids }) =>
    app.inject({
      method: "GET",
      url: `/api/teacher/weekly-plans?contextType=${contextType}&contextId=${contextId ?? ids.learnerId}`,
      headers: { authorization: `Bearer ${token}` },
    }),
  );
}

test("O16: the learner's owner and an active guardian seat read the plan list as mutable", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  const plan = await teacherPlan(`reading-${RUN}`);
  for (const who of ["owner", "coParent"]) {
    const res = await list(ids[who]);
    assert.equal(res.statusCode, 200, `${who}: ${res.body}`);
    assert.ok(res.json().plans.some((p: any) => p.id === plan.id), who);
    assert.equal(res.json().readOnly, false, who);
  }
});

test("O16: a revoked seat and an unrelated parent are refused the list; a guardian never holds a classroom", { skip: SKIP }, async () => {
  const { ids } = await bootstrap();
  for (const who of ["revoked", "stranger"]) {
    const res = await list(ids[who]);
    assert.equal(res.statusCode, 404, who);
  }
  const room = await list(ids.owner, "CLASSROOM", ids.classroomId);
  assert.equal(room.statusCode, 404);
});

test("O16: a guardian seat may correct and withdraw; a revoked seat may not", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const plan = await teacherPlan(`science-${RUN}`);

  const denied = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${plan.id}/withdraw`,
    headers: { authorization: `Bearer ${ids.revoked}` },
    payload: { expectedRevision: plan.revision },
  });
  assert.equal(denied.statusCode, 404);

  const corrected = await app.inject({
    method: "PATCH",
    url: `/api/teacher/weekly-plans/${plan.id}`,
    headers: { authorization: `Bearer ${ids.coParent}` },
    payload: { expectedRevision: plan.revision, objectives: ["Count to 30"] },
  });
  assert.equal(corrected.statusCode, 200, corrected.body);
  const next = corrected.json().plan;
  assert.equal(next.revision, plan.revision + 1);

  const withdrawn = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${plan.id}/withdraw`,
    headers: { authorization: `Bearer ${ids.owner}` },
    payload: { expectedRevision: next.revision },
  });
  assert.equal(withdrawn.statusCode, 200, withdrawn.body);
  assert.equal(withdrawn.json().plan.state, "WITHDRAWN");
});

test("O16: retry and resolve-conflict admit a guardian seat (route reached, plan authorized)", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const plan = await teacherPlan(`art-${RUN}`);
  // A READY typed plan is not retryable: the 409 proves the guardian got
  // past authorization to the plan's own state rule (a refusal is 403/404).
  const retry = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${plan.id}/retry`,
    headers: { authorization: `Bearer ${ids.coParent}` },
    payload: { expectedRevision: plan.revision },
  });
  assert.equal(retry.statusCode, 409, retry.body);
  assert.equal(retry.json().error, "plan_not_retryable");

  const other = await teacherPlan(`music-${RUN}`);
  const resolve = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${plan.id}/resolve-conflict`,
    headers: { authorization: `Bearer ${ids.coParent}` },
    payload: {
      keepPlanId: plan.id,
      otherPlanId: other.id,
      expectedRevisions: { [plan.id]: plan.revision, [other.id]: other.revision },
    },
  });
  assert.notEqual(resolve.statusCode, 403, resolve.body);
  assert.notEqual(resolve.statusCode, 404, resolve.body);

  const revokedResolve = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${plan.id}/resolve-conflict`,
    headers: { authorization: `Bearer ${ids.revoked}` },
    payload: {
      keepPlanId: plan.id,
      otherPlanId: other.id,
      expectedRevisions: { [plan.id]: plan.revision, [other.id]: other.revision },
    },
  });
  assert.equal(revokedResolve.statusCode, 404);
});

test("O16: creation, the single-plan read and learning contexts stay teacher-only", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const plan = await teacherPlan(`history-${RUN}`);
  const create = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.owner}` },
    payload: { contextType: "LEARNER", contextId: ids.learnerId, subject: "geo", weekOf: today(), objectives: ["Maps"] },
  });
  assert.equal(create.statusCode, 403);
  const one = await app.inject({
    method: "GET",
    url: `/api/teacher/weekly-plans/${plan.id}`,
    headers: { authorization: `Bearer ${ids.owner}` },
  });
  assert.equal(one.statusCode, 403);
  const contexts = await app.inject({
    method: "GET",
    url: "/api/teacher/learning-contexts",
    headers: { authorization: `Bearer ${ids.coParent}` },
  });
  assert.equal(contexts.statusCode, 403);
});

test("O16: the teacher's own authority is unchanged (list, single read, classroom)", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const plan = await teacherPlan(`pe-${RUN}`);
  const res = await list(ids.teacher);
  assert.equal(res.statusCode, 200);
  assert.ok(res.json().plans.some((p: any) => p.id === plan.id));
  const one = await app.inject({
    method: "GET",
    url: `/api/teacher/weekly-plans/${plan.id}`,
    headers: { authorization: `Bearer ${ids.teacher}` },
  });
  assert.equal(one.statusCode, 200);
  const room = await list(ids.teacher, "CLASSROOM", ids.classroomId);
  assert.equal(room.statusCode, 200);
});
