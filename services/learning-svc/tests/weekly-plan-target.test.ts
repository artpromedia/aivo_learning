/**
 * CC-14/D07 — the direct weekly-plan overlay on the instructional target.
 *
 * Real-Postgres cases pin the selection truth: a LEARNER-scope plan (the
 * closer authority) outranks a CLASSROOM plan reached via live enrollment;
 * scheduled, expired, withdrawn/superseded and other-subject plans NEVER
 * apply (an expired or withdrawn revision cannot resurface regardless of
 * job timing); no plan → null, which callers surface as "weekly plan
 * absent", never blocked. Pure cases pin the planner fold: the plan's
 * authored objective text becomes the target with
 * sourceType teacher_uploaded_plan; syllabus ids ride along only when the
 * plan itself pins them.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  fetchActiveWeeklyPlan,
  plannerTargetFromWeeklyPlan,
  type ActiveWeeklyPlan,
} from "../src/services/weekly-plan-target.js";

const SKIP = !process.env.DATABASE_URL;
const RUN = randomUUID().slice(0, 8);

function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

let db: any;
let closeDbFn: any;
let ids: Record<string, string> = {};

async function boot() {
  if (db) return;
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, weeklyPlans } = dbmod as any;

  const [tenant] = await db.insert(tenants).values({ name: `WkTarget ${RUN}`, type: "B2B_DISTRICT" }).returning();
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "WkT Teacher", role: "TEACHER", email: `wkt-t-${RUN}@test.local` })
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "WkT Parent", role: "PARENT", email: `wkt-p-${RUN}@test.local` })
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "WkT Learner", role: "LEARNER", email: `wkt-l-${RUN}@test.local` })
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "WkT Learner", gradeLevel: "3" })
    .returning();
  const [school] = await db.insert(schools).values({ tenantId: tenant.id, name: `WkT School ${RUN}` }).returning();
  const [cls] = await db
    .insert(classrooms)
    .values({ schoolId: school.id, name: "WkT Room", subject: "math", teacherId: teacher.id })
    .returning();
  await db.insert(classroomEnrollments).values({ classroomId: cls.id, learnerId: learner.id });

  async function plan(overrides: Record<string, unknown>) {
    const [row] = await db
      .insert(weeklyPlans)
      .values({
        tenantId: tenant.id,
        createdBy: teacher.id,
        scopeType: "CLASSROOM",
        scopeId: cls.id,
        subject: "math",
        weekStart: isoDay(-2),
        weekEnd: isoDay(4),
        objectives: [{ orderIndex: 0, text: "Classroom objective" }],
        state: "READY",
        ...overrides,
      })
      .returning();
    return row.id;
  }

  ids = {
    tenantId: tenant.id,
    learnerId: learner.id,
    classroomId: cls.id,
    schoolId: school.id,
    classroomPlan: await plan({}),
    expiredPlan: await plan({ weekStart: isoDay(-20), weekEnd: isoDay(-14), objectives: [{ orderIndex: 0, text: "Old" }] }),
    scheduledPlan: await plan({ weekStart: isoDay(10), weekEnd: isoDay(16), objectives: [{ orderIndex: 0, text: "Future" }] }),
    withdrawnPlan: await plan({ state: "WITHDRAWN", objectives: [{ orderIndex: 0, text: "Withdrawn" }] }),
    otherSubjectPlan: await plan({ subject: "science", objectives: [{ orderIndex: 0, text: "Science" }] }),
  };
}

after(async () => {
  if (!db) return;
  const dbmod = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { weeklyPlans, classroomEnrollments, classrooms, schools, learners, users, tenants } = dbmod as any;
  await db.delete(weeklyPlans).where(eq(weeklyPlans.tenantId, ids.tenantId));
  await db.delete(classroomEnrollments).where(eq(classroomEnrollments.classroomId, ids.classroomId));
  await db.delete(classrooms).where(eq(classrooms.schoolId, ids.schoolId));
  await db.delete(schools).where(eq(schools.tenantId, ids.tenantId));
  await db.delete(learners).where(eq(learners.tenantId, ids.tenantId));
  await db.delete(users).where(eq(users.tenantId, ids.tenantId));
  await db.delete(tenants).where(eq(tenants.id, ids.tenantId));
  await closeDbFn(db);
});

test("a classroom plan applies through live enrollment; expired/scheduled/withdrawn/other-subject never do", { skip: SKIP }, async () => {
  await boot();
  const plan = await fetchActiveWeeklyPlan(db, ids.learnerId, "math");
  assert.ok(plan, "found the applicable plan");
  assert.equal(plan!.id, ids.classroomPlan);
  assert.equal(plan!.objectives[0].text, "Classroom objective");

  // Subject isolation: science plan exists but math ask never returns it,
  // and a science ask returns only the science plan.
  const science = await fetchActiveWeeklyPlan(db, ids.learnerId, "science");
  assert.equal(science!.id, ids.otherSubjectPlan);

  const none = await fetchActiveWeeklyPlan(db, ids.learnerId, "ela");
  assert.equal(none, null);
});

test("a LEARNER-scope plan (closer authority) outranks the classroom plan", { skip: SKIP }, async () => {
  await boot();
  const dbmod = await import("@aivo/db");
  const { weeklyPlans } = dbmod as any;
  const { eq } = await import("drizzle-orm");
  const [direct] = await db
    .insert(weeklyPlans)
    .values({
      tenantId: ids.tenantId,
      createdBy: (await db.select().from((dbmod as any).users).where(eq((dbmod as any).users.tenantId, ids.tenantId)).limit(1))[0].id,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      subject: "math",
      weekStart: isoDay(-2),
      weekEnd: isoDay(4),
      objectives: [{ orderIndex: 0, text: "Direct objective for this child" }],
      state: "READY",
    })
    .returning();
  const plan = await fetchActiveWeeklyPlan(db, ids.learnerId, "math");
  assert.equal(plan!.id, direct.id);
  assert.equal(plan!.scopeType, "LEARNER");
});

test("plannerTargetFromWeeklyPlan folds the authored objective, never a relabel", { skip: SKIP }, () => {
  const plan: ActiveWeeklyPlan = {
    id: "p1",
    revision: 2,
    scopeType: "LEARNER",
    subject: "math",
    curriculumVersionId: "v-1",
    weekStart: "2026-09-14",
    weekEnd: "2026-09-20",
    timezone: "UTC",
    objectives: [{ orderIndex: 0, text: "Skip counting by fives", syllabusUnitId: null, syllabusObjectiveId: null }],
  };
  const base = { curriculumVersionId: "v-1", unitId: "u-9", unitTitle: "Counting", objectiveText: "Resolver objective", gradeTarget: "3" };
  const folded = plannerTargetFromWeeklyPlan(plan, base as any);
  assert.equal(folded.objectiveText, "Skip counting by fives");
  assert.equal(folded.sourceType, "teacher_uploaded_plan");
  // Same version → the syllabus unit rides along; grade target is preserved.
  assert.equal(folded.unitId, "u-9");
  assert.equal(folded.gradeTarget, "3");

  // Different version → no borrowed unit labels from the resolver's version.
  const foreign = plannerTargetFromWeeklyPlan({ ...plan, curriculumVersionId: "v-2" }, base as any);
  assert.equal(foreign.unitId, null);
  assert.equal(foreign.unitTitle, null);
  assert.equal(foreign.curriculumVersionId, "v-2");
});
