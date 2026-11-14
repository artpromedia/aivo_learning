/**
 * CC-14/D07 — direct weekly lesson plans against real Postgres.
 *
 * Pins the operating-model truths: authority is the actor→scope
 * relationship (an unrelated teacher reads 404 — no LMS, no upload-derived
 * access); typed objectives + a week validate straight to READY with no
 * approval step; a missing week is a NEEDS_CORRECTION naming EXACTLY that
 * field and correcting it activates the plan; overlaps land CONFLICT and
 * resolve only by an explicit pick (newest never silently wins);
 * SUPERSEDED/WITHDRAWN are terminal — a late correction cannot reactivate
 * them; ACTIVE/SCHEDULED/EXPIRED derive from the week window at read time
 * so an expired plan can never read as current.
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

function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

/**
 * A DIFFERENT calendar day inside the SAME Mon–Sun week as today (UTC), so an
 * overlap probe proves the collision is detected by week, not by day, on every
 * weekday. `isoDay(1)` did that six days out of seven: on a Sunday it is next
 * week's Monday, nothing collides, and the plan lands READY (CI #2871 on a
 * Sunday, blocking the staging certification of a green candidate).
 */
function sameWeekOtherDay(): string {
  const today = new Date(`${isoDay(0)}T00:00:00Z`);
  const dow = (today.getUTCDay() + 6) % 7; // Monday = 0, like weekWindow()
  const monday = new Date(today.getTime() - dow * 24 * 3600_000);
  return new Date(monday.getTime() + ((dow + 1) % 7) * 24 * 3600_000).toISOString().slice(0, 10);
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

  const [tenant] = await db.insert(schema.tenants).values({ name: `WkPlan ${RUN}`, type: "B2B_DISTRICT" }).returning();
  const [teacher] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Wk Teacher", role: "TEACHER", email: `wk-t-${RUN}@test.local` })
    .returning();
  const [outsider] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Wk Outsider", role: "TEACHER", email: `wk-o-${RUN}@test.local` })
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Wk Parent", role: "PARENT", email: `wk-p-${RUN}@test.local` })
    .returning();
  const [learnerUser] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Wk Learner", role: "LEARNER", email: `wk-l-${RUN}@test.local` })
    .returning();
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Wk Learner", gradeLevel: "3" })
    .returning();
  // The DIRECT teaching grant — homeschool/out-of-school mode's authority.
  await db.insert(schema.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `wk-t-${RUN}@test.local`,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  });
  const [familyTenant] = await db
    .insert(schema.tenants)
    .values({ name: `Wk Family ${RUN}`, type: "B2C_FAMILY" })
    .returning();
  const [schoolTenant] = await db
    .insert(schema.tenants)
    .values({ name: `Wk School Tenant ${RUN}`, type: "B2B_SCHOOL" })
    .returning();
  const [crossParent] = await db
    .insert(schema.users)
    .values({ tenantId: familyTenant.id, name: "Cross Parent", role: "PARENT", email: `wk-cp-${RUN}@test.local` })
    .returning();
  const [crossLearnerUser] = await db
    .insert(schema.users)
    .values({ tenantId: familyTenant.id, name: "Cross Learner", role: "LEARNER", email: `wk-cl-${RUN}@test.local` })
    .returning();
  const [crossLearner] = await db
    .insert(schema.learners)
    .values({
      tenantId: familyTenant.id,
      userId: crossLearnerUser.id,
      parentId: crossParent.id,
      name: "Cross Tenant Learner",
      gradeLevel: "4",
    })
    .returning();
  const [crossTeacher] = await db
    .insert(schema.users)
    .values({
      tenantId: schoolTenant.id,
      name: "Cross Teacher",
      role: "TEACHER",
      email: `wk-ct-${RUN}@test.local`,
    })
    .returning();
  const [crossOutsider] = await db
    .insert(schema.users)
    .values({
      tenantId: schoolTenant.id,
      name: "Cross Outsider",
      role: "TEACHER",
      email: `wk-co-${RUN}@test.local`,
    })
    .returning();
  const [crossLink] = await db
    .insert(schema.learnerTeachers)
    .values({
      tenantId: familyTenant.id,
      learnerId: crossLearner.id,
      teacherEmail: crossTeacher.email,
      teacherUserId: crossTeacher.id,
      invitedBy: crossParent.id,
      status: "ACCEPTED",
      source: "parent_invited",
    })
    .returning();
  const [school] = await db.insert(schema.schools).values({ tenantId: tenant.id, name: `Wk School ${RUN}` }).returning();
  const [classroom] = await db
    .insert(schema.classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "Wk Room", subject: "math", teacherId: teacher.id })
    .returning();

  const ids: Record<string, string> = {
    tenantId: tenant.id,
    learnerId: learner.id,
    classroomId: classroom.id,
    schoolId: school.id,
    teacherToken: await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
    outsiderToken: await signJWT({ sub: outsider.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
    crossLearnerId: crossLearner.id,
    crossLinkId: crossLink.id,
    crossTeacherToken: await signJWT(
      { sub: crossTeacher.id, role: "TEACHER", tenantId: schoolTenant.id },
      "10m",
    ),
    crossOutsiderToken: await signJWT(
      { sub: crossOutsider.id, role: "TEACHER", tenantId: schoolTenant.id },
      "10m",
    ),
  };

  _teardown = async () => {
    await app.close();
    const { eq, inArray } = await import("drizzle-orm");
    await db.delete(schema.weeklyPlans).where(eq(schema.weeklyPlans.tenantId, tenant.id));
    await db.delete(schema.learnerTeachers).where(eq(schema.learnerTeachers.tenantId, tenant.id));
    await db.delete(schema.learners).where(eq(schema.learners.tenantId, tenant.id));
    await db.delete(schema.classrooms).where(eq(schema.classrooms.schoolId, school.id));
    await db.delete(schema.schools).where(eq(schema.schools.tenantId, tenant.id));
    await db.delete(schema.users).where(eq(schema.users.tenantId, tenant.id));
    await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
    await db.delete(schema.learnerTeachers).where(eq(schema.learnerTeachers.id, crossLink.id));
    await db.delete(schema.learners).where(eq(schema.learners.id, crossLearner.id));
    await db.delete(schema.users).where(
      inArray(schema.users.id, [crossParent.id, crossLearnerUser.id, crossTeacher.id, crossOutsider.id]),
    );
    await db.delete(schema.tenants).where(inArray(schema.tenants.id, [familyTenant.id, schoolTenant.id]));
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

test("learning contexts are relationship-based: owned class + granted learner; outsider sees neither", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const mine = await app.inject({
    method: "GET",
    url: "/api/teacher/learning-contexts",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
  });
  assert.equal(mine.statusCode, 200);
  const contexts = mine.json().contexts;
  assert.ok(contexts.some((c: any) => c.kind === "classroom" && c.id === ids.classroomId && c.setting === "school"));
  assert.ok(contexts.some((c: any) => c.kind === "learner" && c.id === ids.learnerId && c.setting === "direct"));

  const theirs = await app.inject({
    method: "GET",
    url: "/api/teacher/learning-contexts",
    headers: { authorization: `Bearer ${ids.outsiderToken}` },
  });
  assert.deepEqual(theirs.json().contexts, []);
});

test("learning contexts include an accepted cross-tenant teacher relationship only while live", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const url = "/api/teacher/learning-contexts";
  const getContexts = async (token: string) => {
    const response = await app.inject({
      method: "GET",
      url,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.statusCode, 200);
    return response.json().contexts;
  };

  const accepted = await getContexts(ids.crossTeacherToken);
  assert.ok(accepted.some((context: any) => context.kind === "learner" && context.id === ids.crossLearnerId));
  assert.deepEqual(await getContexts(ids.crossOutsiderToken), []);

  const { eq } = await import("drizzle-orm");
  const { learnerTeachers } = await import("@aivo/db");
  await db.update(learnerTeachers).set({ status: "REVOKED" }).where(eq(learnerTeachers.id, ids.crossLinkId));
  assert.deepEqual(await getContexts(ids.crossTeacherToken), []);

  await db.update(learnerTeachers).set({ status: "SUSPENDED" }).where(eq(learnerTeachers.id, ids.crossLinkId));
  assert.deepEqual(await getContexts(ids.crossTeacherToken), []);
});

test("typed objectives + week → READY/active immediately, no approval step; unrelated teacher 404s", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const res = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: {
      contextType: "LEARNER",
      contextId: ids.learnerId,
      subject: "math",
      weekOf: isoDay(0),
      objectives: ["Skip counting by fives", "Intro to arrays"],
    },
  });
  assert.equal(res.statusCode, 201);
  const plan = res.json().plan;
  assert.equal(plan.state, "READY");
  assert.equal(plan.status, "active");
  assert.equal(plan.objectives.length, 2);
  assert.ok(plan.weekStart <= isoDay(0) && plan.weekEnd >= isoDay(0));

  const foreign = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.outsiderToken}` },
    payload: {
      contextType: "LEARNER",
      contextId: ids.learnerId,
      subject: "math",
      weekOf: isoDay(0),
      objectives: ["nope"],
    },
  });
  assert.equal(foreign.statusCode, 404);
});

test("missing week → NEEDS_CORRECTION naming ONLY weekOf; correcting it activates", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const res = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: {
      contextType: "CLASSROOM",
      contextId: ids.classroomId,
      subject: "science",
      objectives: ["Plant life cycles"],
    },
  });
  assert.equal(res.statusCode, 201);
  const plan = res.json().plan;
  assert.equal(plan.state, "NEEDS_CORRECTION");
  // Contract §5: the missing field AND the named reason; a week is never invented.
  assert.deepEqual(plan.needsCorrection, { missing: ["weekOf"], reason: "missing_week" });
  assert.equal(plan.weekStart, null);

  const fixed = await app.inject({
    method: "PATCH",
    url: `/api/teacher/weekly-plans/${plan.id}`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { weekOf: isoDay(0) },
  });
  assert.equal(fixed.statusCode, 200);
  assert.equal(fixed.json().plan.state, "READY");
  assert.equal(fixed.json().plan.status, "active");
  assert.equal(fixed.json().plan.revision, 2);
});

test("overlap lands CONFLICT and resolves ONLY by an explicit pick", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  // Overlaps the math plan created above for the same learner + week — on a
  // different day of that week, so the week normalisation is what collides.
  const res = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: {
      contextType: "LEARNER",
      contextId: ids.learnerId,
      subject: "math",
      weekOf: sameWeekOtherDay(),
      objectives: ["Replacement: number lines"],
    },
  });
  assert.equal(res.statusCode, 201);
  const plan = res.json().plan;
  assert.equal(plan.state, "CONFLICT");
  assert.ok(plan.conflictWithId, "names the plan it collided with");

  // Contract §5: the pick names BOTH plans and the revision of each. The
  // pre-contract one-sided `{ keep }` body is refused, never guessed at.
  const legacy = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${plan.id}/resolve-conflict`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { keep: "this" },
  });
  assert.equal(legacy.statusCode, 400);
  const existing = await app.inject({
    method: "GET",
    url: `/api/teacher/weekly-plans/${plan.conflictWithId}`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
  });
  assert.equal(existing.statusCode, 200);
  const resolved = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${plan.id}/resolve-conflict`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: {
      keepPlanId: plan.id,
      otherPlanId: plan.conflictWithId,
      expectedRevisions: { [plan.id]: plan.revision, [plan.conflictWithId]: existing.json().plan.revision },
    },
  });
  assert.equal(resolved.statusCode, 200);
  assert.equal(resolved.json().plan.state, "READY");

  // The loser is SUPERSEDED — terminal: a late correction cannot revive it.
  const list = await app.inject({
    method: "GET",
    url: `/api/teacher/weekly-plans?contextType=LEARNER&contextId=${ids.learnerId}&subject=math`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
  });
  const superseded = list.json().plans.find((p: any) => p.state === "SUPERSEDED");
  assert.ok(superseded, "old plan superseded by the explicit pick");
  const late = await app.inject({
    method: "PATCH",
    url: `/api/teacher/weekly-plans/${superseded.id}`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { weekOf: isoDay(0) },
  });
  assert.equal(late.statusCode, 409);
  assert.equal(late.json().error, "plan_terminal");
});

test("scheduled and expired derive from the window — an expired plan never reads current", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const future = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: {
      contextType: "CLASSROOM",
      contextId: ids.classroomId,
      subject: "art",
      weekOf: isoDay(14),
      objectives: ["Color mixing"],
    },
  });
  assert.equal(future.json().plan.status, "scheduled");

  const past = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: {
      contextType: "CLASSROOM",
      contextId: ids.classroomId,
      subject: "music",
      weekOf: isoDay(-14),
      objectives: ["Steady beat"],
    },
  });
  assert.equal(past.json().plan.status, "expired");

  // Withdraw is terminal and idempotent.
  const withdrawn = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${future.json().plan.id}/withdraw`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
  });
  assert.equal(withdrawn.json().plan.state, "WITHDRAWN");
});

test("identical content is deduped, not duplicated", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const payload = {
    contextType: "CLASSROOM" as const,
    contextId: ids.classroomId,
    subject: "history",
    weekOf: isoDay(0),
    objectives: ["Primary vs secondary sources"],
  };
  const first = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload,
  });
  assert.equal(first.statusCode, 201);
  const again = await app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload,
  });
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().deduped, true);
  assert.equal(again.json().plan.id, first.json().plan.id);
});
