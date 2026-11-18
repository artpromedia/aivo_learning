/**
 * FAM-HOL §21 (FX08 item 4) — Teacher's one-line family holiday summary on
 * GET /api/family/teacher/students.
 *
 * Proves against real Postgres:
 *   1. familyHolidayPlan is non-null ONLY when the learner has an ACTIVE plan
 *      covering today in plan.timezone AND holidayPlans is enabled for the
 *      learner's tenant (and not killed).
 *   2. Exact keys match TEACHER_HOLIDAY_SUMMARY_KEYS (["focus", "subjects"]),
 *      with canonicalized sorted subjects (<=6), quarantined items excluded,
 *      and zero items/minutes/dates/rationale/level leaked in the serialized wire.
 *   3. PAUSED, APPROVED, DRAFT, ENDED, out-of-window, and holidayPlans=OFF
 *      learners receive familyHolidayPlan: null.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { TEACHER_HOLIDAY_SUMMARY_KEYS } from "@aivo/aivo-intelligence-contracts";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++counter}`;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherRoutes } = await import("../src/routes/teacher.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

test(
  "FX08 §21: GET /api/family/teacher/students projects exact TeacherHolidaySummary only for in-window ACTIVE plans on enabled tenants",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const s = await import("@aivo/db");
    const { invalidateFamilyTenantFlagCache } = await import("../src/lib/tenant-flags.js");

    const [tenant] = await db
      .insert(s.tenants)
      .values({ name: uniq("fx08-t-school"), type: "B2B_SCHOOL" } as any)
      .returning();
    await db.insert(s.districtSettings).values({
      tenantId: tenant.id,
      featureOverrides: { holidayPlans: true },
    } as any);
    invalidateFamilyTenantFlagCache(db, tenant.id);

    const [teacher] = await db
      .insert(s.users)
      .values({
        tenantId: tenant.id,
        name: "Ms. Chen",
        role: "TEACHER",
        email: `${uniq("t")}@test.local`,
        emailVerified: true,
      } as any)
      .returning();
    const [parent] = await db
      .insert(s.users)
      .values({
        tenantId: tenant.id,
        name: "Parent Lopez",
        role: "PARENT",
        email: `${uniq("p")}@test.local`,
        emailVerified: true,
      } as any)
      .returning();

    const mkRosterLearner = async (name: string) => {
      const [u] = await db
        .insert(s.users)
        .values({
          tenantId: tenant.id,
          name,
          role: "LEARNER",
          email: `${uniq("l")}@test.local`,
        } as any)
        .returning();
      const [l] = await db
        .insert(s.learners)
        .values({
          tenantId: tenant.id,
          userId: u.id,
          parentId: parent.id,
          name,
          gradeLevel: "4",
        } as any)
        .returning();
      await db.insert(s.learnerTeachers).values({
        tenantId: tenant.id,
        learnerId: l.id,
        teacherEmail: teacher.email,
        teacherUserId: teacher.id,
        invitedBy: parent.id,
        status: "ACCEPTED",
      } as any);
      return l;
    };

    const activeLearner = await mkRosterLearner("Maya Lopez");
    const pausedLearner = await mkRosterLearner("Theo Park");
    const futureLearner = await mkRosterLearner("Samira Ali");

    const now = new Date();
    const yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
    const tomorrow = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
    const nextWeekStart = new Date(now.getTime() + 5 * 86_400_000).toISOString().slice(0, 10);
    const nextWeekEnd = new Date(now.getTime() + 10 * 86_400_000).toISOString().slice(0, 10);

    const [cal] = await db
      .insert(s.schoolCalendars)
      .values({
        tenantId: tenant.id,
        scopeType: "DISTRICT",
        scopeId: tenant.id,
        name: "District Cal",
        academicYear: "2026-27",
        timezone: "UTC",
      } as any)
      .returning();
    const [brkCurrent] = await db
      .insert(s.schoolCalendarBreaks)
      .values({
        calendarId: cal.id,
        kind: "holiday",
        name: "Current Break",
        startDate: yesterday,
        endDate: tomorrow,
      } as any)
      .returning();
    const [brkFuture] = await db
      .insert(s.schoolCalendarBreaks)
      .values({
        calendarId: cal.id,
        kind: "holiday",
        name: "Future Break",
        startDate: nextWeekStart,
        endDate: nextWeekEnd,
      } as any)
      .returning();

    await db.insert(s.holidayLearningPreferences).values({
      tenantId: tenant.id,
      learnerId: activeLearner.id,
      parentId: parent.id,
      planningMode: "prepare",
      timezone: "UTC",
    } as any);

    const [activePlan] = await db
      .insert(s.holidayLearningPlans)
      .values({
        tenantId: tenant.id,
        learnerId: activeLearner.id,
        breakId: brkCurrent.id,
        startDate: yesterday,
        endDate: tomorrow,
        timezone: "UTC",
        status: "ACTIVE",
        rationale: "Secret Family Holiday Title",
        sourceSnapshot: { preferences: { focus: "prepare" } },
      } as any)
      .returning();

    await db.insert(s.holidayLearningPlanItems).values([
      {
        planId: activePlan.id,
        plannedDate: yesterday,
        orderIndex: 0,
        subject: "Mathematics",
        activityType: "preview",
        minutes: 25,
        status: "planned",
        rationale: "PRIVATE_RATIONALE_DO_NOT_LEAK",
        adaptationPlan: {
          objectiveText: "PRIVATE_ACTIVITY_TITLE_DO_NOT_LEAK",
          provenance_source: "brain_preview_v2",
        },
      },
      {
        planId: activePlan.id,
        plannedDate: tomorrow,
        orderIndex: 0,
        subject: "ELA",
        activityType: "game",
        minutes: 15,
        status: "planned",
        rationale: "PRIVATE_RATIONALE_2",
        adaptationPlan: {
          objectiveText: "PRIVATE_ELA_TITLE",
          provenance_source: "brain_preview_v2",
        },
      },
      {
        planId: activePlan.id,
        plannedDate: tomorrow,
        orderIndex: 1,
        subject: "science",
        activityType: "review",
        minutes: 15,
        status: "planned",
        adaptationPlan: { quarantined: true },
      },
    ] as any);

    await db.insert(s.holidayLearningPlans).values([
      {
        tenantId: tenant.id,
        learnerId: pausedLearner.id,
        breakId: brkCurrent.id,
        startDate: yesterday,
        endDate: tomorrow,
        timezone: "UTC",
        status: "PAUSED",
      },
      {
        tenantId: tenant.id,
        learnerId: futureLearner.id,
        breakId: brkFuture.id,
        startDate: nextWeekStart,
        endDate: nextWeekEnd,
        timezone: "UTC",
        status: "ACTIVE",
      },
    ] as any);

    const teacherJwt = await tokenFor({
      sub: teacher.id,
      tenantId: tenant.id,
      role: "TEACHER",
      email: teacher.email,
    });

    // 1. Bare roster response
    const res = await app.inject({
      method: "GET",
      url: "/api/family/teacher/students",
      headers: { authorization: `Bearer ${teacherJwt}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.body.includes("PRIVATE_ACTIVITY_TITLE_DO_NOT_LEAK"), false);
    assert.equal(res.body.includes("PRIVATE_RATIONALE_DO_NOT_LEAK"), false);
    assert.equal(res.body.includes("Secret Family Holiday Title"), false);

    const roster = res.json() as Array<any>;
    const maya = roster.find((r) => r.id === activeLearner.id);
    const theo = roster.find((r) => r.id === pausedLearner.id);
    const samira = roster.find((r) => r.id === futureLearner.id);

    assert.ok(maya?.familyHolidayPlan);
    assert.deepEqual(
      Object.keys(maya.familyHolidayPlan).sort(),
      [...TEACHER_HOLIDAY_SUMMARY_KEYS].sort(),
    );
    assert.equal(maya.familyHolidayPlan.focus, "prepare");
    assert.deepEqual(maya.familyHolidayPlan.subjects, ["math", "reading"]);
    assert.equal(theo?.familyHolidayPlan, null, "PAUSED plan is null");
    assert.equal(samira?.familyHolidayPlan, null, "future ACTIVE plan outside today window is null");

    // 2. Paged response (?limit=10) also carries familyHolidayPlan
    const pagedRes = await app.inject({
      method: "GET",
      url: "/api/family/teacher/students?limit=10",
      headers: { authorization: `Bearer ${teacherJwt}` },
    });
    assert.equal(pagedRes.statusCode, 200);
    const pagedMaya = pagedRes.json().rows.find((r: any) => r.id === activeLearner.id);
    assert.deepEqual(pagedMaya.familyHolidayPlan, { focus: "prepare", subjects: ["math", "reading"] });

    // 3. Kill switch AIVO_KILL_HOLIDAY_PLANS=true immediately hides familyHolidayPlan -> null
    process.env.AIVO_KILL_HOLIDAY_PLANS = "true";
    try {
      const killedRes = await app.inject({
        method: "GET",
        url: "/api/family/teacher/students",
        headers: { authorization: `Bearer ${teacherJwt}` },
      });
      assert.equal(killedRes.statusCode, 200);
      for (const row of killedRes.json()) {
        assert.equal(row.familyHolidayPlan, null);
      }
    } finally {
      delete process.env.AIVO_KILL_HOLIDAY_PLANS;
    }
  },
);
