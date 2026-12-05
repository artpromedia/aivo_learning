/**
 * DV11 wiring (audit I3): the daily pass that runs Devin's
 * `produceClassObjectiveStatusSignals` for each class with objectives today.
 *
 * Pins:
 *   - the flag: off unless LEARNING_CLASS_OBJECTIVE_SIGNALS is `on`;
 *   - which classes are swept: a READY weekly plan covering today or an
 *     active class assignment in effect today; not a superseded plan, an
 *     ended assignment, a learner-scoped plan or a non-UUID scope id;
 *     `limit` caps the list;
 *   - each class is produced with today's date, and one class that throws
 *     does not stop the rest;
 *   - end to end through the real producer: a bound lesson this week sends a
 *     class objective status signal (state `taught`) for that learner to
 *     recommendation-svc.
 *
 * The class query reads the whole local database, so assertions name this
 * suite's classes rather than an exact list. The date is fixed in the future
 * (Wed 2031-03-12) so other suites' dated rows do not match by accident.
 *
 * Skipped when DATABASE_URL is unset (fails under AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  classObjectiveSignalsEnabled,
  classroomsWithObjectivesOn,
  sweepClassObjectiveSignalsOnce,
} from "../src/services/class-objective-signal-sweep.js";
import { CLASS_OBJECTIVE_STATUS_METRIC } from "@aivo/aivo-intelligence-contracts";
import { produceClassObjectiveStatusSignals } from "../src/routes/teacher-objective-coverage.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
const TODAY = "2031-03-12";
const WEEK_START = "2031-03-10";
const WEEK_END = "2031-03-14";

let db: any;
let closeDb: any;
const c: Record<string, any> = {};

before(async () => {
  if (SKIP) return;
  const dbmod: any = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const {
    tenants, users, schools, classrooms, classroomEnrollments, learners, weeklyPlans, lessonSessions,
    curriculumSources, curriculumVersions, curriculumAssignments,
  } = dbmod;

  const [tenant] = await db.insert(tenants).values({ name: `DV11 sweep ${RUN}`, type: "B2B_DISTRICT" }).returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `DV11 School ${RUN}` }).returning();
  const mkUser = async (role: string, name: string) =>
    (await db.insert(users).values({ tenantId: tenant.id, role, name, email: `dv11-sweep-${role.toLowerCase()}-${randomUUID().slice(0, 8)}@test.local` }).returning())[0];
  const teacher = await mkUser("TEACHER", "Ms Sweep");
  const parent = await mkUser("PARENT", "A Parent");
  const mkClass = async (name: string) =>
    (await db.insert(classrooms).values({ tenantId: tenant.id, schoolId: school.id, name, subject: "Math", gradeLevel: "4", teacherId: teacher.id }).returning())[0];
  c.tenant = tenant;
  c.planClass = await mkClass(`DV11 plan ${RUN}`);
  c.assignedClass = await mkClass(`DV11 assigned ${RUN}`);
  c.supersededClass = await mkClass(`DV11 superseded ${RUN}`);
  c.endedClass = await mkClass(`DV11 ended ${RUN}`);

  const plan = (scopeType: string, scopeId: string, state: string) =>
    db.insert(weeklyPlans).values({
      tenantId: tenant.id,
      createdBy: teacher.id,
      scopeType,
      scopeId,
      subject: "math",
      timezone: "America/New_York",
      weekStart: WEEK_START,
      weekEnd: WEEK_END,
      state,
      objectives: [
        { orderIndex: 0, text: "Add and subtract multi-digit whole numbers", skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }], mappingStatus: "confirmed", mappingSource: "standard" },
      ],
    }).returning().then((rows: any[]) => rows[0]);
  c.plan = await plan("CLASSROOM", c.planClass.id, "READY");
  await plan("CLASSROOM", c.supersededClass.id, "SUPERSEDED");

  const [source] = await db.insert(curriculumSources).values({ tenantId: tenant.id, authorityType: "classroom_teacher", authorityRef: teacher.id, authorityName: "Ms Sweep", sourceType: "teacher_supplied" }).returning();
  const [version] = await db.insert(curriculumVersions).values({ sourceId: source.id, tenantId: tenant.id, subject: "math", gradeLevel: "4", title: `DV11 4 Math ${RUN}`, status: "PUBLISHED", createdBy: teacher.id }).returning();
  const assign = (scopeId: string, effectiveFrom: string, effectiveTo: string | null) =>
    db.insert(curriculumAssignments).values({ curriculumVersionId: version.id, tenantId: tenant.id, scopeType: "CLASSROOM", scopeId, subject: "Math", effectiveFrom, effectiveTo, status: "active", assignedBy: teacher.id });
  await assign(c.assignedClass.id, "2031-03-01", null);
  await assign(c.endedClass.id, "2031-01-05", "2031-03-06");
  c.textScope = `dv11-not-a-class-${RUN}`;
  await assign(c.textScope, "2031-03-01", null);

  // A learner-scoped READY plan names a learner id, never a class.
  const learnerUser = await mkUser("LEARNER", "Ava Sweep");
  const [learner] = await db.insert(learners).values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Ava Sweep", gradeLevel: "4" }).returning();
  await db.insert(classroomEnrollments).values({ classroomId: c.planClass.id, learnerId: learner.id });
  c.learner = learner;
  await plan("LEARNER", learner.id, "READY");

  // A bound, completed lesson on the plan's objective this week.
  await db.insert(lessonSessions).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    tutorSku: "nova",
    subject: "Math",
    status: "COMPLETED",
    deliveryLevel: "4",
    effectiveDate: TODAY,
    curriculumProvenance: {
      weeklyPlan: { id: c.plan.id, revision: 1, weekStart: WEEK_START, weekEnd: WEEK_END, objectiveIndex: 0 },
      objectiveBinding: { state: "bound", classClaimAllowed: true },
    },
    curriculumObjectiveIds: [],
    startedAt: new Date(`${TODAY}T14:00:00Z`),
    completedAt: new Date(`${TODAY}T14:30:00Z`),
  });
});

after(async () => {
  if (SKIP) return;
  await closeDb?.();
});

test("the sweep is off unless LEARNING_CLASS_OBJECTIVE_SIGNALS is on", () => {
  assert.equal(classObjectiveSignalsEnabled({}), false);
  assert.equal(classObjectiveSignalsEnabled({ LEARNING_CLASS_OBJECTIVE_SIGNALS: "" }), false);
  assert.equal(classObjectiveSignalsEnabled({ LEARNING_CLASS_OBJECTIVE_SIGNALS: "off" }), false);
  assert.equal(classObjectiveSignalsEnabled({ LEARNING_CLASS_OBJECTIVE_SIGNALS: "true" }), false);
  assert.equal(classObjectiveSignalsEnabled({ LEARNING_CLASS_OBJECTIVE_SIGNALS: "on" }), true);
  assert.equal(classObjectiveSignalsEnabled({ LEARNING_CLASS_OBJECTIVE_SIGNALS: " ON " }), true);
});

test("a READY class plan or an active class assignment selects the class; nothing else does", { skip: SKIP }, async () => {
  const ids = new Set(await classroomsWithObjectivesOn(db, TODAY, 100_000));
  assert.ok(ids.has(c.planClass.id), "READY weekly plan covering today");
  assert.ok(ids.has(c.assignedClass.id), "active assignment in effect today");
  assert.ok(!ids.has(c.supersededClass.id), "a superseded plan is not this week's objectives");
  assert.ok(!ids.has(c.endedClass.id), "an assignment that ended before today");
  assert.ok(!ids.has(c.learner.id), "a learner-scoped plan names a learner, not a class");
  assert.ok(!ids.has(c.textScope), "a non-UUID assignment scope is not a classroom id");
  // The week before the plan starts and before the assignment takes effect.
  const before = new Set(await classroomsWithObjectivesOn(db, "2031-02-26", 100_000));
  assert.ok(!before.has(c.planClass.id));
  assert.ok(!before.has(c.assignedClass.id));
  assert.equal((await classroomsWithObjectivesOn(db, TODAY, 1)).length, 1, "limit caps the list");
});

test("each class is produced for today, and a class that throws does not stop the others", { skip: SKIP }, async () => {
  const calls: Array<{ classroomId: string; weekOf: string }> = [];
  const warnings: unknown[] = [];
  const stats = await sweepClassObjectiveSignalsOnce(db, {
    today: TODAY,
    log: { warn: (obj) => warnings.push(obj) },
    produce: async (_db, input) => {
      calls.push({ classroomId: input.classroomId, weekOf: input.weekOf });
      if (input.classroomId === c.planClass.id) throw new Error("coverage read failed");
      if (input.classroomId === c.assignedClass.id) return { emittedSignals: 2, failedLearners: ["l-1"] };
      return { emittedSignals: 0, failedLearners: [] };
    },
  });
  const mine = calls.filter((call) => call.classroomId === c.planClass.id || call.classroomId === c.assignedClass.id);
  assert.equal(mine.length, 2);
  assert.ok(calls.every((call) => call.weekOf === TODAY));
  assert.equal(stats.classrooms, calls.length);
  assert.equal(stats.failedClassrooms, 1);
  assert.equal(stats.emittedSignals, 2);
  assert.equal(stats.failedLearners, 1);
  assert.deepEqual(warnings, [{ classroomId: c.planClass.id, err: "coverage read failed" }]);
});

test("end to end: a bound lesson this week sends the learner's class objective signal", { skip: SKIP }, async () => {
  const posts: Array<{ url: string; body: any }> = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any) => {
    posts.push({ url: String(url), body: JSON.parse(String(init?.body ?? "null")) });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const stats = await sweepClassObjectiveSignalsOnce(db, {
      today: TODAY,
      // Only this suite's class reaches the real producer; other suites' classes
      // in the shared database are not this test's concern.
      produce: async (dbArg, input) =>
        input.classroomId === c.planClass.id
          ? produceClassObjectiveStatusSignals(dbArg, input)
          : { emittedSignals: 0, failedLearners: [] },
    });
    assert.equal(stats.failedClassrooms, 0);
    assert.ok(stats.emittedSignals >= 1, "at least one signal sent");
    const mine = posts.filter((p) => p.body?.learnerId === c.learner.id);
    assert.ok(mine.length >= 1, "the learner's signal was posted");
    for (const p of mine) {
      assert.match(p.url, /\/api\/recommendations\/candidates$/);
      assert.equal(p.body.tenantId, c.tenant.id);
      assert.equal(p.body.signals.length, 1);
      assert.equal(p.body.signals[0].metric, CLASS_OBJECTIVE_STATUS_METRIC);
      assert.equal(p.body.signals[0].value, "taught");
      assert.equal(p.body.signals[0].metadata.weekOf, WEEK_START);
    }
  } finally {
    globalThis.fetch = realFetch;
  }
});
