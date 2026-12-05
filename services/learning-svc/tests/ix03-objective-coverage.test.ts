/**
 * IX03 item 3 (contract B.12, FX06 item 3) — the teacher's "taught vs
 * labelled" read against a real Postgres and the REAL route
 * (GET /api/learning/teacher/classes/:classroomId/objective-coverage).
 *
 * Pins:
 *   - every cell state from PERSISTED provenance: taught (bound), building
 *     toward (bridge, with that child's delivery band), practice only
 *     (unbound / another subject's lesson never counts), not started (with
 *     an open lesson flagged inProgress);
 *   - both objective sources: the classroom's READY weekly plan, else the
 *     paced unit of its active syllabus assignment; the legacy weekly-plan
 *     rule (a matching session with NO binding is taught) applies to the
 *     weekly plan only; on a syllabus unit the binding's own objectiveId
 *     decides — the whole-unit curriculum_objective_ids list never credits
 *     an objective the lesson was not bound to;
 *   - the bridge band: a Lesson Shell session stores no delivery_level, so
 *     the band falls back to its adaptive plan's instruction contract
 *     (curriculum.deliveryLevel); the column wins when both are set;
 *   - privacy: a removed enrollment is absent; `deliveryBand` appears only in
 *     a building_toward cell; without include=students the body carries
 *     `students: null` and no learner id, name or band anywhere;
 *   - authority: the lead teacher and an active co-teacher read it; another
 *     class's teacher gets 403 not_class_teacher, a parent 403, another
 *     tenant's teacher 404 classroom_not_found, no token 401;
 *   - no objective this week → typed reason; bad week / no subject → 400;
 *   - the live bodies' key sets equal the frozen fixtures
 *     (@aivo/ui-state-contracts payloads.ts section 12).
 *
 * Skipped when DATABASE_URL is unset (fails under AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import {
  buildClassObjectiveStatusSignalBatches,
  classObjectiveStatusSignalIdempotencyKey,
  type ObjectiveCoveragePayload,
} from "../src/services/objective-coverage.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  FIXTURE_CLASS_OBJECTIVE_COVERAGE,
  FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE,
  FIXTURE_TEACHER_OBJECTIVE_COVERAGE,
  OBJECTIVE_COVERAGE_STATES,
} from "../../../packages/ui-state-contracts/src/payloads.ts";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

let app: any;
let db: any;
let closeDb: any;

/** "null" | "array" | typeof — the one shape vocabulary both sides use. */
function shapeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

/** Exact key-set match; primitive shapes agree wherever neither side is null. */
function assertSameShape(actual: Record<string, unknown>, fixture: Record<string, unknown>, label: string): void {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(fixture).sort(), `${label}: key set`);
  for (const key of Object.keys(fixture)) {
    const a = shapeOf(actual[key]);
    const f = shapeOf(fixture[key]);
    if (a !== "null" && f !== "null") assert.equal(a, f, `${label}.${key}: shape`);
  }
}

// One fixed school week in the past (Mon 2026-10-19 – Fri 2026-10-23), so the
// assertions never depend on today's date.
const WEEK = "2026-10-21";
const PLAN_START = "2026-10-19";
const PLAN_END = "2026-10-23";

const w: Record<string, any> = {};

async function token(user: any, role: string, tenantId: string) {
  return signJWT({ sub: user.id, tenantId, role });
}

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod: any = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();

  const {
    tenants, users, schools, classrooms, classroomEnrollments, classroomCoTeachers, learners, weeklyPlans,
    lessonSessions, schoolCalendars, curriculumSources, curriculumVersions, curriculumVersionUnits,
    curriculumUnitObjectives, curriculumAssignments, adaptiveLessonPlans, adaptiveMasteryEvidence,
  } = dbmod;

  const [tenant] = await db.insert(tenants).values({ name: `IX03 cov ${RUN}`, type: "B2B_DISTRICT" }).returning();
  const [otherTenant] = await db.insert(tenants).values({ name: `IX03 cov other ${RUN}`, type: "B2B_DISTRICT" }).returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `IX03 School ${RUN}` }).returning();
  const [otherSchool] = await db.insert(schools).values({ tenantId: otherTenant.id, name: `IX03 Other ${RUN}` }).returning();
  const mkUser = async (tenantId: string, role: string, name: string) =>
    (await db.insert(users).values({ tenantId, role, name, email: `ix03-cov-${role.toLowerCase()}-${randomUUID().slice(0, 8)}@test.local` }).returning())[0];
  const lead = await mkUser(tenant.id, "TEACHER", "Ms Lead");
  const coTeacher = await mkUser(tenant.id, "TEACHER", "Mr Co");
  const otherTeacher = await mkUser(tenant.id, "TEACHER", "Ms Other Class");
  const foreignTeacher = await mkUser(otherTenant.id, "TEACHER", "Mx Foreign");
  const parent = await mkUser(tenant.id, "PARENT", "A Parent");

  const [classA] = await db.insert(classrooms).values({ tenantId: tenant.id, schoolId: school.id, name: "4A Math", subject: "Math", gradeLevel: "4", teacherId: lead.id }).returning();
  const [classB] = await db.insert(classrooms).values({ tenantId: tenant.id, schoolId: school.id, name: "4B Math", subject: "Math", gradeLevel: "4", teacherId: otherTeacher.id }).returning();
  // Syllabus-source class: no subject on record (exercises subject_required).
  const [classC] = await db.insert(classrooms).values({ tenantId: tenant.id, schoolId: school.id, name: "4C", subject: null, gradeLevel: "4", teacherId: lead.id }).returning();
  await db.insert(classrooms).values({ tenantId: otherTenant.id, schoolId: otherSchool.id, name: "Foreign", subject: "Math", teacherId: foreignTeacher.id });
  await db.insert(classroomCoTeachers).values({ tenantId: tenant.id, classroomId: classA.id, userId: coTeacher.id, status: "active", addedByUserId: lead.id });
  // The class's own calendar names its zone (newest CLASSROOM calendar wins).
  await db.insert(schoolCalendars).values({ tenantId: tenant.id, scopeType: "CLASSROOM", scopeId: classA.id, name: "4A", timezone: "America/New_York" });

  const mkLearner = async (name: string, classroomId: string, opts: { removed?: boolean } = {}) => {
    const u = await mkUser(tenant.id, "LEARNER", name);
    const [l] = await db.insert(learners).values({ tenantId: tenant.id, userId: u.id, parentId: parent.id, name, gradeLevel: "4" }).returning();
    await db.insert(classroomEnrollments).values({ classroomId, learnerId: l.id, ...(opts.removed ? { removedAt: new Date() } : {}) });
    return l;
  };
  const taught = await mkLearner("Ava Taught", classA.id);
  const bridge = await mkLearner("Ben Bridge", classA.id);
  const practice = await mkLearner("Cal Practice", classA.id);
  const notStarted = await mkLearner("Dee NotStarted", classA.id);
  const removed = await mkLearner("Eli Removed", classA.id, { removed: true });

  // This week's weekly plan: objective 0 is mapped and confirmed, objective 1 proposed.
  const [plan] = await db
    .insert(weeklyPlans)
    .values({
      tenantId: tenant.id,
      createdBy: lead.id,
      scopeType: "CLASSROOM",
      scopeId: classA.id,
      subject: "math",
      timezone: "America/New_York",
      weekStart: PLAN_START,
      weekEnd: PLAN_END,
      state: "READY",
      objectives: [
        { orderIndex: 0, text: "Add and subtract multi-digit whole numbers", skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }], mappingStatus: "confirmed", mappingSource: "standard" },
        { orderIndex: 1, text: "Explain the strategy you used", skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }], mappingStatus: "proposed", mappingSource: "model" },
      ],
    })
    .returning();

  const session = async (learnerId: string, opts: {
    status?: string; day?: string; subject?: string; deliveryLevel?: string | null;
    prov?: Record<string, unknown>; objectiveIds?: string[]; completedAt?: string;
  }) =>
    db.insert(lessonSessions).values({
      tenantId: tenant.id,
      learnerId,
      tutorSku: "nova",
      subject: opts.subject ?? "Math",
      status: opts.status ?? "COMPLETED",
      deliveryLevel: "deliveryLevel" in opts ? opts.deliveryLevel : "4",
      effectiveDate: opts.day ?? "2026-10-20",
      curriculumProvenance: opts.prov ?? {},
      curriculumObjectiveIds: opts.objectiveIds ?? [],
      startedAt: new Date(`${opts.day ?? "2026-10-20"}T14:00:00Z`),
      completedAt: (opts.status ?? "COMPLETED") === "COMPLETED" ? new Date(opts.completedAt ?? `${opts.day ?? "2026-10-20"}T14:30:00Z`) : null,
    }).returning().then((rows: any[]) => rows[0]);
  /** The session's adaptive plan, as the Lesson Shell prepare writes it (instruction contract only matters here). */
  const plan_ = async (s: any, deliveryLevel: string, createdAt: string) =>
    db.insert(adaptiveLessonPlans).values({
      tenantId: tenant.id,
      learnerId: s.learnerId,
      lessonSessionId: s.id,
      subjectId: "math",
      tutorKey: "nova",
      plannerVersion: "ix03-test",
      targetStandard: {},
      accessPlan: {},
      scaffoldStart: 2,
      instructionContract: { curriculum: { deliveryLevel, targetGrade: "4", enrolledGrade: "4" } },
      createdAt: new Date(createdAt),
    });
  const wp = (index: number) => ({ weeklyPlan: { id: plan.id, revision: 1, weekStart: PLAN_START, weekEnd: PLAN_END, objectiveIndex: index } });
  const binding = (state: string, extra: Record<string, unknown> = {}) => ({ objectiveBinding: { state, classClaimAllowed: state !== "unbound", ...extra } });

  const shellTaught = await session(taught.id, { prov: { ...wp(0), ...binding("bound") }, completedAt: "2026-10-20T15:00:00Z" });
  await db.insert(adaptiveMasteryEvidence).values({
    tenantId: tenant.id,
    learnerId: taught.id,
    lessonSessionId: shellTaught.id,
    subjectKey: "math",
    skillId: "ccss-math.4.NBT.B.4",
    supportLevel: 0,
    attempted: 3,
    correct: 3,
    hintsUsed: 0,
    outcome: "mastered_independent",
    sourceSurface: "web_lesson_shell",
  });
  // Legacy (pre-BX06) row: a weekly-plan session with NO binding taught objective 1.
  await session(taught.id, { day: "2026-10-22", prov: { ...wp(1) } });
  await session(bridge.id, { deliveryLevel: "3", day: "2026-10-21", prov: { ...wp(0), ...binding("bridge", { destinationSkillId: "ccss-math.4.NBT.B.4" }) } });
  await session(practice.id, { day: "2026-10-21", prov: { ...wp(0), ...binding("unbound", { reason: "walk_outside_objective" }) } });
  // Not started: an open lesson this week, a bound lesson LAST week, and a
  // completed reading lesson this week — none of which teaches this objective.
  await session(notStarted.id, { status: "IN_PROGRESS", day: "2026-10-22", prov: { ...wp(0), ...binding("bound") } });
  await session(notStarted.id, { day: "2026-10-12", prov: { ...wp(0), ...binding("bound") } });
  await session(notStarted.id, { subject: "Reading", day: "2026-10-21", prov: { ...binding("bound") } });
  // A removed enrollment drops out of rows AND counts.
  await session(removed.id, { prov: { ...wp(0), ...binding("bound") } });

  // Syllabus source (class C): a published version whose unit is paced over the week.
  const [source] = await db.insert(curriculumSources).values({ tenantId: tenant.id, authorityType: "classroom_teacher", authorityRef: lead.id, authorityName: "Ms Lead", sourceType: "teacher_supplied" }).returning();
  const [version] = await db.insert(curriculumVersions).values({ sourceId: source.id, tenantId: tenant.id, subject: "math", gradeLevel: "4", title: `IX03 4 Math ${RUN}`, status: "PUBLISHED", createdBy: lead.id }).returning();
  await db.insert(curriculumVersionUnits).values({ versionId: version.id, termNumber: 1, orderIndex: 0, title: "Earlier unit", pacingStart: "2026-09-01", pacingEnd: "2026-10-16" });
  const [unit] = await db.insert(curriculumVersionUnits).values({ versionId: version.id, termNumber: 1, orderIndex: 1, title: "Place value", pacingStart: "2026-10-19", pacingEnd: "2026-11-06" }).returning();
  const [o1] = await db.insert(curriculumUnitObjectives).values({ unitId: unit.id, orderIndex: 0, objectiveText: "Round multi-digit numbers", skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }], mappingStatus: "confirmed", mappingSource: "standard" }).returning();
  const [o2] = await db.insert(curriculumUnitObjectives).values({ unitId: unit.id, orderIndex: 1, objectiveText: "Number talks", mappingStatus: "unmapped" }).returning();
  await db.insert(curriculumAssignments).values({ curriculumVersionId: version.id, tenantId: tenant.id, scopeType: "CLASSROOM", scopeId: classC.id, subject: "Math", effectiveFrom: "2026-09-01", status: "active", assignedBy: lead.id });
  const sBound = await mkLearner("Fay Syllabus", classC.id);
  const sBridge = await mkLearner("Gus Syllabus", classC.id);
  const sLegacy = await mkLearner("Hal Syllabus", classC.id);
  const sBridgeWide = await mkLearner("Ivy Syllabus", classC.id);
  const sBridgeNoId = await mkLearner("Jon Syllabus", classC.id);
  // Production shape: curriculum_objective_ids is the resolver's WHOLE-unit
  // list; the binding's objectiveId names the one objective the walk served.
  const studioBound = await session(sBound.id, { prov: binding("bound", { objectiveId: o1.id }), objectiveIds: [o1.id, o2.id] });
  await db.insert(adaptiveMasteryEvidence).values({
    tenantId: tenant.id,
    learnerId: sBound.id,
    lessonSessionId: studioBound.id,
    subjectKey: "math",
    skillId: "ccss-math.4.NBT.B.4",
    supportLevel: 0,
    attempted: 2,
    correct: 2,
    hintsUsed: 0,
    outcome: "mastered_independent",
    sourceSurface: "lesson_studio",
  });
  // A bridge naming no objective over a one-objective list: that objective.
  const gusBridge = await session(sBridge.id, { deliveryLevel: "2", prov: binding("bridge", { objectiveId: null }), objectiveIds: [o1.id] });
  await session(sBridgeWide.id, { deliveryLevel: "3", prov: binding("bridge", { objectiveId: o1.id }), objectiveIds: [o1.id, o2.id] });
  // A bridge naming no objective over a multi-objective unit pins none of them.
  await session(sBridgeNoId.id, { deliveryLevel: "2", prov: binding("bridge", { objectiveId: null }), objectiveIds: [o1.id, o2.id] });
  // Syllabus source has no legacy rule: a matching session with no binding is practice.
  await session(sLegacy.id, { prov: {}, objectiveIds: [o1.id] });
  // A Lesson Shell bridge: no delivery_level column, the band is on its
  // adaptive plan (the newest one wins); a row with both keeps its column.
  const sShell = await mkLearner("Kim Syllabus", classC.id);
  const shellBridge = await session(sShell.id, { deliveryLevel: null, prov: binding("bridge", { objectiveId: o1.id }), objectiveIds: [o1.id, o2.id] });
  await plan_(shellBridge, "2", "2026-10-20T14:00:00Z");
  await plan_(shellBridge, "3", "2026-10-20T14:05:00Z");
  await plan_(gusBridge, "1", "2026-10-20T14:00:00Z");

  Object.assign(w, {
    tenant, classA, classB, classC, plan, o1, o2,
    taught, bridge, practice, notStarted, removed, sBound, sBridge, sLegacy, sBridgeWide, sBridgeNoId, sShell,
    leadToken: await token(lead, "TEACHER", tenant.id),
    coToken: await token(coTeacher, "TEACHER", tenant.id),
    otherToken: await token(otherTeacher, "TEACHER", tenant.id),
    foreignToken: await token(foreignTeacher, "TEACHER", otherTenant.id),
    parentToken: await token(parent, "PARENT", tenant.id),
  });
});

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

function get(tokenValue: string | null, classroomId: string, query: Record<string, string> = {}) {
  const qs = new URLSearchParams(query).toString();
  return app.inject({
    method: "GET",
    url: `/api/learning/teacher/classes/${classroomId}/objective-coverage${qs ? `?${qs}` : ""}`,
    headers: tokenValue ? { authorization: `Bearer ${tokenValue}` } : {},
  });
}

function cellsByName(body: any): Map<string, any[]> {
  return new Map(body.students.map((s: any) => [s.displayName, s.cells]));
}

test("weekly plan: every state from persisted provenance; legacy rule; removed enrollment absent; band only on the bridge cell", { skip: SKIP }, async () => {
  const res = await get(w.leadToken, w.classA.id, { week: WEEK, include: "students" });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.objectiveSource, "weekly_plan");
  assert.equal(body.reason, null);
  assert.equal(body.subject, "math");
  assert.deepEqual(body.week, { start: PLAN_START, end: PLAN_END, timezone: "America/New_York" });
  assert.equal(body.studentRowsVisible, true);
  assert.deepEqual(body.objectives.map((o: any) => o.objectiveKey), [`wp:${w.plan.id}:0`, `wp:${w.plan.id}:1`]);
  assert.deepEqual(body.objectives.map((o: any) => [o.mappingStatus, o.steering]), [["confirmed", true], ["proposed", false]]);

  const names = body.students.map((s: any) => s.displayName).sort();
  assert.deepEqual(names, ["Ava Taught", "Ben Bridge", "Cal Practice", "Dee NotStarted"], "the removed enrollment is absent");
  assert.ok(!res.body.includes(w.removed.id));

  const cells = cellsByName(body);
  assert.deepEqual(cells.get("Ava Taught")!.map((c) => c.state), ["taught", "taught"], "objective 1 taught by a legacy no-binding row");
  assert.equal(cells.get("Ava Taught")![0].lastSessionAt, "2026-10-20T15:00:00.000Z");
  assert.deepEqual(cells.get("Ava Taught")![0].learning, {
    gradedAttempts: 3,
    independentCorrect: 3,
    learningStatus: "secure",
  });
  assert.deepEqual(cells.get("Ben Bridge")!.map((c) => c.state), ["building_toward", "practice_only"]);
  assert.equal(cells.get("Ben Bridge")![0].deliveryBand, "3", "the child's own band, on their own bridge cell");
  assert.deepEqual(cells.get("Cal Practice")!.map((c) => c.state), ["practice_only", "practice_only"]);
  assert.equal(cells.get("Cal Practice")![0].learning, undefined, "completion without evidence stays unscored");
  const dee = cells.get("Dee NotStarted")!;
  assert.deepEqual(dee.map((c) => c.state), ["not_started", "not_started"], "last week's lesson and a reading lesson do not count");
  assert.equal(dee[0].inProgress, true);
  assert.equal(dee[0].lastSessionAt, null);
  assert.equal(cells.get("Ava Taught")![0].inProgress, false);

  for (const row of body.students) {
    for (const cell of row.cells) {
      if (cell.state !== "building_toward") assert.equal(cell.deliveryBand, null, `${row.displayName}:${cell.state}`);
    }
  }
  assert.deepEqual(body.objectives[0].counts, { taught: 1, building_toward: 1, practice_only: 1, not_started: 1 });
  assert.deepEqual(body.objectives[1].counts, { taught: 1, building_toward: 0, practice_only: 2, not_started: 1 });
});

test("class view (no include): counts only — students null, no learner id, name or band in the body", { skip: SKIP }, async () => {
  const res = await get(w.leadToken, w.classA.id, { week: WEEK });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.students, null);
  assert.equal(body.studentRowsVisible, false);
  assert.deepEqual(body.objectives[0].counts, { taught: 1, building_toward: 1, practice_only: 1, not_started: 1 });
  for (const leak of [w.taught.id, w.bridge.id, "Ava Taught", "Ben Bridge", "deliveryBand", "learning", "gradedAttempts", "independentCorrect"]) {
    assert.ok(!res.body.includes(leak), `class view leaked ${leak}`);
  }
  // Any include value other than "students" is the class view too.
  const other = await get(w.leadToken, w.classA.id, { week: WEEK, include: "everything" });
  assert.equal(other.json().students, null);
});

test("syllabus unit: the paced unit's objectives; bound / bridge by objective id; no legacy rule outside a weekly plan", { skip: SKIP }, async () => {
  const res = await get(w.leadToken, w.classC.id, { week: WEEK, subject: "Math", include: "students" });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.objectiveSource, "syllabus_unit");
  // ISO week Mon–Sun containing the date; the zone falls back to the platform default.
  assert.deepEqual(body.week, { start: "2026-10-19", end: "2026-10-25", timezone: "America/Chicago" });
  assert.deepEqual(body.objectives.map((o: any) => [o.objectiveKey, o.objectiveId, o.mappingStatus, o.steering]), [
    [w.o1.id, w.o1.id, "confirmed", true],
    [w.o2.id, w.o2.id, "unmapped", false],
  ]);
  const cells = cellsByName(body);
  assert.equal(cells.get("Fay Syllabus")![0].state, "taught");
  assert.deepEqual(cells.get("Fay Syllabus")![0].learning, {
    gradedAttempts: 2,
    independentCorrect: 2,
    learningStatus: "secure",
  }, "Studio evidence uses the session's curriculum provenance and lesson_studio evidence");
  assert.equal(cells.get("Gus Syllabus")![0].state, "building_toward");
  assert.equal(cells.get("Gus Syllabus")![0].deliveryBand, "2", "the column wins over the plan's band");
  assert.equal(cells.get("Hal Syllabus")![0].state, "practice_only");
  assert.equal(cells.get("Ivy Syllabus")![0].state, "building_toward");
  assert.equal(cells.get("Ivy Syllabus")![0].deliveryBand, "3");
  assert.equal(cells.get("Jon Syllabus")![0].state, "practice_only", "a bridge naming no objective over a multi-objective unit");
  // A Lesson Shell bridge (no delivery_level column): the band of its newest
  // adaptive plan.
  assert.equal(cells.get("Kim Syllabus")![0].state, "building_toward");
  assert.equal(cells.get("Kim Syllabus")![0].deliveryBand, "3", "the newest plan's instruction-contract band");
  // The whole-unit curriculum_objective_ids list never credits the objectives
  // the lesson was not bound to (taught vs merely labelled).
  for (const name of ["Fay Syllabus", "Gus Syllabus", "Hal Syllabus", "Ivy Syllabus", "Jon Syllabus", "Kim Syllabus"]) {
    assert.equal(cells.get(name)![1].state, "practice_only", `${name}: a math lesson this week, not objective 2`);
    assert.equal(cells.get(name)![1].deliveryBand, null, name);
  }
  assert.deepEqual(body.objectives[0].counts, { taught: 1, building_toward: 3, practice_only: 2, not_started: 0 });
  assert.deepEqual(body.objectives[1].counts, { taught: 0, building_toward: 0, practice_only: 6, not_started: 0 });
});

test("no class objective this week → typed reason, empty objectives, no rows", { skip: SKIP }, async () => {
  const res = await get(w.leadToken, w.classA.id, { week: "2026-12-15", include: "students" });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.objectiveSource, null);
  assert.equal(body.reason, "no_class_objective_this_week");
  assert.deepEqual(body.objectives, []);
  assert.equal(body.students, null);
  assert.equal(body.studentRowsVisible, false);
  assert.deepEqual(body.week, { start: "2026-12-14", end: "2026-12-20", timezone: "America/New_York" });
});

test("authority: lead and active co-teacher read; another class's teacher 403, a parent 403, another tenant 404, no token 401", { skip: SKIP }, async () => {
  assert.equal((await get(w.coToken, w.classA.id, { week: WEEK, include: "students" })).statusCode, 200);
  const other = await get(w.otherToken, w.classA.id, { week: WEEK, include: "students" });
  assert.equal(other.statusCode, 403);
  assert.equal(other.json().error.code, "not_class_teacher");
  const parent = await get(w.parentToken, w.classA.id, { week: WEEK });
  assert.equal(parent.statusCode, 403);
  const foreign = await get(w.foreignToken, w.classA.id, { week: WEEK });
  assert.equal(foreign.statusCode, 404);
  assert.equal(foreign.json().error.code, "classroom_not_found");
  assert.equal((await get(null, w.classA.id, { week: WEEK })).statusCode, 401);
  // The other teacher reads their OWN class (no plan there → typed reason).
  assert.equal((await get(w.otherToken, w.classB.id, { week: WEEK })).json().reason, "no_class_objective_this_week");
});

test("typed 400s: a class with no subject needs ?subject=; week must be a real YYYY-MM-DD", { skip: SKIP }, async () => {
  const noSubject = await get(w.leadToken, w.classC.id, { week: WEEK });
  assert.equal(noSubject.statusCode, 400);
  assert.equal(noSubject.json().error.code, "subject_required");
  for (const week of ["2026-02-31", "next week", "20261021"]) {
    const bad = await get(w.leadToken, w.classA.id, { week });
    assert.equal(bad.statusCode, 400, week);
    assert.equal(bad.json().error.code, "invalid_week", week);
  }
});

test("contract: the three live bodies' key sets equal the frozen fixtures (payloads.ts section 12)", { skip: SKIP }, async () => {
  const full = (await get(w.leadToken, w.classA.id, { week: WEEK, include: "students" })).json();
  const cls = (await get(w.leadToken, w.classA.id, { week: WEEK })).json();
  const none = (await get(w.leadToken, w.classA.id, { week: "2026-12-15" })).json();
  assertSameShape(full, FIXTURE_TEACHER_OBJECTIVE_COVERAGE as any, "include=students");
  assertSameShape(cls, FIXTURE_CLASS_OBJECTIVE_COVERAGE as any, "class view");
  assertSameShape(none, FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE as any, "no objective");
  assertSameShape(full.week, FIXTURE_TEACHER_OBJECTIVE_COVERAGE.week as any, "week");
  assertSameShape(full.objectives[0], FIXTURE_TEACHER_OBJECTIVE_COVERAGE.objectives[0] as any, "objective");
  assertSameShape(full.objectives[0].counts, FIXTURE_TEACHER_OBJECTIVE_COVERAGE.objectives[0]!.counts as any, "counts");
  assertSameShape(full.students[0], FIXTURE_TEACHER_OBJECTIVE_COVERAGE.students![0] as any, "student row");
  const bridgeCell = full.students.find((s: any) => s.displayName === "Ben Bridge").cells[0];
  assertSameShape(bridgeCell, FIXTURE_TEACHER_OBJECTIVE_COVERAGE.students![0]!.cells[0] as any, "cell");
  for (const row of full.students) {
    for (const cell of row.cells) assert.ok((OBJECTIVE_COVERAGE_STATES as readonly string[]).includes(cell.state));
  }
});

test("SG07: after the plan is revised, a session answers to the objective it was FOR — not to whatever now sits at its old position", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const [original] = await db.select().from(d.weeklyPlans).where(eq(d.weeklyPlans.id, w.plan.id)).limit(1);
  // A fifth child taught objective 0 under revision 1, with the full block
  // the lesson shell now persists (stable id + wording digest).
  const rev1 = d.assignWeeklyObjectiveIds(original.objectives, null, 1);
  await db.update(d.weeklyPlans).set({ objectives: rev1 }).where(eq(d.weeklyPlans.id, w.plan.id));
  const [evidence] = await db
    .insert(d.lessonSessions)
    .values({
      tenantId: original.tenantId,
      learnerId: w.notStarted.id,
      tutorSku: "math-tutor",
      subject: "math",
      status: "COMPLETED",
      startedAt: new Date("2026-10-23T14:00:00Z"),
      completedAt: new Date("2026-10-23T14:20:00Z"),
      curriculumProvenance: {
        weeklyPlan: {
          id: w.plan.id,
          revision: 1,
          objectiveIndex: 0,
          planObjectiveId: rev1[0].id,
          objectiveContentHash: d.weeklyObjectiveContentHash(rev1[0].text),
          objectiveText: rev1[0].text,
        },
        objectiveBinding: { state: "bound", classClaimAllowed: true },
      },
    })
    .returning();
  try {
    const before = cellsByName((await get(w.leadToken, w.classA.id, { week: WEEK, include: "students" })).json());
    // (A completed lesson this week that was not for an objective reads as practice on it.)
    assert.deepEqual(before.get("Dee NotStarted")!.map((c) => c.state), ["taught", "practice_only"]);

    // Revision 2: a new objective takes position 0; the taught one moves to position 2.
    const rev2 = d.assignWeeklyObjectiveIds(
      [{ text: "Round whole numbers to any place", mappingStatus: "unmapped", skillRefs: [] }, rev1[1], rev1[0]],
      rev1,
      2,
    );
    await db.update(d.weeklyPlans).set({ objectives: rev2, revision: 2 }).where(eq(d.weeklyPlans.id, w.plan.id));
    const body = (await get(w.leadToken, w.classA.id, { week: WEEK, include: "students" })).json();
    assert.deepEqual(
      body.objectives.map((o: any) => o.text),
      ["Round whole numbers to any place", rev1[1].text, rev1[0].text],
    );
    const after = cellsByName(body);
    assert.deepEqual(
      after.get("Dee NotStarted")!.map((c) => c.state),
      ["practice_only", "practice_only", "taught"],
      "the credit followed the objective; the new objective at position 0 is not shown as taught",
    );
    // Sessions that recorded only a position under revision 1 are history
    // now: no child is shown as taught, or building toward, the NEW objective.
    assert.equal(body.objectives[0].counts.taught, 0);
    assert.equal(body.objectives[0].counts.building_toward, 0);
    assert.ok([...after.values()].every((cells) => !["taught", "building_toward"].includes(cells[0].state)));
    assert.equal(body.objectives[2].counts.taught, 1);
  } finally {
    await db.delete(d.lessonSessions).where(eq(d.lessonSessions.id, evidence.id));
    await db
      .update(d.weeklyPlans)
      .set({ objectives: original.objectives, revision: original.revision })
      .where(eq(d.weeklyPlans.id, w.plan.id));
  }
});

test("class objective signals are learner-private, state-specific, sanitized, and idempotent", () => {
  const coverage: ObjectiveCoveragePayload = {
    classroomId: "class-1",
    subject: "math",
    week: { start: "2026-10-19", end: "2026-10-25", timezone: "UTC" },
    objectiveSource: "weekly_plan",
    reason: null,
    objectives: [
      { objectiveKey: "o1", objectiveId: "o1", text: "Round whole numbers to any place", mappingStatus: null, steering: false, counts: { taught: 1, building_toward: 0, practice_only: 0, not_started: 0 } },
      { objectiveKey: "o2", objectiveId: "o2", text: "CCSS.MATH.3.NBT.1 Compare values using a number line", mappingStatus: null, steering: false, counts: { taught: 0, building_toward: 1, practice_only: 0, not_started: 0 } },
      { objectiveKey: "o3", objectiveId: "o3", text: "Use models to explain fractions in lesson-plan.pdf", mappingStatus: null, steering: false, counts: { taught: 0, building_toward: 0, practice_only: 1, not_started: 0 } },
      { objectiveKey: "o4", objectiveId: "o4", text: "Compare fractions", mappingStatus: null, steering: false, counts: { taught: 0, building_toward: 0, practice_only: 0, not_started: 1 } },
      { objectiveKey: "o5", objectiveId: "o5", text: "Zoë Li compares quantities", mappingStatus: null, steering: false, counts: { taught: 1, building_toward: 0, practice_only: 0, not_started: 0 } },
      { objectiveKey: "o6", objectiveId: "o6", text: "Use an IEP accommodation for ADHD", mappingStatus: null, steering: false, counts: { taught: 1, building_toward: 0, practice_only: 0, not_started: 0 } },
    ],
    studentRowsVisible: true,
    students: [
      {
        learnerId: "learner-a",
        displayName: "Milo One",
        cells: [
          { objectiveKey: "o1", state: "taught", deliveryBand: null, inProgress: false, lastSessionAt: null, learning: { gradedAttempts: 3, independentCorrect: 3, learningStatus: "secure" } },
          { objectiveKey: "o2", state: "building_toward", deliveryBand: "Grade 2", inProgress: false, lastSessionAt: null, learning: { gradedAttempts: 1, independentCorrect: 0, learningStatus: "developing" } },
          { objectiveKey: "o3", state: "practice_only", deliveryBand: null, inProgress: false, lastSessionAt: null },
          { objectiveKey: "o4", state: "not_started", deliveryBand: null, inProgress: false, lastSessionAt: null },
          { objectiveKey: "o5", state: "taught", deliveryBand: null, inProgress: false, lastSessionAt: null },
          { objectiveKey: "o6", state: "taught", deliveryBand: null, inProgress: false, lastSessionAt: null },
        ],
      },
      {
        learnerId: "learner-b",
        displayName: "Zoë Li",
        cells: [
          { objectiveKey: "o1", state: "practice_only", deliveryBand: null, inProgress: false, lastSessionAt: null },
          { objectiveKey: "o2", state: "not_started", deliveryBand: null, inProgress: false, lastSessionAt: null },
          { objectiveKey: "o3", state: "taught", deliveryBand: null, inProgress: false, lastSessionAt: null },
          { objectiveKey: "o4", state: "not_started", deliveryBand: null, inProgress: false, lastSessionAt: null },
          { objectiveKey: "o5", state: "not_started", deliveryBand: null, inProgress: false, lastSessionAt: null },
          { objectiveKey: "o6", state: "not_started", deliveryBand: null, inProgress: false, lastSessionAt: null },
        ],
      },
    ],
  };

  const first = buildClassObjectiveStatusSignalBatches(coverage);
  const second = buildClassObjectiveStatusSignalBatches(coverage);
  assert.deepEqual(second, first, "reruns keep the same signal payload");
  const firstKeys = first.flatMap((batch) =>
    batch.signals.map((signal) => classObjectiveStatusSignalIdempotencyKey(batch.learnerId, signal.metadata)),
  );
  const secondKeys = second.flatMap((batch) =>
    batch.signals.map((signal) => classObjectiveStatusSignalIdempotencyKey(batch.learnerId, signal.metadata)),
  );
  assert.deepEqual(secondKeys, firstKeys, "reruns keep the exact type/learner/subject/objective/week keys");
  assert.deepEqual(first.map((batch) => batch.learnerId), ["learner-a", "learner-b"]);
  assert.equal(first[0]!.signals.length, 4, "not_started cells do not emit");
  assert.deepEqual(first[0]!.signals.map((signal) => signal.metadata.coverageState), ["taught", "building_toward", "practice_only", "taught"]);
  assert.deepEqual(first[0]!.signals.map((signal) => signal.value), ["taught", "building_toward", "practice_only", "taught"]);
  assert.ok(first[0]!.signals.every((signal) => signal.source === "lesson" && signal.metric === "class_objective_status"));
  assert.equal(first[0]!.signals[1]!.metadata.learningStatus, "developing");
  assert.equal(first[0]!.signals[0]!.metadata.coverageSource, "weekly_plan");
  assert.equal(first[0]!.signals[1]!.metadata.objectiveText, "Compare values using a number line");
  assert.equal(first[0]!.signals[2]!.metadata.objectiveText, "Use models to explain fractions in");
  assert.equal(first[0]!.signals[3]!.metadata.objectiveText, "compares quantities");
  assert.ok(first[0]!.signals.every((signal) => !JSON.stringify(signal).includes("Zoë Li")));
  assert.ok(first[0]!.signals.every((signal) => !JSON.stringify(signal).includes("Milo One")));
  assert.ok(first[0]!.signals.every((signal) => !JSON.stringify(signal).includes("learner-b")));
  assert.ok(first[0]!.signals.every((signal) => !/\b(?:IEP|ADHD)\b/.test(JSON.stringify(signal))));
  assert.ok(first[0]!.signals.every((signal) => !JSON.stringify(signal).includes("Grade 2")));
  assert.equal(firstKeys[0], "class_objective_update:learner-a:math:o1:2026-10-19");
  assert.ok(firstKeys.includes("class_objective_update:learner-b:math:o3:2026-10-19"));
});
