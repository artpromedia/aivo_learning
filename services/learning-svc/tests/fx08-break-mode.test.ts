/**
 * FX08 / LS-A (IX01-contracts.md §20) — Break Mode on Learner Mission,
 * `/holiday-today` Narrowed Auth & End-Date Cutoff, and Quarantined Legacy Items.
 */
process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
process.env.AIVO_FEATURE_HOLIDAY_PLANS = "true";
process.env.AIVO_FEATURE_WHY_LESSON_PANEL ??= "true";

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { LEARNER_BREAK_MODE_KEYS } from "@aivo/aivo-intelligence-contracts";
import { deriveMission, type MissionDecisionEvidence } from "../src/routes/mission.js";
import { resolveLearnerBreakMode } from "../src/services/break-mode.js";
import { findTodaysHolidayItem, todayInTimezone } from "../src/services/holiday-target.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
const PLAN_TZ = "America/Chicago";

type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function restoreFetch(): void {
  globalThis.fetch = originalFetch;
}

function isoDayOffset(days: number, tz = PLAN_TZ): string {
  return todayInTimezone(tz, new Date(Date.now() + days * 86_400_000));
}

// ---------------------------------------------------------------------------
// 1. Pure unit assertions on deriveMission break-mode class-claim suppression
// ---------------------------------------------------------------------------

test("deriveMission: suppresses class_goal_focus & whyKey=classGoal when breakMode is null or onBreak=true", () => {
  const now = new Date("2026-11-25T15:00:00.000Z");
  const preBreakClassGoalDecision: MissionDecisionEvidence = {
    actionKind: "learn",
    selectionMethod: "planner",
    selectionReasonCodes: ["canonical-target-focus", "topological-order-first-eligible"],
    selectedSkillId: "math.4.nbt.b.4",
    usedNearestBandFallback: false,
    classGoalClaimed: true,
  };

  const onSchoolDay = deriveMission(
    {
      resume: null,
      due: null,
      decision: preBreakClassGoalDecision,
      lastTutorSlug: "nova",
      breakMode: { onBreak: false, breakKind: null, upcoming: null },
    },
    now,
  );
  assert.equal(onSchoolDay.recommendationReasonCode, "class_goal_focus");
  assert.equal(onSchoolDay.whyKey, "classGoal");

  const onBreakDay = deriveMission(
    {
      resume: null,
      due: null,
      decision: preBreakClassGoalDecision,
      lastTutorSlug: "nova",
      breakMode: { onBreak: true, breakKind: "break", upcoming: "next_term" },
    },
    now,
  );
  assert.equal(onBreakDay.recommendationReasonCode, "next_in_sequence");
  assert.equal(onBreakDay.whyKey, "nextSkill");

  const onUnreadableCalendar = deriveMission(
    {
      resume: null,
      due: null,
      decision: preBreakClassGoalDecision,
      lastTutorSlug: "nova",
      breakMode: null,
    },
    now,
  );
  assert.equal(onUnreadableCalendar.recommendationReasonCode, "next_in_sequence");
  assert.equal(onUnreadableCalendar.whyKey, "nextSkill");
});

// ---------------------------------------------------------------------------
// 2. DB-backed end-to-end tests on /mission, /holiday-today, and quarantined items
// ---------------------------------------------------------------------------

let db: any;
let closeDbFn: any;
let app: any;
const ids: Record<string, string> = {};

function buildBreakContext(opts: {
  mode: "holiday_prep" | "summer_bridge";
  summerBridgeOptIn?: boolean;
  objectiveText?: string;
}): Record<string, unknown> {
  const breakTarget = {
    mode: opts.mode,
    subject: "math",
    breakId: "11111111-1111-4111-8111-111111111111",
    breakName: opts.mode === "summer_bridge" ? "Summer Break" : "Thanksgiving Break",
    breakKind: opts.mode === "summer_bridge" ? "summer" : "break",
    breakStart: isoDayOffset(-1),
    breakEnd: isoDayOffset(3),
    firstSchoolDay: isoDayOffset(5),
    calendarId: "22222222-2222-4222-8222-222222222222",
    timezone: PLAN_TZ,
    previewBand: "4",
    deliveryLevel: "3",
    enrolledGrade: "5",
    capped: false,
    basis: "delivery_level",
    nextTermSource: "skill_graph",
    curriculumVersionId: null,
    assignmentId: null,
    unitId: null,
    unitTitle: null,
    objectives: [
      {
        id: null,
        text: opts.objectiveText ?? "Multiply multi-digit whole numbers.",
        standardCodes: ["CCSS.Math.Content.4.NBT.B.5"],
        focusStandardCodes: ["4.NBT.B.5"],
        skillRefs: [],
        mappingStatus: null,
      },
    ],
    standards: ["CCSS.Math.Content.4.NBT.B.5"],
    focusStandardCodes: ["4.NBT.B.5"],
    skillRefs: [],
    reviewTopics: [],
    reviewStandards: [],
    summerBridgeOptIn: opts.summerBridgeOptIn ?? false,
  };
  return {
    learnerId: ids.learnerId,
    tenantId: ids.tenantId,
    timezone: PLAN_TZ,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: opts.mode,
    curriculumSource: "district_curriculum",
    curriculumSourceTier: "district",
    curriculumVersionId: null,
    sourceStatus: "standards_catalogue",
    gradeLevel: "5",
    calendarState: opts.mode === "summer_bridge" ? "summer" : "holiday",
    calendar: {
      calendarId: breakTarget.calendarId,
      scopeType: "DISTRICT",
      timezone: PLAN_TZ,
      breakCalendarIds: [breakTarget.calendarId],
    },
    activeUnit: null,
    activeUnitId: null,
    standards: breakTarget.standards,
    objectives: breakTarget.objectives.map((o) => o.text),
    objectiveDetails: [],
    breakTarget,
    resolutionState: "resolved",
    resolverVersion: "curriculum-resolver/2",
    resolutionHash: `sha256:${"c".repeat(64)}`,
    provenance: {
      schoolingMode: "in_school",
      deliveryMode: opts.mode,
      curriculumSource: "district_curriculum",
      sourceTier: "district",
      assignmentId: "44444444-4444-4444-8444-444444444444",
      gradeLevel: "5",
      unitId: null,
      objectiveIds: [],
      curriculumVersionId: null,
      effectiveDate: isoDayOffset(0),
      degradationReason: null,
    },
  };
}

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = (await import("@aivo/db")) as any;
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);

  const [tenant] = await db
    .insert(dbmod.tenants)
    .values({ name: `FX08 ${RUN}`, type: "B2B_DISTRICT" })
    .returning();

  const mkUser = async (role: string, tag: string) => {
    const [u] = await db
      .insert(dbmod.users)
      .values({
        tenantId: tenant.id,
        name: `FX08 ${tag}`,
        role,
        email: `fx08-${tag}-${RUN}@test.local`,
      })
      .returning();
    return u;
  };

  const parent = await mkUser("PARENT", "parent");
  const coParent = await mkUser("PARENT", "coparent");
  const child = await mkUser("LEARNER", "learner");
  const caregiverSchedule = await mkUser("CAREGIVER", "caregiver-sched");
  const caregiverProgressOnly = await mkUser("CAREGIVER", "caregiver-prog");
  const classTeacher = await mkUser("TEACHER", "class-teacher");
  const grantTeacher = await mkUser("TEACHER", "grant-teacher");
  const invitedTherapist = await mkUser("THERAPIST", "inv-therapist");
  const caseloadTherapist = await mkUser("THERAPIST", "caseload-therapist");
  const caseManager = await mkUser("SPED_LEAD", "case-manager");
  const platformAdmin = await mkUser("PLATFORM_ADMIN", "platform-admin");

  const [learner] = await db
    .insert(dbmod.learners)
    .values({
      tenantId: tenant.id,
      userId: child.id,
      parentId: parent.id,
      name: "FX08 Learner",
      gradeLevel: "5",
      schoolingMode: "in_school",
    })
    .returning();

  await db.insert(dbmod.brainStates).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "5", delivery_levels: { math: "3" } },
    approvalStatus: "approved",
    version: 1,
  });

  await db.insert(dbmod.learnerProfiles).values({
    learnerId: learner.id,
    tenantId: tenant.id,
    thetaPlacement: -0.5,
    subjectThetas: { math: -0.5 },
  });

  await db.insert(dbmod.subscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
  });

  // Co-parent grant (guardian)
  await db.insert(dbmod.learnerAccessGrants).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    grantedBy: parent.id,
    userId: coParent.id,
    relationship: "guardian",
    invitationSource: "parent_invited",
    status: "ACCEPTED",
  });

  // Caregiver WITH schedule scope
  const [cgSchedGrant] = await db
    .insert(dbmod.learnerAccessGrants)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      grantedBy: parent.id,
      userId: caregiverSchedule.id,
      relationship: "caregiver",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
    })
    .returning();
  await db.insert(dbmod.accessGrantPermissions).values({
    grantId: cgSchedGrant.id,
    permissionKey: "caregiver.schedule.view",
    grantedBy: parent.id,
  });

  // Caregiver WITHOUT schedule/assignments/dashboard scope (progress only)
  const [cgProgGrant] = await db
    .insert(dbmod.learnerAccessGrants)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      grantedBy: parent.id,
      userId: caregiverProgressOnly.id,
      relationship: "caregiver",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
    })
    .returning();
  await db.insert(dbmod.accessGrantPermissions).values({
    grantId: cgProgGrant.id,
    permissionKey: "caregiver.progress.view",
    grantedBy: parent.id,
  });

  // Teacher grant
  await db.insert(dbmod.learnerAccessGrants).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    grantedBy: parent.id,
    userId: grantTeacher.id,
    relationship: "district_teacher",
    invitationSource: "district",
    status: "ACCEPTED",
  });

  // Parent-invited therapist grant
  const [thGrant] = await db
    .insert(dbmod.learnerAccessGrants)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      grantedBy: parent.id,
      userId: invitedTherapist.id,
      relationship: "parent_invited_therapist",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
    })
    .returning();
  await db.insert(dbmod.accessGrantPermissions).values({
    grantId: thGrant.id,
    permissionKey: "therapist.schedule.view",
    grantedBy: parent.id,
  });

  // District caseload therapist
  await db.insert(dbmod.caseloadAssignments).values({
    tenantId: tenant.id,
    therapistUserId: caseloadTherapist.id,
    learnerId: learner.id,
    status: "active",
    assignedBy: parent.id,
  });

  // Classroom enrollment for classTeacher + IEP case manager link if applicable
  const [school] = await db
    .insert(dbmod.schools)
    .values({ tenantId: tenant.id, name: `FX08 School ${RUN}` })
    .returning();
  const [classroom] = await db
    .insert(dbmod.classrooms)
    .values({ tenantId: tenant.id, schoolId: school.id, name: "5A Math", teacherId: classTeacher.id })
    .returning();
  await db.insert(dbmod.classroomEnrollments).values({
    classroomId: classroom.id,
    learnerId: learner.id,
    tenantId: tenant.id,
  });

  // Active IEP case manager link
  await db.insert(dbmod.iepRecords).values({
    learnerId: learner.id,
    status: "active",
    startDate: isoDayOffset(-30),
    reviewDate: isoDayOffset(300),
    caseManagerId: caseManager.id,
  });

  // Seed a completed pre-break math session that bound a class objective + an adaptive decision
  const [session] = await db
    .insert(dbmod.lessonSessions)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "math",
      topic: "Fractions",
      status: "COMPLETED",
      curriculumSource: "teacher_uploaded_plan",
      curriculumProvenance: {
        objectiveBinding: { state: "bound", classClaimAllowed: true },
        deliveryMode: "curriculum_aligned",
      },
      startedAt: new Date(Date.now() - 2 * 86_400_000),
      completedAt: new Date(Date.now() - 2 * 86_400_000 + 600_000),
    })
    .returning();

  await db.insert(dbmod.adaptiveNextActionDecisions).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    lessonSessionId: session.id,
    subjectId: "math",
    tutorKey: "nova",
    actionKind: "lesson",
    selectionMethod: "deterministic-scorer",
    sequencerVersion: "1.0",
    plannerVersion: "1.0",
    selectedSkillId: "math.4.nbt.b.4",
    selectionReasonCodes: ["canonical-target-focus", "topological-order-first-eligible"],
    usedNearestBandFallback: false,
    deliveryLevel: "3",
    gradeTarget: "5",
  });

  Object.assign(ids, {
    tenantId: tenant.id,
    parentId: parent.id,
    learnerId: learner.id,
    schoolId: school.id,
    classroomId: classroom.id,
    sessionId: session.id,
    learnerToken: await signJWT({ sub: child.id, learnerId: learner.id, tenantId: tenant.id, role: "LEARNER" }),
    parentToken: await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" }),
    coParentToken: await signJWT({ sub: coParent.id, tenantId: tenant.id, role: "PARENT" }),
    caregiverSchedToken: await signJWT({ sub: caregiverSchedule.id, tenantId: tenant.id, role: "CAREGIVER" }),
    caregiverProgToken: await signJWT({ sub: caregiverProgressOnly.id, tenantId: tenant.id, role: "CAREGIVER" }),
    classTeacherToken: await signJWT({ sub: classTeacher.id, tenantId: tenant.id, role: "TEACHER" }),
    grantTeacherToken: await signJWT({ sub: grantTeacher.id, tenantId: tenant.id, role: "TEACHER" }),
    invitedTherapistToken: await signJWT({ sub: invitedTherapist.id, tenantId: tenant.id, role: "THERAPIST" }),
    caseloadTherapistToken: await signJWT({ sub: caseloadTherapist.id, tenantId: tenant.id, role: "THERAPIST" }),
    caseManagerToken: await signJWT({ sub: caseManager.id, tenantId: tenant.id, role: "SPED_LEAD" }),
    platformAdminToken: await signJWT({ sub: platformAdmin.id, tenantId: tenant.id, role: "PLATFORM_ADMIN" }),
  });

  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  restoreFetch();
  delete process.env.AIVO_KILL_HOLIDAY_PLANS;
  if (app) await app.close();
  if (db && closeDbFn) {
    try {
      await closeDbFn(db);
    } catch {
      /* ignore */
    }
  }
});

test("FX08 §20 /mission: school day returns onBreak=false and preserves classGoal claim", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/learners/${ids.learnerId}/mission`,
    headers: { authorization: `Bearer ${ids.learnerToken}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.deepEqual(body.breakMode, { onBreak: false, breakKind: null, upcoming: null });
  assert.deepEqual(Object.keys(body.breakMode), [...LEARNER_BREAK_MODE_KEYS]);
  assert.equal(body.mission.recommendationReasonCode, "class_goal_focus");
  assert.equal(body.mission.whyKey, "classGoal");
});

test("FX08 §20 /mission: break day resolves next_term, summer resolves next_year/null, tenant flag/timeout suppress upcoming, and classGoal is withheld", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const today = isoDayOffset(0);
  const end = isoDayOffset(3);

  const [cal] = await db
    .insert(d.schoolCalendars)
    .values({
      tenantId: ids.tenantId,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      learnerId: ids.learnerId,
      name: "Learner Calendar",
      academicYear: "2026-2027",
      timezone: PLAN_TZ,
    })
    .returning();

  const [brk] = await db
    .insert(d.schoolCalendarBreaks)
    .values({
      calendarId: cal.id,
      kind: "holiday",
      name: "Thanksgiving Break",
      startDate: today,
      endDate: end,
    })
    .returning();

  try {
    // 1. Winter/holiday break with preview -> upcoming: "next_term", classGoal suppressed
    globalThis.fetch = (async (input: any) => {
      const url = typeof input === "string" ? input : String(input?.url ?? input);
      if (url.includes("/curriculum-context")) {
        return jsonResponse(buildBreakContext({ mode: "holiday_prep" }));
      }
      return jsonResponse({}, { status: 404 });
    }) as FetchFn;

    const winterRes = await app.inject({
      method: "GET",
      url: `/api/learning/learners/${ids.learnerId}/mission`,
      headers: { authorization: `Bearer ${ids.learnerToken}` },
    });
    assert.equal(winterRes.statusCode, 200);
    const winterBody = winterRes.json();
    assert.deepEqual(winterBody.breakMode, {
      onBreak: true,
      breakKind: "break",
      upcoming: "next_term",
    });
    assert.deepEqual(Object.keys(winterBody.breakMode), [...LEARNER_BREAK_MODE_KEYS]);
    assert.equal(winterBody.mission.recommendationReasonCode, "next_in_sequence");
    assert.equal(winterBody.mission.whyKey, "nextSkill");

    // 2. Tenant feature override holidayPlans=false -> upcoming: null
    await db
      .insert(d.districtSettings)
      .values({
        tenantId: ids.tenantId,
        featureOverrides: { holidayPlans: false },
      })
      .onConflictDoUpdate({
        target: d.districtSettings.tenantId,
        set: { featureOverrides: { holidayPlans: false } },
      });

    const disabledRes = await app.inject({
      method: "GET",
      url: `/api/learning/learners/${ids.learnerId}/mission`,
      headers: { authorization: `Bearer ${ids.learnerToken}` },
    });
    assert.equal(disabledRes.statusCode, 200);
    assert.deepEqual(disabledRes.json().breakMode, {
      onBreak: true,
      breakKind: "break",
      upcoming: null,
    });

    await db.delete(d.districtSettings).where(eq(d.districtSettings.tenantId, ids.tenantId));

    // 3. Summer break opted-in vs not opted-in
    await db
      .update(d.schoolCalendarBreaks)
      .set({ kind: "summer", name: "Summer Break" })
      .where(eq(d.schoolCalendarBreaks.id, brk.id));

    globalThis.fetch = (async (input: any) => {
      const url = typeof input === "string" ? input : String(input?.url ?? input);
      if (url.includes("/curriculum-context")) {
        return jsonResponse(buildBreakContext({ mode: "summer_bridge", summerBridgeOptIn: true }));
      }
      return jsonResponse({}, { status: 404 });
    }) as FetchFn;

    const summerOptInRes = await app.inject({
      method: "GET",
      url: `/api/learning/learners/${ids.learnerId}/mission`,
      headers: { authorization: `Bearer ${ids.learnerToken}` },
    });
    assert.deepEqual(summerOptInRes.json().breakMode, {
      onBreak: true,
      breakKind: "summer",
      upcoming: "next_year",
    });

    globalThis.fetch = (async (input: any) => {
      const url = typeof input === "string" ? input : String(input?.url ?? input);
      if (url.includes("/curriculum-context")) {
        return jsonResponse(buildBreakContext({ mode: "summer_bridge", summerBridgeOptIn: false }));
      }
      return jsonResponse({}, { status: 404 });
    }) as FetchFn;

    const summerNoOptRes = await app.inject({
      method: "GET",
      url: `/api/learning/learners/${ids.learnerId}/mission`,
      headers: { authorization: `Bearer ${ids.learnerToken}` },
    });
    assert.deepEqual(summerNoOptRes.json().breakMode, {
      onBreak: true,
      breakKind: "summer",
      upcoming: null,
    });

    // 4. Resolver timeout falls back to upcoming: null cleanly
    globalThis.fetch = (async (_input: any, init?: RequestInit) => {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason ?? new Error("Aborted"));
        });
      });
    }) as FetchFn;

    const timedOut = await resolveLearnerBreakMode({
      db,
      learnerId: ids.learnerId,
      tenantId: ids.tenantId,
      tutorSlug: "nova",
      timeoutMs: 40,
    });
    assert.deepEqual(timedOut, {
      onBreak: true,
      breakKind: "summer",
      upcoming: null,
    });

    // 5. Unreadable calendar returns breakMode: null
    const brokenCalendarMode = await resolveLearnerBreakMode({
      db: {
        select() {
          throw new Error("simulated calendar connection failure");
        },
      },
      learnerId: ids.learnerId,
      tenantId: ids.tenantId,
      tutorSlug: "nova",
    });
    assert.equal(brokenCalendarMode, null);
  } finally {
    restoreFetch();
    await db.delete(d.districtSettings).where(eq(d.districtSettings.tenantId, ids.tenantId));
    await db.delete(d.schoolCalendarBreaks).where(eq(d.schoolCalendarBreaks.calendarId, cal.id));
    await db.delete(d.schoolCalendars).where(eq(d.schoolCalendars.id, cal.id));
  }
});

test("FX08 §20 /holiday-today: narrowed auth (teachers/therapists/case managers get 404), endDate cutoff, and quarantined item filtering/refusal", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const today = isoDayOffset(0);
  const tomorrow = isoDayOffset(1);

  const [cal] = await db
    .insert(d.schoolCalendars)
    .values({
      tenantId: ids.tenantId,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      learnerId: ids.learnerId,
      name: "Holiday Plan Calendar",
      academicYear: "2026-2027",
      timezone: PLAN_TZ,
    })
    .returning();

  const [brk] = await db
    .insert(d.schoolCalendarBreaks)
    .values({
      calendarId: cal.id,
      kind: "holiday",
      name: "Winter Break",
      startDate: today,
      endDate: tomorrow,
    })
    .returning();

  const [plan] = await db
    .insert(d.holidayLearningPlans)
    .values({
      tenantId: ids.tenantId,
      learnerId: ids.learnerId,
      calendarId: cal.id,
      breakId: brk.id,
      planVersion: 1,
      status: "ACTIVE",
      startDate: today,
      endDate: tomorrow,
      timezone: PLAN_TZ,
      parentApprovedBy: ids.parentId,
      parentApprovedAt: new Date(),
      activatedAt: new Date(),
    })
    .returning();

  const [validItem] = await db
    .insert(d.holidayLearningPlanItems)
    .values({
      planId: plan.id,
      plannedDate: today,
      orderIndex: 0,
      subject: "math",
      activityType: "preview",
      minutes: 15,
      adaptationPlan: { objectiveText: "Multiply four-digit numbers." },
      status: "planned",
    })
    .returning();

  const [quarantinedItem] = await db
    .insert(d.holidayLearningPlanItems)
    .values({
      planId: plan.id,
      plannedDate: today,
      orderIndex: 1,
      subject: "math",
      activityType: "preview",
      minutes: 15,
      adaptationPlan: {
        objectiveText: "Legacy client-authored text",
        quarantined: true,
        quarantineReason: "pre_fam_hol_unverified_text",
      },
      status: "planned",
    })
    .returning();

  try {
    // Allowed callers -> 200 and quarantined item excluded
    const allowedRequests: Array<{ label: string; headers: Record<string, string> }> = [
      { label: "learner self", headers: { authorization: `Bearer ${ids.learnerToken}` } },
      { label: "parent-owner", headers: { authorization: `Bearer ${ids.parentToken}` } },
      { label: "verified co-parent", headers: { authorization: `Bearer ${ids.coParentToken}` } },
      { label: "caregiver with schedule scope", headers: { authorization: `Bearer ${ids.caregiverSchedToken}` } },
      {
        label: "PLATFORM_ADMIN with support reason",
        headers: {
          authorization: `Bearer ${ids.platformAdminToken}`,
          "x-support-reason": "FX08 break mode verification ticket-1234",
        },
      },
      {
        label: "internal service",
        headers: {
          "x-internal-service": "family-svc",
          "x-service-token": process.env.INTERNAL_SERVICE_TOKEN!,
        },
      },
    ];

    for (const caller of allowedRequests) {
      const res = await app.inject({
        method: "GET",
        url: `/api/learning/learners/${ids.learnerId}/holiday-today`,
        headers: caller.headers,
      });
      assert.equal(res.statusCode, 200, `expected 200 for ${caller.label}, got ${res.statusCode}`);
      const body = res.json();
      assert.equal(body.plan?.id, plan.id, `expected plan for ${caller.label}`);
      assert.equal(body.today.length, 1, `quarantined item must be filtered out for ${caller.label}`);
      assert.equal(body.today[0].id, validItem.id);
    }

    // Denied callers -> 404 { error: "not_found" }
    const deniedTokens: Array<{ label: string; token: string }> = [
      { label: "classroom teacher", token: ids.classTeacherToken },
      { label: "teacher grant", token: ids.grantTeacherToken },
      { label: "parent-invited therapist", token: ids.invitedTherapistToken },
      { label: "district caseload therapist", token: ids.caseloadTherapistToken },
      { label: "case manager", token: ids.caseManagerToken },
      { label: "caregiver without schedule/assignments/dashboard scope", token: ids.caregiverProgToken },
    ];

    for (const denied of deniedTokens) {
      const res = await app.inject({
        method: "GET",
        url: `/api/learning/learners/${ids.learnerId}/holiday-today`,
        headers: { authorization: `Bearer ${denied.token}` },
      });
      assert.equal(res.statusCode, 404, `expected 404 for ${denied.label}, got ${res.statusCode}`);
      assert.equal(res.json().error, "not_found");
    }

    // Quarantined item is refused on explicit /items/:itemId/start AND on lesson-shell/prepare
    const startQuarantined = await app.inject({
      method: "POST",
      url: `/api/learning/holiday-plans/${plan.id}/items/${quarantinedItem.id}/start`,
      headers: { authorization: `Bearer ${ids.learnerToken}` },
      payload: {},
    });
    assert.equal(startQuarantined.statusCode, 409);
    assert.equal(startQuarantined.json().code, "holiday_item_quarantined");

    const prepareQuarantined = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${ids.learnerToken}` },
      payload: {
        learnerId: ids.learnerId,
        tutorSlug: "nova",
        holidayPlanItemId: quarantinedItem.id,
      },
    });
    assert.equal(prepareQuarantined.statusCode, 409);
    assert.equal(prepareQuarantined.json().code, "holiday_item_quarantined");

    // If validItem is completed, findTodaysHolidayItem skips quarantinedItem (returns null)
    await db
      .update(d.holidayLearningPlanItems)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(d.holidayLearningPlanItems.id, validItem.id));
    assert.equal(await findTodaysHolidayItem(db, ids.learnerId, "math"), null);

    // End-date cutoff: once today > plan.endDate in the plan's timezone, /holiday-today returns { learnerId, plan: null }
    await db
      .update(d.holidayLearningPlans)
      .set({ startDate: isoDayOffset(-5), endDate: isoDayOffset(-1) })
      .where(eq(d.holidayLearningPlans.id, plan.id));

    const expiredRes = await app.inject({
      method: "GET",
      url: `/api/learning/learners/${ids.learnerId}/holiday-today`,
      headers: { authorization: `Bearer ${ids.learnerToken}` },
    });
    assert.equal(expiredRes.statusCode, 200);
    assert.deepEqual(expiredRes.json(), { learnerId: ids.learnerId, plan: null });
  } finally {
    await db.delete(d.holidayLearningProgressEvents).where(eq(d.holidayLearningProgressEvents.planId, plan.id));
    await db.delete(d.holidayLearningPlanItems).where(eq(d.holidayLearningPlanItems.planId, plan.id));
    await db.delete(d.holidayLearningPlans).where(eq(d.holidayLearningPlans.id, plan.id));
    await db.delete(d.schoolCalendarBreaks).where(eq(d.schoolCalendarBreaks.calendarId, cal.id));
    await db.delete(d.schoolCalendars).where(eq(d.schoolCalendars.id, cal.id));
  }
});
