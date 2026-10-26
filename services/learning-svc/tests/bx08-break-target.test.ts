/**
 * BX08 item 4 — the resolver steers without a launch (DB-backed).
 *
 * A grade-5 child whose math delivery level is 3 opens Nova normally on a
 * winter-break day. brain-svc (stubbed at the HTTP boundary with the
 * contract §B shapes) serves `breakTarget` {mode holiday_prep, previewBand
 * 4, deliveryLevel 3, enrolledGrade 5}. Against a real Postgres:
 *   1. a break-day launch with no plan item teaches the PREVIEW target: a
 *      grade-4 math skill (one step ahead of the child's own level, not
 *      enrolled + 1), plannerTargetSource break_target, provenance carrying
 *      previewBand + deliveryLevel + enrolledGrade, child copy "a head start
 *      on what's next" with no grade words and no class claim;
 *   2. an ACTIVE approved holiday item still wins — implicitly (today's item
 *      in the plan's own timezone, no id sent) and explicitly;
 *   3. after the break the normal school target returns;
 *   4. a teacher_syllabus break target steers via the objective's skillRefs
 *      (bound, class claim allowed; a grade-5 next-unit objective bridges
 *      from its grade-4 prerequisite; teacherAlignment off drops the steer
 *      but keeps the preview window);
 *   5. summer_bridge (opted in) teaches next-band standards and the wire
 *      target validates against the contract schema; summer_bridge without
 *      the opt-in is refused; the holidayPlans flag off keeps today's path.
 *
 * Skipped when DATABASE_URL is unset.
 */
process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
process.env.AIVO_FEATURE_HOLIDAY_PLANS = "true";
process.env.AIVO_FEATURE_WHY_LESSON_PANEL ??= "true";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { resolvedInstructionalTargetSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { resolveInstructionalTarget } from "../src/services/instructional-target.js";
import { planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";
import { breakTargetFrom, findTodaysHolidayItem, todayInTimezone } from "../src/services/holiday-target.js";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const RUN = randomUUID().slice(0, 8);
const PLAN_TZ = "America/Los_Angeles";

type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;
function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
}
function installBrainStub(context: () => Record<string, unknown>) {
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    if (url.includes("/curriculum-context")) return jsonResponse(context());
    return jsonResponse({}, { status: 404 });
  }) as FetchFn;
}
function restoreFetch() {
  globalThis.fetch = originalFetch;
}

let db: any;
let closeDbFn: any;
let app: any;
const ids: Record<string, string> = {};

const FRACTIONS = "Build fractions from unit fractions.";
const NEXT_UNIT = "Fluently add and subtract multi-digit whole numbers.";
const GRADE5_OBJECTIVE = "Add and subtract fractions with unlike denominators.";

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = dbmod as any;
  const [tenant] = await db.insert(tenants).values({ name: `BX08 ${RUN}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "BX08 Parent", role: "PARENT", email: `bx08-p-${RUN}@test.local` }).returning();
  const [child] = await db.insert(users).values({ tenantId: tenant.id, name: "BX08 Learner", role: "LEARNER", email: `bx08-l-${RUN}@test.local` }).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "BX08 Learner", gradeLevel: "5", schoolingMode: "in_school" })
    .returning();
  await db.insert(brainStates).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.5 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    // A grade-5 child delivered math at level 3.
    curriculumAlignment: { grade_band: "5", delivery_levels: { math: "3" } },
    approvalStatus: "approved",
    version: 1,
  });
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: tenant.id, thetaPlacement: -0.8, subjectThetas: { math: -0.8 } });
  await db.insert(subscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  });
  Object.assign(ids, {
    tenantId: tenant.id,
    parentId: parent.id,
    learnerId: learner.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" }),
  });
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  restoreFetch();
  if (app) await app.close();
  if (!db) return;
  const d = (await import("@aivo/db")) as any;
  const { eq, inArray } = await import("drizzle-orm");
  const safe = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch {
      /* best-effort cleanup: unique-run fixtures never collide */
    }
  };
  const sessions = await db.select({ id: d.lessonSessions.id }).from(d.lessonSessions).where(eq(d.lessonSessions.learnerId, ids.learnerId));
  const sessionIds = sessions.map((r: any) => r.id);
  if (sessionIds.length) {
    for (const t of [d.adaptiveExplainabilityEvents, d.adaptiveLessonPlans, d.adaptiveNextActionDecisions]) {
      await safe(() => db.delete(t).where(inArray(t.lessonSessionId, sessionIds)));
    }
  }
  await safe(() => db.delete(d.lessonSessions).where(eq(d.lessonSessions.learnerId, ids.learnerId)));
  await safe(() => db.delete(d.learnerSettings).where(eq(d.learnerSettings.learnerId, ids.learnerId)));
  const plans = await db.select({ id: d.holidayLearningPlans.id }).from(d.holidayLearningPlans).where(eq(d.holidayLearningPlans.learnerId, ids.learnerId));
  const planIds = plans.map((r: any) => r.id);
  if (planIds.length) {
    await safe(() => db.delete(d.adaptiveEventOutbox).where(eq(d.adaptiveEventOutbox.learnerId, ids.learnerId)));
    await safe(() => db.delete(d.holidayLearningProgressEvents).where(inArray(d.holidayLearningProgressEvents.planId, planIds)));
    await safe(() => db.delete(d.holidayLearningPlanItems).where(inArray(d.holidayLearningPlanItems.planId, planIds)));
    await safe(() => db.delete(d.holidayLearningPlans).where(inArray(d.holidayLearningPlans.id, planIds)));
  }
  const cals = await db.select({ id: d.schoolCalendars.id }).from(d.schoolCalendars).where(eq(d.schoolCalendars.learnerId, ids.learnerId));
  const calIds = cals.map((r: any) => r.id);
  if (calIds.length) {
    await safe(() => db.delete(d.schoolCalendarBreaks).where(inArray(d.schoolCalendarBreaks.calendarId, calIds)));
    await safe(() => db.delete(d.schoolCalendars).where(inArray(d.schoolCalendars.id, calIds)));
  }
  await safe(() => closeDbFn(db));
});

function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

/** brain-svc's context on a winter-break day (contract B.1 shapes). */
function breakContext(over: { breakTarget?: Record<string, unknown>; root?: Record<string, unknown> } = {}): Record<string, unknown> {
  const breakTarget = {
    mode: "holiday_prep",
    subject: "math",
    breakId: "11111111-1111-4111-8111-111111111111",
    breakName: "Winter break",
    breakKind: "break",
    breakStart: isoDay(-2),
    breakEnd: isoDay(9),
    firstSchoolDay: isoDay(12),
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
      { id: null, text: FRACTIONS, standardCodes: ["CCSS.Math.Content.4.NF.B.3"], focusStandardCodes: ["4.NF.B.3"], skillRefs: [], mappingStatus: null },
    ],
    standards: ["CCSS.Math.Content.4.NF.B.3"],
    focusStandardCodes: ["4.NF.B.3"],
    skillRefs: [],
    reviewTopics: [],
    reviewStandards: [],
    summerBridgeOptIn: false,
    ...(over.breakTarget ?? {}),
  };
  return {
    learnerId: ids.learnerId,
    tenantId: ids.tenantId,
    timezone: PLAN_TZ,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: breakTarget.mode,
    curriculumSource: "district_curriculum",
    curriculumSourceTier: "district",
    // The district's CURRENT published version governs today (its pins ride
    // the wire); the preview's own ids live in breakTarget.
    curriculumVersionId: "33333333-3333-4333-8333-333333333333",
    sourceStatus: "published",
    gradeLevel: "5",
    calendarState: breakTarget.mode === "summer_bridge" ? "summer" : "holiday",
    calendar: { calendarId: breakTarget.calendarId, scopeType: "DISTRICT", timezone: PLAN_TZ, breakCalendarIds: [breakTarget.calendarId] },
    activeUnit: null,
    activeUnitId: null,
    standards: breakTarget.standards,
    objectives: [FRACTIONS],
    objectiveDetails: [],
    breakTarget,
    resolutionState: "resolved",
    resolverVersion: "curriculum-resolver/2",
    resolutionHash: `sha256:${"b".repeat(64)}`,
    provenance: {
      schoolingMode: "in_school",
      deliveryMode: breakTarget.mode,
      curriculumSource: "district_curriculum",
      sourceTier: "district",
      assignmentId: "44444444-4444-4444-8444-444444444444",
      gradeLevel: "5",
      unitId: null,
      objectiveIds: [],
      curriculumVersionId: null,
      effectiveDate: isoDay(0),
      degradationReason: null,
      breakTarget: {
        mode: breakTarget.mode,
        previewBand: breakTarget.previewBand,
        deliveryLevel: breakTarget.deliveryLevel,
        enrolledGrade: breakTarget.enrolledGrade,
        capped: breakTarget.capped,
        basis: breakTarget.basis,
        nextTermSource: breakTarget.nextTermSource,
        breakId: breakTarget.breakId,
        firstSchoolDay: breakTarget.firstSchoolDay,
      },
    },
    degradationReason: null,
    fallbackUsed: false,
    ...(over.root ?? {}),
  };
}

/** brain-svc's context on an ordinary school day after the break (no breakTarget). */
function schoolDayContext(): Record<string, unknown> {
  const ctx = breakContext();
  delete ctx.breakTarget;
  return {
    ...ctx,
    deliveryMode: "school_sync",
    calendarState: "instruction",
    standards: [],
    objectives: [],
    provenance: { ...(ctx.provenance as Record<string, unknown>), deliveryMode: "school_sync", breakTarget: null },
  };
}

async function prepare(context: Record<string, unknown>, payload: Record<string, unknown> = {}) {
  installBrainStub(() => context);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${ids.parentToken}` },
      payload: { learnerId: ids.learnerId, tutorSlug: "nova", ...payload },
    });
    assert.equal(res.statusCode, 200, res.body.slice(0, 400));
    const body = res.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
    return body;
  } finally {
    restoreFetch();
  }
}

async function persisted(sessionId: string) {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const [session] = await db.select().from(d.lessonSessions).where(eq(d.lessonSessions.id, sessionId));
  const [planRow] = await db.select().from(d.adaptiveLessonPlans).where(eq(d.adaptiveLessonPlans.lessonSessionId, sessionId));
  const [decision] = await db.select().from(d.adaptiveNextActionDecisions).where(eq(d.adaptiveNextActionDecisions.lessonSessionId, sessionId));
  return { session, planRow, decision, prov: session.curriculumProvenance as Record<string, any> };
}

function plan(canonical: any, previewWindow: any, deliveryLevel = "3") {
  return planAdaptiveLesson({
    learnerId: ids.learnerId,
    tenantId: ids.tenantId,
    tutorSlug: "nova",
    subject: "math",
    alignment: { grade_band: "5", delivery_levels: { math: deliveryLevel } },
    learnerGradeLevel: "5",
    functioningLevel: "STANDARD",
    activeAccommodations: [],
    scaffoldLevels: null,
    masteredSkillIds: new Set(),
    recentSkillIds: new Set(),
    canonicalCurriculumTarget: canonical,
    previewWindow,
  })!;
}

async function resolveWith(context: Record<string, unknown>) {
  installBrainStub(() => context);
  try {
    return await resolveInstructionalTarget({ learnerId: ids.learnerId, subject: "math", tenantId: ids.tenantId, db });
  } finally {
    restoreFetch();
  }
}

test("1. a break-day launch with no plan item teaches the preview target: grade-4 math at delivery 3, holiday_prep", { skip: SKIP }, async () => {
  const body = await prepare(breakContext());
  const { session, planRow, decision, prov } = await persisted(body.sessionId);
  const target = planRow.targetStandard as Record<string, any>;
  assert.equal(target.targetSkillId, "ccss-math.4.NF.B.3", "the preview band's focus skill (grade 4), not enrolled + 1");
  assert.equal(target.objectiveGradeBand, "4");
  assert.equal(target.targetGrade, "4");
  assert.equal(decision.selectedSkillId, "ccss-math.4.NF.B.3");
  assert.equal(decision.gradeTarget, "4");
  assert.equal(decision.deliveryLevel, "3", "the access plan keeps the child's own delivery level");
  assert.equal(session.deliveryMode, "holiday_prep");
  // Provenance records BOTH the child's level and the enrolled grade.
  assert.equal(prov.breakTarget.mode, "holiday_prep");
  assert.equal(prov.breakTarget.previewBand, "4");
  assert.equal(prov.breakTarget.deliveryLevel, "3");
  assert.equal(prov.breakTarget.enrolledGrade, "5");
  assert.equal(prov.breakPreview.previewBand, "4");
  assert.equal(prov.breakPreview.deliveryLevel, "3");
  assert.equal(prov.breakPreview.classClaimAllowed, false);
  assert.equal((planRow.instructionContract as any).curriculum.plannerTargetSource, "break_target");
  // Child copy: what the lesson is, no grade words, no class claim.
  assert.match(String(body.lessonGoal?.goal ?? ""), /^A head start on what's next/);
  assert.doesNotMatch(JSON.stringify(body.lessonGoal ?? {}), /grade|the AI\b|below/i);
  assert.equal(body.objectiveBinding?.classClaimAllowed ?? false, false, "a skill-graph preview never claims 'from your class'");
  assert.equal(body.whyLesson, null, "no 'your class is working on' card for a break preview");
});

test("1b. the resolver bundle on a break day: break_target, wire holiday leg + calendar, overlays off", { skip: SKIP }, async () => {
  const bundle = await resolveWith(breakContext());
  assert.equal(bundle.plannerTargetSource, "break_target");
  assert.equal(bundle.previewWindow?.band, "4");
  assert.equal(bundle.weeklyPlan, null);
  assert.equal(bundle.externalFocusEntry, null);
  assert.deepEqual(bundle.target.holiday, {
    holidayPlanId: null,
    holidayPlanItemId: null,
    mode: "holiday_prep",
    priorUnitReview: true,
    upcomingUnitPreview: true,
    summerBridgeOptIn: false,
  });
  assert.equal(bundle.target.pacing.calendarId, "22222222-2222-4222-8222-222222222222");
  assert.equal(bundle.target.pacing.calendarScope, "DISTRICT");
  assert.equal(bundle.target.pacing.breakId, "11111111-1111-4111-8111-111111111111");
  assert.equal(bundle.target.pacing.breakKind, "break");
  assert.equal(bundle.canonicalForPlanner?.sourceType, "jurisdictional_curriculum", "a skill-graph preview never claims the class plan");
  assert.equal(bundle.canonicalForPlanner?.gradeTarget, "4");
  const parsed = resolvedInstructionalTargetSchema.safeParse(bundle.target);
  assert.ok(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues).slice(0, 400));
});

test("2. an ACTIVE approved holiday item still wins — implicitly (today in the plan's timezone) and explicitly", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq, and } = await import("drizzle-orm");
  const today = todayInTimezone(PLAN_TZ);
  const [calendar] = await db
    .insert(d.schoolCalendars)
    .values({ tenantId: ids.tenantId, learnerId: ids.learnerId, scopeType: "LEARNER", scopeId: ids.learnerId, name: "cal", timezone: PLAN_TZ })
    .returning();
  const [brk] = await db
    .insert(d.schoolCalendarBreaks)
    .values({ calendarId: calendar.id, kind: "holiday", name: "Winter break", startDate: today, endDate: today })
    .returning();
  const [hplan] = await db
    .insert(d.holidayLearningPlans)
    .values({
      tenantId: ids.tenantId,
      learnerId: ids.learnerId,
      calendarId: calendar.id,
      breakId: brk.id,
      planVersion: 1,
      status: "ACTIVE",
      startDate: today,
      endDate: today,
      timezone: PLAN_TZ,
      parentApprovedBy: ids.parentId,
      parentApprovedAt: new Date(),
      activatedAt: new Date(),
    })
    .returning();
  const [readingItem] = await db
    .insert(d.holidayLearningPlanItems)
    .values({ planId: hplan.id, plannedDate: today, orderIndex: 0, subject: "reading", activityType: "review", minutes: 10, adaptationPlan: { objectiveText: "Read a short story." }, status: "planned" })
    .returning();
  const [mathItem] = await db
    .insert(d.holidayLearningPlanItems)
    .values({ planId: hplan.id, plannedDate: today, orderIndex: 1, subject: "Mathematics", activityType: "review", minutes: 15, adaptationPlan: { objectiveText: "Keep multiplication facts strong over break." }, status: "planned" })
    .returning();
  ids.holidayPlanId = hplan.id;

  // The lookup is subject-aware and uses the plan's date, never UTC.
  const found = await findTodaysHolidayItem(db, ids.learnerId, "math");
  assert.equal(found?.itemId, mathItem.id);
  assert.notEqual(found?.itemId, readingItem.id);
  assert.equal(found?.timezone, PLAN_TZ);
  assert.equal(await findTodaysHolidayItem(db, ids.learnerId, "math", { on: isoDay(30) }), null);

  // Implicit: no holidayPlanItemId sent, the break target is served — the item wins.
  const bundle = await resolveWith(breakContext());
  assert.equal(bundle.holidayLaunch?.ok, true);
  assert.equal(bundle.plannerTargetSource === "break_target", false, "an approved item outranks the break-mode target");
  assert.equal(bundle.previewWindow, null);
  assert.equal(bundle.target.holiday?.mode, "plan_item");
  assert.equal(bundle.target.holiday?.holidayPlanItemId, mathItem.id);
  assert.equal(bundle.target.holiday?.holidayPlanId, hplan.id);

  const implicit = await prepare(breakContext());
  const imp = await persisted(implicit.sessionId);
  assert.equal(imp.prov.holiday.itemId, mathItem.id);
  assert.equal(imp.prov.holiday.planId, hplan.id);
  assert.equal(imp.prov.breakPreview, undefined, "no preview window under an approved item");
  assert.equal(implicit.whyLesson?.goal?.objectiveText, "Keep multiplication facts strong over break.");
  const startEvents = await db
    .select()
    .from(d.holidayLearningProgressEvents)
    .where(and(eq(d.holidayLearningProgressEvents.planId, hplan.id), eq(d.holidayLearningProgressEvents.idempotencyKey, `holiday-start|${mathItem.id}`)));
  assert.equal(startEvents.length, 1, "the implicit launch marks the item started through markHolidayPlanItem");

  // Explicit: the reading item launched from Nova by id still wins.
  const explicit = await prepare(breakContext(), { holidayPlanItemId: readingItem.id });
  const exp = await persisted(explicit.sessionId);
  assert.equal(exp.prov.holiday.itemId, readingItem.id);
  assert.equal(exp.prov.breakPreview, undefined);
});

test("3. after the break the normal school target returns", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  if (ids.holidayPlanId) {
    await db.update(d.holidayLearningPlans).set({ status: "ENDED" }).where(eq(d.holidayLearningPlans.id, ids.holidayPlanId));
  }
  const bundle = await resolveWith(schoolDayContext());
  assert.equal(bundle.holidayLaunch, null, "an ENDED plan no longer launches");
  assert.equal(bundle.breakTarget, null);
  assert.equal(bundle.target.holiday, null);
  assert.notEqual(bundle.plannerTargetSource, "break_target");

  const body = await prepare(schoolDayContext());
  const { planRow, decision, prov, session } = await persisted(body.sessionId);
  assert.equal(session.deliveryMode, "school_sync");
  assert.equal(prov.breakPreview, undefined);
  assert.equal(decision.gradeTarget, "5", "the normal window [delivery 3 .. enrolled 5] is back");
  assert.equal(decision.deliveryLevel, "3");
  assert.notEqual((planRow.targetStandard as any).targetSkillId, "ccss-math.4.NF.B.3");
  assert.doesNotMatch(String(body.lessonGoal?.goal ?? ""), /head start/);
});

test("4. a teacher_syllabus break target steers via the objective's skillRefs; alignment off keeps only the window", { skip: SKIP }, async () => {
  const objectiveId = randomUUID();
  const teacherBreak = (objectives: unknown[], skillRefs: string[]) =>
    breakContext({
      breakTarget: {
        nextTermSource: "teacher_syllabus",
        curriculumVersionId: randomUUID(),
        assignmentId: randomUUID(),
        unitId: randomUUID(),
        unitTitle: "Multi-digit addition",
        objectives,
        standards: ["4.NBT.B.4"],
        focusStandardCodes: ["4.NBT.B.4"],
        skillRefs,
      },
      root: { curriculumSource: "teacher_uploaded_plan", curriculumSourceTier: "teacher_plan" },
    });
  const bound = await resolveWith(
    teacherBreak(
      [{ id: objectiveId, text: NEXT_UNIT, standardCodes: ["4.NBT.B.4"], focusStandardCodes: ["4.NBT.B.4"], skillRefs: ["ccss-math.4.NBT.B.4"], mappingStatus: "confirmed" }],
      ["ccss-math.4.NBT.B.4"],
    ),
  );
  assert.equal(bound.plannerTargetSource, "break_target");
  assert.deepEqual(bound.canonicalForPlanner?.skillRefs, ["ccss-math.4.NBT.B.4"]);
  assert.equal(bound.canonicalForPlanner?.sourceType, "teacher_uploaded_plan");
  assert.equal(bound.teacherTarget?.source, "break_target");
  assert.equal(bound.teacherTarget?.steering, true);
  const p = plan(bound.canonicalForPlanner, bound.previewWindow);
  assert.equal(p.skill?.skillId, "ccss-math.4.NBT.B.4");
  assert.equal(p.objectiveBinding?.state, "bound");
  assert.equal(p.objectiveBinding?.objectiveId, objectiveId);
  assert.equal(p.objectiveBinding?.classClaimAllowed, true, "the class's own published next unit may say so");
  assert.equal(p.curriculumTarget?.lessonObjective, `A head start on what's next: ${NEXT_UNIT}`);
  assert.equal(p.breakPreview?.nextTermSource, "teacher_syllabus");

  // A grade-5 next-unit objective (mapped to 5.NF.A.1) with preview band 4:
  // the walk takes its grade-4 prerequisite on the child's path (bridge).
  const g5 = await resolveWith(
    teacherBreak(
      [{ id: objectiveId, text: GRADE5_OBJECTIVE, standardCodes: ["5.NF.A.1"], focusStandardCodes: ["5.NF.A.1"], skillRefs: ["ccss-math.5.NF.A.1"], mappingStatus: "confirmed" }],
      ["ccss-math.5.NF.A.1"],
    ),
  );
  const bridged = plan(g5.canonicalForPlanner, g5.previewWindow);
  assert.equal(bridged.skill?.skillId, "ccss-math.4.NF.B.3");
  assert.equal(bridged.objectiveBinding?.state, "bridge");
  assert.equal(bridged.objectiveBinding?.destinationSkillId, "ccss-math.5.NF.A.1");
  assert.equal(bridged.curriculumTarget?.lessonObjective, `A head start on what's next: ${GRADE5_OBJECTIVE}`);
  assert.doesNotMatch(bridged.curriculumTarget!.lessonObjective, /this week's class topic/);

  // teacherAlignment off: the teacher's preview objective does not steer;
  // the preview window still applies (the break comes from the calendar).
  const d = (await import("@aivo/db")) as any;
  await db.insert(d.learnerSettings).values({ learnerId: ids.learnerId, alignmentPreferences: { teacherAlignment: "off" }, updatedBy: ids.parentId });
  try {
    const off = await resolveWith(
      teacherBreak(
        [{ id: objectiveId, text: NEXT_UNIT, standardCodes: ["4.NBT.B.4"], focusStandardCodes: ["4.NBT.B.4"], skillRefs: ["ccss-math.4.NBT.B.4"], mappingStatus: "confirmed" }],
        ["ccss-math.4.NBT.B.4"],
      ),
    );
    assert.equal(off.canonicalForPlanner, null);
    assert.equal(off.teacherTarget?.reason, "teacher_alignment_off");
    assert.equal(off.previewWindow?.band, "4");
    const walk = plan(off.canonicalForPlanner, off.previewWindow);
    assert.equal(walk.skill?.gradeBand, "4", "the default walk runs one step ahead of the child");
    assert.equal(walk.objectiveBinding, null);
  } finally {
    const { eq } = await import("drizzle-orm");
    await db.delete(d.learnerSettings).where(eq(d.learnerSettings.learnerId, ids.learnerId));
  }
});

test("5. summer_bridge (opted in) teaches next-band standards; without the opt-in it is refused; flag off keeps today's path", { skip: SKIP }, async () => {
  // A grade-5 child at delivery 5 → summer preview band 6 (enrolled + 1 is
  // reached only because the child's own level is 5).
  const summer = breakContext({
    breakTarget: {
      mode: "summer_bridge",
      breakKind: "summer",
      breakName: "Summer",
      previewBand: "6",
      deliveryLevel: "5",
      enrolledGrade: "5",
      summerBridgeOptIn: true,
      objectives: [
        { id: null, text: "Use ratio reasoning.", standardCodes: ["CCSS.Math.Content.6.RP.A.3"], focusStandardCodes: ["6.RP.A.3"], skillRefs: [], mappingStatus: null },
      ],
      standards: ["CCSS.Math.Content.6.RP.A.3"],
      focusStandardCodes: ["6.RP.A.3"],
    },
  });
  const bundle = await resolveWith(summer);
  assert.equal(bundle.target.holiday?.mode, "summer_bridge");
  assert.equal(bundle.target.holiday?.summerBridgeOptIn, true);
  assert.equal(bundle.target.pacing.breakKind, "summer");
  assert.deepEqual(bundle.canonicalForPlanner?.standardCodes, ["6.RP.A.3"], "next-band standards are accepted");
  const parsed = resolvedInstructionalTargetSchema.safeParse(bundle.target);
  assert.ok(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues).slice(0, 400));
  const p = plan(bundle.canonicalForPlanner, bundle.previewWindow, "5");
  assert.equal(p.skill?.skillId, "ccss-math.6.RP.A.3");
  assert.equal(p.targets.gradeTarget, "6");
  assert.equal(p.breakPreview?.mode, "summer_bridge");
  assert.ok(p.explanations[0]!.decision.startsWith("break preview (summer_bridge)"));
  assert.doesNotMatch(p.explanations[0]!.learnerFacingSummary, /grade|\bAI\b/i);

  // summer_bridge without the parent opt-in never reaches the planner.
  const noOptIn = breakContext({ breakTarget: { mode: "summer_bridge", summerBridgeOptIn: false } });
  assert.equal(breakTargetFrom(noOptIn), null);

  // holidayPlans flag off: no break-mode steering (today's path stands).
  const prior = process.env.AIVO_FEATURE_HOLIDAY_PLANS;
  process.env.AIVO_FEATURE_HOLIDAY_PLANS = "false";
  try {
    const dark = await resolveWith(breakContext());
    assert.notEqual(dark.plannerTargetSource, "break_target");
    assert.equal(dark.previewWindow, null);
    assert.equal(dark.target.holiday, null);
  } finally {
    process.env.AIVO_FEATURE_HOLIDAY_PLANS = prior;
  }
});
