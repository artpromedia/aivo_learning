/**
 * The signed-in learner on the classroom-live learner routes
 * (lib/learning-experience.ts resolveSelfLearner) with BOTH learner
 * identities, against real Postgres:
 *
 *   - web PIN session (apps/web signInLearner → BFF bearer):
 *       { sub: learners.id, role: "LEARNER", tenantId }   — no learnerId claim
 *   - identity-svc learner token:
 *       { sub: users.id, role: "LEARNER", tenantId, learnerId: learners.id }
 *
 * Both are the same learner and must reach the same participant row. The web
 * identity used to read 404 learner_not_found (the lookup matched
 * learners.userId = sub only). Refusals kept: another learner of the same
 * tenant, a learner of another tenant, a token naming two learner rows, and
 * a non-learner role whose sub equals a learners.id.
 *
 * DB cases skip without DATABASE_URL (and fail under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
process.env.NODE_ENV = "test";
process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS ?? "true";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;
let schema: any;
let sign: (claims: Record<string, unknown>) => Promise<string>;

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  sign = (claims) => security.signJWT(claims as never, "30m");
  schema = await import("@aivo/db");
  const provisioned = await schema.provisionTestDatabase(process.env.DATABASE_URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerClassroomLiveRoutes } = await import("../src/routes/classroom-live.js");
  const { registerAssignmentRoutes } = await import("../src/routes/assignments.js");
  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerAssignmentRoutes(app, db);
  registerClassroomLiveRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  await teardown?.();
});

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method: method as never, url, headers: { authorization: `Bearer ${token}` }, payload: payload as never });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body };
}

let counter = 0;
async function seed() {
  const stamp = `${Date.now()}-${++counter}-${Math.random().toString(16).slice(2, 6)}`;
  const { tenants, users, learners, schools, classrooms, classroomEnrollments } = schema;
  const [t] = await db.insert(tenants).values({ name: `wl-${stamp}`, type: "B2B_SCHOOL" }).returning();
  const [t2] = await db.insert(tenants).values({ name: `wl-foreign-${stamp}`, type: "B2B_SCHOOL" }).returning();
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `WL School ${stamp}` }).returning();
  const mkUser = async (role: string, name: string, tenantId = t.id) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, email: `${name.replace(/\W/g, "").toLowerCase()}-${stamp}@test.local`, role })
      .returning();
    return u;
  };
  const teacher = await mkUser("TEACHER", "WL Teacher");
  const teacherToken = await sign({ sub: teacher.id, tenantId: t.id, role: "TEACHER" });
  const parent = await mkUser("PARENT", "WL Parent");
  const mkLearner = async (name: string, tenantId = t.id) => {
    const u = await mkUser("LEARNER", name, tenantId);
    const [l] = await db
      .insert(learners)
      .values({ tenantId, userId: u.id, parentId: parent.id, name, gradeLevel: "7" })
      .returning();
    return { learnerId: l.id as string, userId: u.id as string, tenantId };
  };
  const ada = await mkLearner("Ada Synthetic");
  const ben = await mkLearner("Ben Synthetic"); // same tenant, NOT in the class
  const foreign = await mkLearner("Foreign Synthetic", t2.id);
  const [classA] = await db
    .insert(classrooms)
    .values({ tenantId: t.id, schoolId: school.id, name: "Science 7A", subject: "science", teacherId: teacher.id })
    .returning();
  await db.insert(classroomEnrollments).values({ classroomId: classA.id, learnerId: ada.learnerId });

  const assignment = await call(teacherToken, "POST", "/api/learning/assignments", {
    title: "Plant and animal cells",
    subject: "science",
    learnerIds: [ada.learnerId],
    objectiveSnapshot: { objectiveId: "science.cells.plant-animal", title: "Compare plant and animal cells" },
  });
  assert.equal(assignment.status, 201, JSON.stringify(assignment.body));
  const started = await call(teacherToken, "POST", `/api/learning/classes/${classA.id}/live-sessions`, {
    clientRequestId: `start-${stamp}`,
    assignmentId: assignment.body.id,
  });
  assert.equal(started.status, 201, JSON.stringify(started.body));

  const web = (l: { learnerId: string }, tenantId = t.id) => sign({ sub: l.learnerId, role: "LEARNER", tenantId });
  const issued = (l: { learnerId: string; userId: string }, tenantId = t.id) =>
    sign({ sub: l.userId, role: "LEARNER", tenantId, learnerId: l.learnerId });
  return { tenantId: t.id, foreignTenantId: t2.id, sessionId: started.body.sessionId as string, ada, ben, foreign, web, issued };
}

test("web PIN identity and identity-issued token both reach the learner's own live session (same participant row)", { skip: SKIP }, async () => {
  const f = await seed();
  const webToken = await f.web(f.ada);
  const issuedToken = await f.issued(f.ada);

  for (const [label, token] of [["web", webToken], ["identity-issued", issuedToken]] as const) {
    const listing = await call(token, "GET", "/api/learning/learner/classroom-sessions");
    assert.equal(listing.status, 200, `${label}: ${JSON.stringify(listing.body)}`);
    assert.deepEqual(listing.body.sessions.map((s: any) => s.sessionId), [f.sessionId], label);
    const me = await call(token, "GET", `/api/learning/classroom-sessions/${f.sessionId}/me`);
    assert.equal(me.status, 200, `${label}: ${JSON.stringify(me.body)}`);
  }

  // Join with the web identity; the identity-issued token sees that same row.
  const join = await call(webToken, "POST", `/api/learning/classroom-sessions/${f.sessionId}/join`, {});
  assert.equal(join.status, 200, JSON.stringify(join.body));
  assert.equal(join.body.effectiveState, "working");
  const viaIssued = await call(issuedToken, "GET", `/api/learning/classroom-sessions/${f.sessionId}/me`);
  assert.equal(viaIssued.body.effectiveState, "working");
  const { eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(schema.classroomSessionParticipants)
    .where(eq(schema.classroomSessionParticipants.liveSessionId, f.sessionId));
  const mine = rows.filter((r: any) => r.learnerId === f.ada.learnerId);
  assert.equal(mine.length, 1, "one participant row for the learner, whichever identity joined");
  assert.equal(mine[0].joinStatus, "joined");
});

test("refusals: another learner, another tenant, a token naming two learners, a non-learner role", { skip: SKIP }, async () => {
  const f = await seed();

  // Another learner of the same tenant (web identity) is not in the class.
  const ben = await call(await f.web(f.ben), "GET", `/api/learning/classroom-sessions/${f.sessionId}/me`);
  assert.equal(ben.status, 403, JSON.stringify(ben.body));
  const benListing = await call(await f.web(f.ben), "GET", "/api/learning/learner/classroom-sessions");
  assert.equal(benListing.status, 200);
  assert.deepEqual(benListing.body.sessions, []);

  // A learner of another tenant, presented with this tenant's claim, is no one here.
  const crossA = await call(await f.web(f.foreign, f.tenantId), "GET", "/api/learning/learner/classroom-sessions");
  assert.equal(crossA.status, 404);
  assert.equal(crossA.body.error.code, "learner_not_found");
  // This tenant's learner, presented with another tenant's claim, likewise.
  const crossB = await call(await f.web(f.ada, f.foreignTenantId), "GET", "/api/learning/learner/classroom-sessions");
  assert.equal(crossB.status, 404);
  // The identity-issued shape for a foreign learner.
  const crossC = await call(await f.issued(f.foreign, f.tenantId), "GET", "/api/learning/learner/classroom-sessions");
  assert.equal(crossC.status, 404);

  // sub is Ben's users.id but the claim names Ada: two rows → refused, never either.
  const mixed = await sign({ sub: f.ben.userId, role: "LEARNER", tenantId: f.tenantId, learnerId: f.ada.learnerId });
  const mixedRes = await call(mixed, "GET", `/api/learning/classroom-sessions/${f.sessionId}/me`);
  assert.equal(mixedRes.status, 404);
  assert.equal(mixedRes.body.error.code, "learner_not_found");

  // A non-learner role whose sub equals Ada's learners.id is not Ada.
  for (const role of ["PARENT", "TEACHER", "DISTRICT_ADMIN"]) {
    const token = await sign({ sub: f.ada.learnerId, role, tenantId: f.tenantId });
    const res = await call(token, "GET", "/api/learning/learner/classroom-sessions");
    assert.equal(res.status, 403, role);
    assert.equal(res.body.error.code, "learner_token_required", role);
    const join = await call(token, "POST", `/api/learning/classroom-sessions/${f.sessionId}/join`, {});
    assert.equal(join.status, 403, role);
  }
});
