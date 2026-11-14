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

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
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
  const { tenants, users, learners, schools, classrooms, classroomEnrollments, weeklyPlans, learnerTeachers } = dbmod as any;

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
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "WkT Room", subject: "math", teacherId: teacher.id })
    .returning();
  await db.insert(classroomEnrollments).values({ classroomId: cls.id, learnerId: learner.id });
  // BX06: a LEARNER-scope plan steers only while its author holds a LIVE
  // teacher relationship to the learner (the read-side recheck).
  await db.insert(learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `wkt-t-${RUN}@test.local`,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  });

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
    teacherId: teacher.id,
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
  const { lessonSessions, weeklyPlans, classroomEnrollments, classrooms, schools, learners, users, tenants, learnerTeachers } = dbmod as any;
  await db.delete(lessonSessions).where(eq(lessonSessions.tenantId, ids.tenantId));
  await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, ids.tenantId));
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
      createdBy: ids.teacherId,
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

// ── B08: per-learner weekly progression ─────────────────────────────────────

test("selectWeeklyObjective advances past completed objectives; a week never forces mastery", { skip: SKIP }, async () => {
  const { selectWeeklyObjective } = await import("../src/services/weekly-plan-target.js");
  const plan: ActiveWeeklyPlan = {
    id: "p-prog",
    revision: 1,
    scopeType: "LEARNER",
    subject: "math",
    curriculumVersionId: null,
    weekStart: "2026-09-14",
    weekEnd: "2026-09-20",
    timezone: "UTC",
    objectives: [
      { orderIndex: 0, text: "Objective zero", syllabusUnitId: null, syllabusObjectiveId: null },
      { orderIndex: 1, text: "Objective one", syllabusUnitId: null, syllabusObjectiveId: "syl-1" },
      { orderIndex: 2, text: "Objective two", syllabusUnitId: null, syllabusObjectiveId: null },
    ],
  };
  // No evidence → the first objective (previous behavior preserved).
  assert.equal(selectWeeklyObjective(plan, new Set()).index, 0);
  // Evidence for 0 → objective one is next; the fold carries ITS identity.
  const afterZero = selectWeeklyObjective(plan, new Set([0]));
  assert.equal(afterZero.index, 1);
  assert.equal(afterZero.syllabusObjectiveId, "syl-1");
  const folded = plannerTargetFromWeeklyPlan(plan, null, afterZero);
  assert.equal(folded.objectiveText, "Objective one");
  assert.equal(folded.objectiveId, "syl-1");
  // Gaps don't strand the learner: 0 and 2 done → 1 is next.
  assert.equal(selectWeeklyObjective(plan, new Set([0, 2])).index, 1);
  // Everything done → the LAST objective continues as practice, flagged.
  const done = selectWeeklyObjective(plan, new Set([0, 1, 2]));
  assert.equal(done.index, 2);
  assert.equal(done.allCompleted, true);
});

test("fetchCompletedWeeklyObjectiveIndexes reads only COMPLETED sessions pinned to THIS plan", { skip: SKIP }, async () => {
  await boot();
  const { fetchCompletedWeeklyObjectiveIndexes } = await import("../src/services/weekly-plan-target.js");
  const dbmod = await import("@aivo/db");
  const { lessonSessions, weeklyPlans } = dbmod as any;
  const texts = ["Evidence zero", "Evidence one", "Evidence two"];
  const mkPlan = async () => {
    const [row] = await db
      .insert(weeklyPlans)
      .values({
        tenantId: ids.tenantId,
        createdBy: ids.teacherId,
        scopeType: "LEARNER",
        scopeId: ids.learnerId,
        subject: "evidence",
        weekStart: isoDay(-40),
        weekEnd: isoDay(-34),
        objectives: texts.map((text, orderIndex) => ({ id: randomUUID(), orderIndex, text })),
        state: "READY",
      })
      .returning();
    return row.id as string;
  };
  const planId = await mkPlan();
  const otherPlanId = await mkPlan();
  // The block the lesson shell persists at launch (plan, revision, position, wording).
  const mkSession = async (status: string, objectiveIndex: number | null, pinnedPlanId: string | null) => {
    await db.insert(lessonSessions).values({
      tenantId: ids.tenantId,
      learnerId: ids.learnerId,
      tutorSku: "math-tutor",
      subject: "math",
      status,
      curriculumProvenance: pinnedPlanId
        ? {
            weeklyPlan: {
              id: pinnedPlanId,
              revision: 1,
              objectiveIndex,
              objectiveText: objectiveIndex === null ? null : texts[objectiveIndex],
            },
          }
        : {},
    });
  };
  await mkSession("COMPLETED", 0, planId); // counts
  await mkSession("COMPLETED", 2, planId); // counts
  await mkSession("IN_PROGRESS", 1, planId); // not completed → no evidence
  await mkSession("COMPLETED", 1, otherPlanId); // another plan → no evidence
  await mkSession("COMPLETED", null, null); // no weekly pin → no evidence

  const completed = await fetchCompletedWeeklyObjectiveIndexes(db, ids.learnerId, planId);
  assert.deepEqual([...completed].sort(), [0, 2]);
  // A plan that does not exist has no evidence (never a guess from positions).
  assert.deepEqual([...(await fetchCompletedWeeklyObjectiveIndexes(db, ids.learnerId, randomUUID()))], []);
});

// ── B08: complete objective enrichment ──────────────────────────────────────

test("fetchObjectiveDetail resolves the COMPLETE objective, version-pinned", { skip: SKIP }, async () => {
  await boot();
  const { fetchObjectiveDetail } = await import("../src/services/instructional-target.js");
  const dbmod = await import("@aivo/db");
  const {
    curriculumSources,
    curriculumVersions,
    curriculumVersionUnits,
    curriculumUnitObjectives,
    curriculumObjectiveStandards,
    users,
  } = dbmod as any;
  const { eq } = await import("drizzle-orm");
  const [teacher] = await db.select().from(users).where(eq(users.tenantId, ids.tenantId));
  const [source] = await db
    .insert(curriculumSources)
    .values({
      tenantId: ids.tenantId,
      authorityType: "school",
      authorityName: `Detail Source ${RUN}`,
      sourceType: "teacher_supplied",
    })
    .returning();
  const [version] = await db
    .insert(curriculumVersions)
    .values({
      sourceId: source.id,
      tenantId: ids.tenantId,
      subject: "math",
      title: `Detail Math ${RUN}`,
      status: "PUBLISHED",
      createdBy: teacher.id,
    })
    .returning();
  const [unit] = await db
    .insert(curriculumVersionUnits)
    .values({ versionId: version.id, termNumber: 1, orderIndex: 0, title: "Fractions", durationWeeks: 2 })
    .returning();
  const [objective] = await db
    .insert(curriculumUnitObjectives)
    .values({ unitId: unit.id, orderIndex: 0, objectiveText: "Compare fractions with unlike denominators" })
    .returning();
  await db.insert(curriculumObjectiveStandards).values({
    objectiveId: objective.id,
    standardCode: "4.NF.A.2",
    validationStatus: "valid",
  });

  try {
    // The complete tuple: text + unit + validated standards, version-pinned.
    const detail = await fetchObjectiveDetail(db, String(objective.id), String(version.id));
    assert.ok(detail);
    assert.equal(detail!.objectiveText, "Compare fractions with unlike denominators");
    assert.equal(detail!.unitId, String(unit.id));
    assert.equal(detail!.unitTitle, "Fractions");
    assert.deepEqual(detail!.standardCodes, ["4.NF.A.2"]);

    // A DIFFERENT expected version refuses — stale alignments cannot pull
    // an objective from another version into the target.
    assert.equal(await fetchObjectiveDetail(db, String(objective.id), randomUUID()), null);
    // A missing objective refuses — no half-resolved target ships.
    assert.equal(await fetchObjectiveDetail(db, randomUUID(), String(version.id)), null);
  } finally {
    await db.delete(curriculumObjectiveStandards).where(eq(curriculumObjectiveStandards.objectiveId, objective.id));
    await db.delete(curriculumUnitObjectives).where(eq(curriculumUnitObjectives.unitId, unit.id));
    await db.delete(curriculumVersionUnits).where(eq(curriculumVersionUnits.versionId, version.id));
    await db.delete(curriculumVersions).where(eq(curriculumVersions.id, version.id));
    await db.delete(curriculumSources).where(eq(curriculumSources.id, source.id));
  }
});
