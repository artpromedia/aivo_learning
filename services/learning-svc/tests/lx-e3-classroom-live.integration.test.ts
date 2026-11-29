/**
 * E3 — teacher prepare, teach and review against real Postgres (migration
 * 0327). Synthetic school, teachers and learners only.
 *
 *   A10  class isolation: a teacher of class A cannot read or command class
 *        B; a co-teacher gains scope only through a school-admin add and
 *        loses it on removal; a removed enrollment drops out of the roster
 *        and cannot join; a foreign tenant's class reads 404.
 *   A11  transitions: pause → class_paused; a learner's personal break
 *        survives resume_class; group instruction reaches members only; a
 *        command after the session ended is stale_session; a NEW session for
 *        the same class is unaffected by the old sequence; expired commands
 *        stop being delivered; a forgotten session auto-ends.
 *   A12  signals: a disconnected device reads connection_stale, distinct
 *        from help_requested and insufficient_evidence, each with freshness.
 *   plus neutral group names, idempotent commands, co-teacher takeover,
 *   assignment roster validation, PATCH CAS, review→assignment approval,
 *   prepare (adult-only access needs) and the flag-off posture.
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
let eq: any;
let and: any;

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  sign = (claims) => security.signJWT(claims as never, "30m");
  schema = await import("@aivo/db");
  ({ eq, and } = await import("drizzle-orm"));
  const provisioned = await schema.provisionTestDatabase(process.env.DATABASE_URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerClassroomLiveRoutes } = await import("../src/routes/classroom-live.js");
  const { registerAssignmentRoutes } = await import("../src/routes/assignments.js");
  app = Fastify({ logger: false });
  // Surface any unexpected 500 in the test output instead of a bare status.
  app.addHook("onError", async (_req, _reply, err) => {
    console.error("[lx-e3] unexpected route error:", err);
  });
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

interface Actor {
  id: string;
  token: string;
}
interface Fixture {
  tenantId: string;
  schoolId: string;
  teacherA: Actor;
  teacherB: Actor;
  coTeacher: Actor;
  schoolAdmin: Actor;
  classA: string;
  classB: string;
  learners: Array<{ learnerId: string; userId: string; token: string; name: string }>;
  learnerB: { learnerId: string; userId: string; token: string };
  foreignClass: string;
}

let counter = 0;
async function seed(rosterSize = 3): Promise<Fixture> {
  const stamp = `${Date.now()}-${++counter}-${Math.random().toString(16).slice(2, 6)}`;
  const { tenants, users, learners, schools, classrooms, classroomEnrollments } = schema;
  const [t] = await db.insert(tenants).values({ name: `e3-${stamp}`, type: "B2B_SCHOOL" }).returning();
  const [school] = await db.insert(schools).values({ tenantId: t.id, name: `E3 School ${stamp}` }).returning();
  const mkUser = async (role: string, name: string, tenantId = t.id) => {
    const [u] = await db.insert(users).values({ tenantId, name, email: `${name.replace(/\W/g, "").toLowerCase()}-${stamp}@test.local`, role }).returning();
    return u;
  };
  const actor = async (role: string, name: string, extra: Record<string, unknown> = {}): Promise<Actor> => {
    const u = await mkUser(role, name);
    return { id: u.id, token: await sign({ sub: u.id, tenantId: t.id, role, ...extra }) };
  };
  const teacherA = await actor("TEACHER", "Teacher A");
  const teacherB = await actor("TEACHER", "Teacher B");
  const coTeacher = await actor("TEACHER", "Co Teacher");
  const schoolAdmin = await actor("SCHOOL_ADMIN", "School Admin", { schoolId: school.id });
  const parent = await mkUser("PARENT", "Synthetic Parent");
  const [classA] = await db.insert(classrooms).values({ tenantId: t.id, schoolId: school.id, name: "Science 7A", subject: "science", teacherId: teacherA.id }).returning();
  const [classB] = await db.insert(classrooms).values({ tenantId: t.id, schoolId: school.id, name: "Maths 7B", subject: "math", teacherId: teacherB.id }).returning();
  const mkLearner = async (name: string) => {
    const u = await mkUser("LEARNER", name);
    const [l] = await db.insert(learners).values({ tenantId: t.id, userId: u.id, parentId: parent.id, name, gradeLevel: "7" }).returning();
    return { learnerId: l.id, userId: u.id, name, token: await sign({ sub: u.id, tenantId: t.id, role: "LEARNER" }) };
  };
  const ls = [await mkLearner("Ada Synthetic"), await mkLearner("Ben Synthetic"), await mkLearner("Cy Synthetic")];
  for (let index = ls.length; index < rosterSize; index++) ls.push(await mkLearner(`Student ${index} Synthetic`));
  const learnerB = await mkLearner("Dee Synthetic");
  for (const l of ls) await db.insert(classroomEnrollments).values({ classroomId: classA.id, learnerId: l.learnerId });
  await db.insert(classroomEnrollments).values({ classroomId: classB.id, learnerId: learnerB.learnerId });
  // A second tenant's class — must read as 404 to everyone here.
  const [t2] = await db.insert(tenants).values({ name: `e3-foreign-${stamp}`, type: "B2B_SCHOOL" }).returning();
  const [s2] = await db.insert(schools).values({ tenantId: t2.id, name: `Foreign ${stamp}` }).returning();
  const foreignTeacher = await mkUser("TEACHER", "Foreign Teacher", t2.id);
  const [c2] = await db.insert(classrooms).values({ tenantId: t2.id, schoolId: s2.id, name: "Foreign", teacherId: foreignTeacher.id }).returning();
  return {
    tenantId: t.id,
    schoolId: school.id,
    teacherA,
    teacherB,
    coTeacher,
    schoolAdmin,
    classA: classA.id,
    classB: classB.id,
    learners: ls,
    learnerB,
    foreignClass: c2.id,
  };
}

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

async function createAssignment(f: Fixture, learnerIds = f.learners.map((l) => l.learnerId)) {
  const r = await call(f.teacherA.token, "POST", "/api/learning/assignments", {
    title: "Plant and animal cells",
    subject: "science",
    learnerIds,
    objectiveSnapshot: { objectiveId: "science.cells.plant-animal", title: "Compare plant and animal cells" },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body as { id: string; version: number };
}

async function startSession(f: Fixture, assignmentId: string, key = `start-${Math.random()}`) {
  const r = await call(f.teacherA.token, "POST", `/api/learning/classes/${f.classA}/live-sessions`, { clientRequestId: key, assignmentId });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.sessionId as string;
}

let cmdCounter = 0;
async function command(token: string, sessionId: string, body: Record<string, unknown>) {
  return call(token, "POST", `/api/learning/classroom-sessions/${sessionId}/commands`, { clientCommandId: `cmd-${++cmdCounter}`, ...body });
}

const me = (token: string, sessionId: string) => call(token, "GET", `/api/learning/classroom-sessions/${sessionId}/me`);

test("A10: class isolation, co-teacher scope from school admin, enrollment removal, foreign tenant", { skip: SKIP }, async () => {
  const f = await seed(30);
  const classes = await call(f.teacherA.token, "GET", "/api/learning/teacher/classes");
  assert.equal(classes.status, 200);
  assert.deepEqual(classes.body.classes.map((c: any) => [c.classroomId, c.role, c.rosterCount]), [[f.classA, "lead", 30]]);
  const originalRoster = await call(f.teacherA.token, "GET", `/api/learning/classes/${f.classA}/roster`);
  assert.equal(originalRoster.status, 200);
  assert.deepEqual(originalRoster.body.learners.map((l: any) => l.learnerId).sort(), f.learners.map((l) => l.learnerId).sort());

  assert.equal((await call(f.teacherA.token, "GET", `/api/learning/classes/${f.classB}/roster`)).body.error.code, "not_class_teacher");
  const foreign = await call(f.teacherA.token, "GET", `/api/learning/classes/${f.foreignClass}/roster`);
  assert.equal(foreign.status, 404);
  assert.equal(foreign.body.error.code, "classroom_not_found");
  const [otherSchool] = await db.insert(schema.schools).values({ tenantId: f.tenantId, name: "Another E3 School" }).returning();
  const [anotherSchoolClass] = await db.insert(schema.classrooms).values({
    tenantId: f.tenantId, schoolId: otherSchool.id, teacherId: f.teacherB.id, name: "Another School Class",
  }).returning();
  assert.equal((await call(f.teacherA.token, "GET", `/api/learning/classes/${anotherSchoolClass.id}/roster`)).status, 403);

  // Co-teacher: nothing until a school admin adds them; a teacher cannot self-grant.
  assert.equal((await call(f.coTeacher.token, "GET", `/api/learning/classes/${f.classA}/roster`)).status, 403);
  assert.equal((await call(f.teacherA.token, "PUT", `/api/learning/classes/${f.classA}/co-teachers/${f.coTeacher.id}`)).status, 404);
  const add = await call(f.schoolAdmin.token, "PUT", `/api/learning/classes/${f.classA}/co-teachers/${f.coTeacher.id}`);
  assert.equal(add.status, 201, JSON.stringify(add.body));
  assert.equal((await call(f.schoolAdmin.token, "PUT", `/api/learning/classes/${f.classA}/co-teachers/${f.coTeacher.id}`)).body.replayed, true);
  const coRoster = await call(f.coTeacher.token, "GET", `/api/learning/classes/${f.classA}/roster`);
  assert.equal(coRoster.status, 200);
  assert.equal(coRoster.body.role, "co_teacher");
  assert.equal(coRoster.body.learners.length, 30);
  const coTeacher = { sub: f.coTeacher.id, tenantId: f.tenantId };
  assert.deepEqual((await schema.listTeacherLearnerIds(db, coTeacher)).sort(), f.learners.map((l) => l.learnerId).sort());
  const coClasses = await call(f.coTeacher.token, "GET", "/api/learning/teacher/classes");
  assert.deepEqual(coClasses.body.classes.map((c: any) => c.role), ["co_teacher"]);
  const retained = f.learners[0];
  await db.insert(schema.classroomEnrollments).values({ classroomId: f.classB, learnerId: retained.learnerId });
  const secondClass = await call(f.schoolAdmin.token, "PUT", `/api/learning/classes/${f.classB}/co-teachers/${f.coTeacher.id}`);
  assert.equal(secondClass.status, 201, JSON.stringify(secondClass.body));

  // A co-teacher can run class commands while scoped …
  const assignment = await createAssignment(f);
  const sessionId = await startSession(f, assignment.id);
  assert.equal((await command(f.coTeacher.token, sessionId, { kind: "pause_class" })).status, 201);
  // … and loses them the moment the school admin removes the scope.
  assert.equal((await call(f.schoolAdmin.token, "DELETE", `/api/learning/classes/${f.classA}/co-teachers/${f.coTeacher.id}`)).body.status, "removed");
  assert.deepEqual((await schema.listTeacherLearnerIds(db, coTeacher)).sort(), [retained.learnerId, f.learnerB.learnerId].sort());
  assert.equal((await command(f.coTeacher.token, sessionId, { kind: "resume_class" })).status, 403);
  assert.equal((await call(f.coTeacher.token, "GET", `/api/learning/classroom-sessions/${sessionId}/signals`)).status, 403);
  // Teacher B (another class, same school) never sees this session.
  assert.equal((await call(f.teacherB.token, "GET", `/api/learning/classroom-sessions/${sessionId}/signals`)).status, 403);

  // Enrollment removed → off the roster, cannot join, shows removed on the live session.
  const cy = f.learners[2];
  await db
    .update(schema.classroomEnrollments)
    .set({ removedAt: new Date() })
    .where(and(eq(schema.classroomEnrollments.classroomId, f.classA), eq(schema.classroomEnrollments.learnerId, cy.learnerId)));
  const roster = await call(f.teacherA.token, "GET", `/api/learning/classes/${f.classA}/roster`);
  assert.deepEqual(roster.body.learners.map((l: any) => l.learnerId).includes(cy.learnerId), false);
  const join = await call(cy.token, "POST", `/api/learning/classroom-sessions/${sessionId}/join`, {});
  assert.equal(join.status, 403);
  assert.equal(join.body.error.code, "learner_not_enrolled");
  const signals = await call(f.teacherA.token, "GET", `/api/learning/classroom-sessions/${sessionId}/signals`);
  assert.equal(signals.body.learners.find((l: any) => l.learnerId === cy.learnerId).joinStatus, "removed");
  // A learner of another class cannot read this session's state.
  assert.equal((await me(f.learnerB.token, sessionId)).status, 403);
});

test("assignment owner: roster-validated create and transactional PATCH with CAS", { skip: SKIP }, async () => {
  const f = await seed();
  const refused = await call(f.teacherA.token, "POST", "/api/learning/assignments", { title: "x", subject: "math", learnerIds: [f.learnerB.learnerId] });
  assert.equal(refused.status, 403);
  assert.deepEqual(refused.body.refusedLearnerIds, [f.learnerB.learnerId]);
  assert.equal((await call(f.teacherB.token, "POST", "/api/learning/assignments", { title: "x", subject: "math", learnerIds: [f.learnerB.learnerId] })).status, 201);
  const a = await createAssignment(f);
  const ok = await call(f.teacherA.token, "PATCH", `/api/learning/assignments/${a.id}`, { expectedVersion: 1, changeReason: "clarify" });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.version, 2);
  const stale = await call(f.teacherA.token, "PATCH", `/api/learning/assignments/${a.id}`, { expectedVersion: 1 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.currentVersion, 2);
  const versions = await db.select().from(schema.teacherAssignmentVersions).where(eq(schema.teacherAssignmentVersions.assignmentId, a.id));
  assert.deepEqual(versions.map((v: any) => v.version).sort(), [1, 2]);
  // Concurrent edits serialize: two PATCHes without a guard produce two distinct versions.
  const [p1, p2] = await Promise.all([
    call(f.teacherA.token, "PATCH", `/api/learning/assignments/${a.id}`, { changeReason: "a" }),
    call(f.teacherA.token, "PATCH", `/api/learning/assignments/${a.id}`, { changeReason: "b" }),
  ]);
  assert.deepEqual([p1.body.version, p2.body.version].sort(), [3, 4]);
});

test("A11: pause/resume/group/stop with personal breaks preserved, stale and expired commands, new session isolation, auto-end", { skip: SKIP }, async () => {
  const f = await seed();
  const [ada, ben, cy] = f.learners;
  const assignment = await createAssignment(f);
  const startKey = "start-a11";
  const sessionId = await startSession(f, assignment.id, startKey);
  const replay = await call(f.teacherA.token, "POST", `/api/learning/classes/${f.classA}/live-sessions`, { clientRequestId: startKey, assignmentId: assignment.id });
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.sessionId, sessionId);
  const second = await call(f.teacherA.token, "POST", `/api/learning/classes/${f.classA}/live-sessions`, { clientRequestId: "other", assignmentId: assignment.id });
  assert.equal(second.status, 409);
  assert.equal(second.body.error.code, "session_already_live");

  // Expected but not yet joined; the learner listing points at the existing lesson entry.
  assert.equal((await me(ada.token, sessionId)).body.effectiveState, "not_joined");
  const listing = await call(ada.token, "GET", "/api/learning/learner/classroom-sessions");
  assert.equal(listing.body.sessions[0].sessionId, sessionId);
  assert.equal(listing.body.sessions[0].lessonEntry.body.entrySource, "teacher_assigned");
  for (const l of [ada, ben, cy]) {
    const j = await call(l.token, "POST", `/api/learning/classroom-sessions/${sessionId}/join`, {});
    assert.equal(j.status, 200, JSON.stringify(j.body));
    assert.equal(j.body.effectiveState, "working");
  }
  await call(ben.token, "POST", `/api/learning/classroom-sessions/${sessionId}/me/break`, { on: true });

  const pause = await command(f.teacherA.token, sessionId, { kind: "pause_class" });
  assert.equal(pause.status, 201);
  assert.equal(pause.body.command.seq, 1);
  const adaPaused = await me(ada.token, sessionId);
  assert.equal(adaPaused.body.effectiveState, "class_paused");
  assert.deepEqual(adaPaused.body.commandsSince.map((c: any) => c.seq), [1]);
  assert.equal(adaPaused.body.accessControlsAvailable, true);
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "personal_break");

  const resume = await command(f.teacherA.token, sessionId, { kind: "resume_class" });
  assert.equal(resume.body.command.seq, 2);
  assert.equal((await me(ada.token, sessionId)).body.effectiveState, "working");
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "personal_break", "teacher resume never overrides a personal break");

  // Idempotent commands; reuse with a different command conflicts.
  const fixedKey = { clientCommandId: "fixed-key", kind: "pause_class" };
  const firstFixed = await call(f.teacherA.token, "POST", `/api/learning/classroom-sessions/${sessionId}/commands`, fixedKey);
  const againFixed = await call(f.teacherA.token, "POST", `/api/learning/classroom-sessions/${sessionId}/commands`, fixedKey);
  assert.equal(againFixed.body.replayed, true);
  assert.equal(againFixed.body.command.seq, firstFixed.body.command.seq);
  assert.equal((await call(f.teacherA.token, "POST", `/api/learning/classroom-sessions/${sessionId}/commands`, { clientCommandId: "fixed-key", kind: "resume_class" })).body.error.code, "idempotency_key_conflict");
  await command(f.teacherA.token, sessionId, { kind: "resume_class" });

  // Neutral group names; group instruction reaches members only.
  const bad = await call(f.teacherA.token, "POST", `/api/learning/classes/${f.classA}/groups`, { clientRequestId: "g-bad", objectiveRef: "science.cells.plant-animal", displayName: "IEP support group", learnerIds: [ada.learnerId] });
  assert.equal(bad.status, 422);
  assert.equal(bad.body.error.code, "group_name_not_neutral");
  const group = await call(f.teacherA.token, "POST", `/api/learning/classes/${f.classA}/groups`, { clientRequestId: "g-1", objectiveRef: "science.cells.plant-animal", displayName: "Blue table", learnerIds: [ada.learnerId] });
  assert.equal(group.status, 201);
  assert.equal((await call(f.teacherA.token, "POST", `/api/learning/classes/${f.classA}/groups`, { clientRequestId: "g-2", objectiveRef: "x", displayName: "Green table", learnerIds: [f.learnerB.learnerId] })).status, 403);
  const gi = await command(f.teacherA.token, sessionId, { kind: "start_group_instruction", groupId: group.body.groupId });
  assert.equal(gi.status, 201);
  assert.equal((await me(ada.token, sessionId)).body.effectiveState, "group_instruction");
  assert.equal((await me(cy.token, sessionId)).body.effectiveState, "working", "non-members continue individually");
  assert.equal((await call(f.teacherA.token, "POST", `/api/learning/groups/${group.body.groupId}/dissolve`)).body.error.code, "group_in_use");
  await command(f.teacherA.token, sessionId, { kind: "end_group_instruction", groupId: group.body.groupId });
  assert.equal((await me(ada.token, sessionId)).body.effectiveState, "working");
  // Editable and reversible.
  const edited = await call(f.teacherA.token, "PATCH", `/api/learning/groups/${group.body.groupId}`, { expectedVersion: 1, addLearnerIds: [cy.learnerId], removeLearnerIds: [ada.learnerId] });
  assert.deepEqual(edited.body.learnerIds, [cy.learnerId]);
  assert.equal((await call(f.teacherA.token, "PATCH", `/api/learning/groups/${group.body.groupId}`, { expectedVersion: 1, displayName: "Red table" })).status, 409);
  assert.equal((await call(f.teacherA.token, "POST", `/api/learning/groups/${group.body.groupId}/dissolve`)).body.status, "dissolved");

  // Individual stop/resume; a stop never overrides a personal break.
  assert.equal((await command(f.teacherA.token, sessionId, { kind: "stop_learner", learnerId: cy.learnerId })).body.command.disposition, "applied");
  assert.equal((await me(cy.token, sessionId)).body.effectiveState, "stopped");
  // The teacher's stop and the learner's break have separate owners: the stop
  // is recorded while the break still shows; ending the break RESTORES the
  // stop (a learner break never clears a teacher stop); only the teacher's
  // resume clears it.
  const stopBen = await command(f.teacherA.token, sessionId, { kind: "stop_learner", learnerId: ben.learnerId });
  assert.equal(stopBen.body.command.disposition, "applied");
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "personal_break", "the learner's break still shows");
  await call(ben.token, "POST", `/api/learning/classroom-sessions/${sessionId}/me/break`, { on: false });
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "stopped", "ending a break restores the teacher's stop");
  // An access hold sits on top of break/stop and lifts only when EVERY open
  // access issue is resolved; resolving never clears the learner's break.
  await call(ben.token, "POST", `/api/learning/classroom-sessions/${sessionId}/me/break`, { on: true });
  await call(ben.token, "POST", `/api/learning/classroom-sessions/${sessionId}/me/access-issue`, { clientRequestId: "ben-acc-1" });
  await call(ben.token, "POST", `/api/learning/classroom-sessions/${sessionId}/me/access-issue`, { clientRequestId: "ben-acc-2" });
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "access_hold");
  const benAccess = await db
    .select()
    .from(schema.classroomHelpRequests)
    .where(and(eq(schema.classroomHelpRequests.liveSessionId, sessionId), eq(schema.classroomHelpRequests.learnerId, ben.learnerId), eq(schema.classroomHelpRequests.kind, "access_issue")));
  assert.equal(benAccess.length, 2);
  await call(f.teacherA.token, "POST", `/api/learning/help-requests/${benAccess[0].id}/resolve`);
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "access_hold", "another access issue is still open");
  await call(f.teacherA.token, "POST", `/api/learning/help-requests/${benAccess[1].id}/resolve`);
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "personal_break", "resolving the hold restores the learner's break");
  await call(ben.token, "POST", `/api/learning/classroom-sessions/${sessionId}/me/break`, { on: false });
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "stopped");
  await command(f.teacherA.token, sessionId, { kind: "resume_learner", learnerId: ben.learnerId });
  assert.equal((await me(ben.token, sessionId)).body.effectiveState, "working");
  await command(f.teacherA.token, sessionId, { kind: "resume_class" });
  assert.equal((await me(cy.token, sessionId)).body.effectiveState, "stopped", "class resume does not clear an individual stop");
  await command(f.teacherA.token, sessionId, { kind: "resume_learner", learnerId: cy.learnerId });
  assert.equal((await me(cy.token, sessionId)).body.effectiveState, "working");

  // Co-teacher takeover changes the lead; authority is still checked per command.
  await call(f.schoolAdmin.token, "PUT", `/api/learning/classes/${f.classA}/co-teachers/${f.coTeacher.id}`);
  const lead = await call(f.coTeacher.token, "POST", `/api/learning/classroom-sessions/${sessionId}/lead`);
  assert.equal(lead.body.leadUserId, f.coTeacher.id);

  // End the session; old commands and acks have no effect afterwards.
  const latest = (await me(ada.token, sessionId)).body.latestSeq;
  const ended = await call(f.teacherA.token, "POST", `/api/learning/classroom-sessions/${sessionId}/end`);
  assert.equal(ended.body.status, "ended");
  const late = await command(f.teacherA.token, sessionId, { kind: "pause_class" });
  assert.equal(late.status, 409);
  assert.equal(late.body.error.code, "stale_session");
  const lateAck = await call(ada.token, "POST", `/api/learning/classroom-sessions/${sessionId}/me/ack`, { seq: latest });
  assert.equal(lateAck.body.disposition, "stale_session");
  assert.equal((await me(ada.token, sessionId)).body.effectiveState, "ended");
  assert.equal((await call(ada.token, "POST", `/api/learning/classroom-sessions/${sessionId}/join`, {})).body.error.code, "session_ended");

  // A NEW session for the same class starts clean: no inherited pause or sequence.
  const next = await startSession(f, assignment.id, "start-a11-next");
  assert.notEqual(next, sessionId);
  await call(ada.token, "POST", `/api/learning/classroom-sessions/${next}/join`, {});
  const fresh = await me(ada.token, next);
  assert.equal(fresh.body.effectiveState, "working");
  assert.equal(fresh.body.latestSeq, 0);
  assert.deepEqual(fresh.body.commandsSince, []);
  assert.equal((await call(ada.token, "POST", `/api/learning/classroom-sessions/${next}/me/ack`, { seq: latest })).body.error.code, "unknown_seq");

  // Expired commands stop being delivered; the state stays authoritative.
  const p2 = await command(f.teacherA.token, next, { kind: "pause_class" });
  await db.update(schema.classroomSessionCommands).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.classroomSessionCommands.id, p2.body.command.commandId));
  const afterExpiry = await me(ada.token, next);
  assert.deepEqual(afterExpiry.body.commandsSince, []);
  assert.equal(afterExpiry.body.effectiveState, "class_paused");
  assert.equal((await call(ada.token, "POST", `/api/learning/classroom-sessions/${next}/me/ack`, { seq: p2.body.command.seq })).body.disposition, "expired");

  // A forgotten session auto-ends at its horizon and can no longer pause anyone.
  await db.update(schema.classroomLiveSessions).set({ endsBy: new Date(Date.now() - 1000) }).where(eq(schema.classroomLiveSessions.id, next));
  const auto = await command(f.teacherA.token, next, { kind: "resume_class" });
  assert.equal(auto.status, 409);
  assert.equal(auto.body.error.code, "stale_session");
  const autoState = await me(ada.token, next);
  assert.equal(autoState.body.status, "ended");
  assert.equal(autoState.body.effectiveState, "ended");
  const classes = await call(f.teacherA.token, "GET", "/api/learning/teacher/classes");
  assert.equal(classes.body.classes[0].liveSessionId, null);
  // Product events were recorded once per transition (idempotent outbox keys).
  const events = await db.select().from(schema.adaptiveEventOutbox).where(eq(schema.adaptiveEventOutbox.aggregateId, sessionId));
  const keys = events.map((e: any) => e.idempotencyKey);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(events.some((e: any) => e.eventType === "learning_experience.classroom.session_started"));
  assert.ok(events.every((e: any) => e.learnerId === null), "product events carry no learner identity");
});

test("A12: distinct, fresh/stale signals; access issue precedence; help acknowledgement; review routes approvals to the assignment owner", { skip: SKIP }, async () => {
  const f = await seed();
  const [ada, ben, cy] = f.learners;
  const assignment = await createAssignment(f);
  const sessionId = await startSession(f, assignment.id);
  for (const l of [ada, ben]) await call(l.token, "POST", `/api/learning/classroom-sessions/${sessionId}/join`, {});
  // Ben's own assignment lesson with two incorrect checks inside the live window.
  const [lesson] = await db
    .insert(schema.lessonSessions)
    .values({
      tenantId: f.tenantId,
      learnerId: ben.learnerId,
      tutorSku: "spark",
      subject: "science",
      status: "IN_PROGRESS",
      sessionData: { lessonShell: { entry: { entrySource: "teacher_assigned", assignmentId: assignment.id, assignmentVersion: assignment.version } } },
    })
    .returning();
  assert.equal((await call(ben.token, "POST", `/api/learning/classroom-sessions/${sessionId}/join`, { lessonSessionId: lesson.id })).status, 200);
  // Another learner's lesson session is refused as a join binding.
  assert.equal((await call(ada.token, "POST", `/api/learning/classroom-sessions/${sessionId}/join`, { lessonSessionId: lesson.id })).body.error.code, "lesson_session_not_for_assignment");
  for (const i of [1, 2])
    await db.insert(schema.lessonShellEvents).values({
      lessonSessionId: lesson.id,
      tenantId: f.tenantId,
      learnerId: ben.learnerId,
      tutorSlug: "spark",
      eventType: "answer_incorrect",
      stepId: `c${i}`,
      clientEventId: `v-${i}`,
      payload: { verdict: { result: "incorrect", practice: null } },
    });
  // Ben's device goes quiet (disconnected); Ada asks for help.
  await db
    .update(schema.classroomSessionParticipants)
    .set({ lastSeenAt: new Date(Date.now() - 10 * 60_000) })
    .where(and(eq(schema.classroomSessionParticipants.liveSessionId, sessionId), eq(schema.classroomSessionParticipants.learnerId, ben.learnerId)));
  const help = await call(ada.token, "POST", `/api/learning/classroom-sessions/${sessionId}/help-requests`, { clientRequestId: "h-1", kind: "help" });
  assert.equal(help.status, 201);
  assert.equal((await call(ada.token, "POST", `/api/learning/classroom-sessions/${sessionId}/help-requests`, { clientRequestId: "h-1", kind: "help" })).body.replayed, true);

  const signals = await call(f.teacherA.token, "GET", `/api/learning/classroom-sessions/${sessionId}/signals`);
  assert.equal(signals.status, 200);
  const by = (id: string) => signals.body.learners.find((l: any) => l.learnerId === id);
  const kinds = (id: string) => by(id).signals.map((s: any) => s.kind).sort();
  assert.deepEqual(kinds(ada.learnerId), ["help_requested", "insufficient_evidence"]);
  assert.deepEqual(kinds(ben.learnerId), ["connection_stale", "needs_check_in_evidence"]);
  assert.deepEqual(kinds(cy.learnerId), ["not_joined"]);
  assert.equal(by(ada.learnerId).signals.find((s: any) => s.kind === "help_requested").freshness, "fresh");
  assert.equal(by(ben.learnerId).signals.find((s: any) => s.kind === "connection_stale").freshness, "stale");
  assert.equal(by(ada.learnerId).signals.find((s: any) => s.kind === "insufficient_evidence").freshness, "unavailable");
  assert.equal(by(ben.learnerId).evidence.attempted, 2);
  assert.doesNotMatch(JSON.stringify(signals.body.learners), /struggl|confus|misbehav/i, "no generic struggling label on any learner");

  // Access issue: hold survives a class resume; resolving it releases only the hold.
  await call(ada.token, "POST", `/api/learning/classroom-sessions/${sessionId}/me/access-issue`, { clientRequestId: "acc-1" });
  await command(f.teacherA.token, sessionId, { kind: "pause_class" });
  await command(f.teacherA.token, sessionId, { kind: "resume_class" });
  assert.equal((await me(ada.token, sessionId)).body.effectiveState, "access_hold");
  const access = await db
    .select()
    .from(schema.classroomHelpRequests)
    .where(and(eq(schema.classroomHelpRequests.liveSessionId, sessionId), eq(schema.classroomHelpRequests.kind, "access_issue")));
  assert.equal((await call(f.teacherA.token, "POST", `/api/learning/help-requests/${access[0].id}/resolve`)).body.status, "resolved");
  assert.equal((await me(ada.token, sessionId)).body.effectiveState, "working");

  // Help acknowledgement (another class's teacher cannot touch it).
  assert.equal((await call(f.teacherB.token, "POST", `/api/learning/help-requests/${help.body.helpRequestId}/acknowledge`)).status, 403);
  const ack = await call(f.teacherA.token, "POST", `/api/learning/help-requests/${help.body.helpRequestId}/acknowledge`);
  assert.equal(ack.body.status, "acknowledged");
  const ackEvents = await db.select().from(schema.adaptiveEventOutbox).where(eq(schema.adaptiveEventOutbox.aggregateId, help.body.helpRequestId));
  assert.equal(ackEvents.length, 1);

  // Review: attendance kept apart from understanding; approval goes through assignments.
  const review = await call(f.teacherA.token, "GET", `/api/learning/classroom-sessions/${sessionId}/review`);
  assert.equal(review.status, 200);
  assert.equal(review.body.contract, "classroom-review/v1");
  assert.equal(review.body.attendance.joined, 2);
  assert.equal(review.body.attendance.expected, 1);
  assert.deepEqual(review.body.misconceptions, []);
  assert.equal(review.body.misconceptionsReason, "no_evidence_backed_misconceptions");
  assert.deepEqual(review.body.needsCheckIn.map((c: any) => c.learnerId).sort(), [ada.learnerId, ben.learnerId].sort());
  const reteach = review.body.nextTeaching.find((n: any) => n.kind === "small_group_reteach");
  assert.deepEqual(reteach.learnerIds, [ben.learnerId]);
  assert.equal(reteach.approveVia.path, "/api/learning/assignments");
  // Every suggestion has its own title, distinct from the assignment approval would create.
  assert.match(reteach.title, /^Small-group reteach: /);
  assert.notEqual(reteach.title, reteach.approveVia.body.title);
  assert.ok(review.body.nextTeaching.every((n: any) => typeof n.title === "string" && n.title.length > 0));
  const names = review.body.understanding.map((u: any) => u.displayName).filter(Boolean);
  assert.ok(!review.body.nextTeaching.some((n: any) => names.some((name: string) => n.title.includes(name))), "titles never name a learner");
  const approved = await call(f.teacherA.token, "POST", reteach.approveVia.path, reteach.approveVia.body);
  assert.equal(approved.status, 201, JSON.stringify(approved.body));
  assert.deepEqual(approved.body.learnerIds, [ben.learnerId]);
  assert.equal(review.body.integrations.gradebook.service, "family-svc");
});

test("prepare: adult-only access needs and evidence status; out-of-class assignments refused", { skip: SKIP }, async () => {
  const f = await seed();
  const [ada] = f.learners;
  await db.insert(schema.brainStates).values({
    tenantId: f.tenantId,
    learnerId: ada.learnerId,
    masteryLevels: {},
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: ["Read aloud", { code: "extended_time" }],
    curriculumAlignment: {},
    approvalStatus: "approved",
    version: 1,
  } as any);
  const assignment = await createAssignment(f);
  const prep = await call(f.teacherA.token, "GET", `/api/learning/classes/${f.classA}/prepare?assignmentId=${assignment.id}`);
  assert.equal(prep.status, 200, JSON.stringify(prep.body));
  assert.equal(prep.body.audience, "teacher_only");
  const adaView = prep.body.learners.find((l: any) => l.learnerId === ada.learnerId);
  assert.deepEqual(adaView.accessNeeds, ["extended_time", "read_aloud"]);
  assert.equal(adaView.evidence.status, "unavailable");
  assert.match(adaView.preview.path, /target-preview\?learnerId=/);
  assert.equal(prep.body.assignment.objectiveRef, "science.cells.plant-animal");
  // Teacher B cannot prepare class A; an assignment for class B's learners is not in class A.
  assert.equal((await call(f.teacherB.token, "GET", `/api/learning/classes/${f.classA}/prepare?assignmentId=${assignment.id}`)).status, 403);
  const other = await call(f.teacherB.token, "POST", "/api/learning/assignments", { title: "B", subject: "math", learnerIds: [f.learnerB.learnerId] });
  const mismatch = await call(f.teacherA.token, "GET", `/api/learning/classes/${f.classA}/prepare?assignmentId=${other.body.id}`);
  assert.equal(mismatch.status, 409);
  assert.equal(mismatch.body.error.code, "assignment_not_in_class");
  // A learner never receives the prepare view.
  assert.equal((await call(ada.token, "GET", `/api/learning/classes/${f.classA}/prepare?assignmentId=${assignment.id}`)).body.error.code, "not_class_teacher");
});

test("flag off refuses new sessions/commands but ending and reads keep working; stream refuses after end", { skip: SKIP }, async () => {
  const f = await seed();
  const assignment = await createAssignment(f);
  const sessionId = await startSession(f, assignment.id);
  process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = "false";
  try {
    const refused = await call(f.teacherA.token, "POST", `/api/learning/classes/${f.classA}/live-sessions`, { clientRequestId: "off", assignmentId: assignment.id });
    assert.equal(refused.status, 503);
    assert.equal(refused.body.error.code, "feature_disabled");
    assert.equal((await command(f.teacherA.token, sessionId, { kind: "pause_class" })).body.error.code, "feature_disabled");
    assert.equal((await call(f.teacherA.token, "GET", `/api/learning/classroom-sessions/${sessionId}/signals`)).status, 200);
    assert.equal((await command(f.teacherA.token, sessionId, { kind: "end_session" })).body.session.status, "ended");
    // Roster enforcement is the default even with E3 off: an unrelated
    // learner is refused, never silently assigned.
    assert.equal((await call(f.teacherA.token, "POST", "/api/learning/assignments", { title: "x", subject: "math", learnerIds: [f.learnerB.learnerId] })).status, 403);
    // The explicit, temporary audit escape hatch accepts for compatibility but
    // records the unverified ids on the audit row.
    process.env.AIVO_ASSIGNMENT_ROSTER_ENFORCEMENT = "audit";
    const legacy = await call(f.teacherA.token, "POST", "/api/learning/assignments", { title: "legacy", subject: "math", learnerIds: [f.learnerB.learnerId] });
    assert.equal(legacy.status, 201);
    const rows = await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.resourceId, legacy.body.id));
    assert.deepEqual(rows[0].details.unverifiedLearnerIds, [f.learnerB.learnerId]);
  } finally {
    delete process.env.AIVO_ASSIGNMENT_ROSTER_ENFORCEMENT;
    process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = "true";
  }
  const stream = await call(f.teacherA.token, "GET", `/api/learning/classroom-sessions/${sessionId}/stream`);
  assert.equal(stream.status, 409);
  assert.equal(stream.body.error.code, "session_ended");
});
