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
 *      in the plan's own timezone, no id sent) and explicitly — and its card
 *      is the holiday card with no class goal;
 *   3. after the break the normal school target returns;
 *   4. a teacher_syllabus break target steers via the objective's skillRefs
 *      (bound, the planner's class claim allowed on the adult record — the
 *      child is still told nothing about the class, IX03; a grade-5
 *      next-unit objective bridges from its grade-4 prerequisite;
 *      teacherAlignment off drops the steer but keeps the preview window);
 *   5. summer_bridge (opted in) teaches next-band standards and the wire
 *      target validates against the contract schema; summer_bridge without
 *      the opt-in is refused; the holidayPlans flag off keeps today's path —
 *      and never reads the resolver's break-mode (preview) content as the
 *      current class objective;
 *   6. only a PLAIN lesson launch takes today's item implicitly — an intake
 *      objective, an LMS-assignment, a supplemental or a homework launch on
 *      a plan day writes no holiday start and no holiday provenance;
 *   7. a skill-graph preview whose code matches no graph node never shows a
 *      "your class is working on" card (prepare and GET);
 *   8. "today" for a plan without its own timezone is its calendar's date,
 *      then the resolver's learner timezone — never UTC;
 *   9. the "Why this lesson" card withholds the class goal on a break day for
 *      EVERY reader (Lesson Shell prepare + GET, sessions GET) whatever the
 *      objective binding — IX03 changed the BX08 rule, which let a bound
 *      teacher-syllabus preview name next term's unit: the class is on
 *      break, so that unit is not what it is working on now — and a
 *      parent-approved holiday item on a teacher-syllabus break day keeps
 *      only its holiday card on all three, never the next term's unit; and
 *      the provenance both GETs return is the learner copy: the legacy
 *      chip (ported from the clients) falls back to its plain line, and no
 *      previewBand / deliveryLevel / enrolledGrade reaches the child;
 *  10. `/holiday-today` reads the learner's local day in the same timezone
 *      order (plan → its calendar → the learner's → America/Chicago) around
 *      midnight UTC.
 *
 * Fixtures follow brain-svc's real break-mode wire (curriculum_resolver.py
 * break block): a skill-graph preview carries NO top-level version / unit /
 * objective ids; a teacher_syllabus preview carries the syllabus version,
 * its next unit and objective ids (top level + provenance).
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
/** The district's CURRENT published version (a school day's pin). */
const DISTRICT_VERSION = "33333333-3333-4333-8333-333333333333";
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
  await safe(() => db.delete(d.holidayLearningPreferences).where(eq(d.holidayLearningPreferences.learnerId, ids.learnerId)));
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
    // brain-svc's break wire: a skill-graph preview is not a published unit,
    // so no version id rides the top level (version_id = None) and the
    // status is the standards catalogue's (a teacher_syllabus preview, and a
    // school day, override both below).
    curriculumVersionId: null,
    sourceStatus: "standards_catalogue",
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

/**
 * brain-svc's context on a break day whose next term comes from the
 * teacher's published syllabus (contract B.1 next-term source 1): the top
 * level and provenance pin the PREVIEW's version, unit and objectives.
 */
function teacherSyllabusBreakContext(
  objectives: Array<Record<string, any>>,
  skillRefs: string[],
  pins: { versionId: string; unitId: string; assignmentId?: string },
): Record<string, unknown> {
  const unitTitle = "Multi-digit addition";
  const assignmentId = pins.assignmentId ?? randomUUID();
  const base = breakContext({
    breakTarget: {
      nextTermSource: "teacher_syllabus",
      curriculumVersionId: pins.versionId,
      assignmentId,
      unitId: pins.unitId,
      unitTitle,
      objectives,
      standards: [...new Set(objectives.flatMap((o) => o.standardCodes as string[]))],
      focusStandardCodes: [...new Set(objectives.flatMap((o) => o.focusStandardCodes as string[]))],
      skillRefs,
    },
  });
  const prov = base.provenance as Record<string, any>;
  return {
    ...base,
    curriculumSource: "teacher_uploaded_plan",
    curriculumSourceTier: "teacher_plan",
    curriculumVersionId: pins.versionId,
    sourceStatus: "published",
    activeUnit: unitTitle,
    activeUnitId: pins.unitId,
    objectives: objectives.map((o) => o.text),
    standards: [...new Set(objectives.flatMap((o) => o.standardCodes as string[]))],
    objectiveDetails: objectives
      .filter((o) => o.id)
      .map((o) => ({ id: o.id, text: o.text, standardCodes: o.standardCodes, skillRefs: o.skillRefs, mappingStatus: o.mappingStatus, requirement: "required" })),
    provenance: {
      ...prov,
      curriculumSource: "teacher_uploaded_plan",
      sourceTier: "teacher_plan",
      // The PREVIEW's assignment (brain: active_assignment = syllabus's).
      assignmentId,
      unit: unitTitle,
      unitId: pins.unitId,
      objectiveIds: objectives.filter((o) => o.id).map((o) => o.id),
      curriculumVersionId: pins.versionId,
      breakTarget: { ...prov.breakTarget, nextTermSource: "teacher_syllabus" },
    },
  };
}

/** brain-svc's context on an ordinary school day after the break (no breakTarget). */
function schoolDayContext(): Record<string, unknown> {
  const ctx = breakContext();
  delete ctx.breakTarget;
  return {
    ...ctx,
    // A school day pins the district's current published version.
    curriculumVersionId: DISTRICT_VERSION,
    sourceStatus: "published",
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

async function resolveWith(context: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  installBrainStub(() => context);
  try {
    return await resolveInstructionalTarget({ learnerId: ids.learnerId, subject: "math", tenantId: ids.tenantId, db, ...extra });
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
  const pins = (planRow.instructionContract as any).curriculum;
  assert.equal(pins.plannerTargetSource, "break_target");
  // A skill-graph preview is not a published unit: no tenant version, unit
  // or objective is pinned (never the district's current version).
  assert.notEqual(pins.curriculumVersionId, DISTRICT_VERSION);
  assert.equal(session.curriculumVersionId, null);
  assert.equal(pins.unitId, null);
  assert.equal(pins.objectiveId, null);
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
  // brain-svc sends no version pin for a skill-graph preview: the wire never
  // claims `published` without one (contract refinement).
  assert.equal(bundle.target.curriculum.curriculumVersionId, null);
  assert.equal(bundle.target.curriculum.sourceStatus, "standards_catalogue");
  const parsed = resolvedInstructionalTargetSchema.safeParse(bundle.target);
  assert.ok(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues).slice(0, 400));
  // A resolver that still says `published` for the preview with no version
  // pin is remapped defensively (buildResolvedTarget).
  const legacy = await resolveWith(breakContext({ root: { sourceStatus: "published" } }));
  assert.equal(legacy.target.curriculum.curriculumVersionId, null);
  assert.equal(legacy.target.curriculum.sourceStatus, "standards_catalogue");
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

  // Callers that do not ask for the implicit lookup (teacher preview, a
  // non-plain launch) never pick the item up.
  const noLookup = await resolveWith(breakContext());
  assert.equal(noLookup.holidayLaunch, null);
  assert.equal(noLookup.plannerTargetSource, "break_target");

  // Implicit: no holidayPlanItemId sent, the break target is served — the item wins.
  const bundle = await resolveWith(breakContext(), { implicitHolidayItem: true });
  assert.equal(bundle.holidayLaunch?.ok, true);
  assert.equal(bundle.plannerTargetSource === "break_target", false, "an approved item outranks the break-mode target");
  assert.equal(bundle.previewWindow, null);
  assert.equal(bundle.target.holiday?.mode, "plan_item");
  assert.equal(bundle.target.holiday?.holidayPlanItemId, mathItem.id);
  assert.equal(bundle.target.holiday?.holidayPlanId, hplan.id);
  // The resolver still names the break on the wire (pacing identity only).
  assert.equal(bundle.target.pacing.breakId, "11111111-1111-4111-8111-111111111111");
  assert.equal(bundle.target.pacing.breakKind, "break");
  // The break-mode (preview) content is never read as the item's class objective.
  assert.equal(bundle.canonicalForPlanner, null);

  const implicit = await prepare(breakContext());
  const imp = await persisted(implicit.sessionId);
  assert.equal(imp.prov.holiday.itemId, mathItem.id);
  assert.equal(imp.prov.holiday.planId, hplan.id);
  assert.equal(imp.prov.breakPreview, undefined, "no preview window under an approved item");
  // On a break day the approved item keeps its holiday card but names no
  // class goal: its own objective is not the class's.
  assert.deepEqual(implicit.whyLesson?.holidayContext, { planDay: 1, planLength: 1, breakName: "School break", approvedByParent: true });
  assert.equal(implicit.whyLesson?.goal?.objectiveText, null);
  assert.equal(implicit.whyLesson?.contextKind, undefined);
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
  const previewPins = { versionId: randomUUID(), unitId: randomUUID() };
  const teacherBreak = (objectives: Array<Record<string, any>>, skillRefs: string[]) =>
    teacherSyllabusBreakContext(objectives, skillRefs, previewPins);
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
  // A teacher_syllabus preview IS a published unit: exact preview pins.
  assert.equal(bound.target.curriculum.sourceStatus, "published");
  assert.equal(bound.target.curriculum.curriculumVersionId, previewPins.versionId);
  assert.equal(bound.target.curriculum.unitId, previewPins.unitId);
  assert.deepEqual(bound.target.curriculum.activeObjectiveIds, [objectiveId]);
  const boundParsed = resolvedInstructionalTargetSchema.safeParse(bound.target);
  assert.ok(boundParsed.success, JSON.stringify(boundParsed.success ? null : boundParsed.error.issues).slice(0, 400));
  const p = plan(bound.canonicalForPlanner, bound.previewWindow);
  assert.equal(p.skill?.skillId, "ccss-math.4.NBT.B.4");
  assert.equal(p.objectiveBinding?.state, "bound");
  assert.equal(p.objectiveBinding?.objectiveId, objectiveId);
  // The planner's (adult) verdict: the class's own published next unit.
  assert.equal(p.objectiveBinding?.classClaimAllowed, true, "the adult record: the class's own published next unit");
  assert.equal(p.curriculumTarget?.lessonObjective, `A head start on what's next: ${NEXT_UNIT}`);
  assert.equal(p.breakPreview?.nextTermSource, "teacher_syllabus");

  // Through the Lesson Shell: the instruction contract pins the PREVIEW's
  // unit and objective (the teacher's next unit), never the current one.
  const boundCtx = teacherBreak(
    [{ id: objectiveId, text: NEXT_UNIT, standardCodes: ["4.NBT.B.4"], focusStandardCodes: ["4.NBT.B.4"], skillRefs: ["ccss-math.4.NBT.B.4"], mappingStatus: "confirmed" }],
    ["ccss-math.4.NBT.B.4"],
  );
  const shell = await prepare(boundCtx);
  const shellRow = await persisted(shell.sessionId);
  const ic = (shellRow.planRow.instructionContract as any).curriculum;
  assert.equal(ic.plannerTargetSource, "break_target");
  assert.equal(ic.curriculumVersionId, previewPins.versionId);
  assert.equal(ic.unitId, previewPins.unitId);
  assert.equal(ic.objectiveId, objectiveId);
  assert.equal(shellRow.decision.selectedSkillId, "ccss-math.4.NBT.B.4");
  assert.equal(shell.objectiveBinding?.state, "bound");
  // IX03 (changed from the BX08 pin, which allowed it): the child gets no
  // class claim on a break day, a bound teacher-syllabus preview included —
  // next term's unit is not what the class is working on now. The stored
  // binding keeps the planner's verdict for adult surfaces.
  assert.equal(shell.objectiveBinding?.classClaimAllowed, false);
  assert.equal(shellRow.prov.objectiveBinding?.classClaimAllowed, true, "the adult record keeps the planner's verdict");
  assert.equal(shell.whyLesson, null, "no class goal card on a break day");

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

    // brain-svc serves break mode whatever the flag. A teacher_syllabus
    // preview in its real shape (top-level version, next unit, objective
    // details) must not be consumed as the class's CURRENT objective.
    const objectiveId = randomUUID();
    const previewPins = { versionId: randomUUID(), unitId: randomUUID() };
    const ctx = teacherSyllabusBreakContext(
      [{ id: objectiveId, text: NEXT_UNIT, standardCodes: ["4.NBT.B.4"], focusStandardCodes: ["4.NBT.B.4"], skillRefs: ["ccss-math.4.NBT.B.4"], mappingStatus: "confirmed" }],
      ["ccss-math.4.NBT.B.4"],
      previewPins,
    );
    const darkTeacher = await resolveWith(ctx);
    assert.equal(darkTeacher.plannerTargetSource, "none");
    assert.equal(darkTeacher.canonicalForPlanner, null, "no canonical built from break-mode content");
    assert.equal(darkTeacher.previewWindow, null);
    assert.equal(darkTeacher.teacherTarget, null);
    const body = await prepare(ctx);
    const { planRow, decision } = await persisted(body.sessionId);
    assert.equal(decision.gradeTarget, "5", "the child's own window [delivery 3 .. enrolled 5]");
    assert.equal(decision.deliveryLevel, "3");
    assert.notEqual((planRow.targetStandard as any).lessonObjective, NEXT_UNIT);
    assert.doesNotMatch(String(body.lessonGoal?.goal ?? ""), new RegExp(NEXT_UNIT));
    assert.equal((planRow.instructionContract as any).curriculum.plannerTargetSource, "none");
    assert.equal(body.whyLesson, null, "no 'your class is working on <next term>' card");
  } finally {
    process.env.AIVO_FEATURE_HOLIDAY_PLANS = prior;
  }
});

async function activePlanForToday(objectiveText: string) {
  const d = (await import("@aivo/db")) as any;
  const today = todayInTimezone(PLAN_TZ);
  const [hplan] = await db
    .insert(d.holidayLearningPlans)
    .values({
      tenantId: ids.tenantId,
      learnerId: ids.learnerId,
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
  const [item] = await db
    .insert(d.holidayLearningPlanItems)
    .values({ planId: hplan.id, plannedDate: today, orderIndex: 0, subject: "math", activityType: "review", minutes: 15, adaptationPlan: { objectiveText }, status: "planned" })
    .returning();
  return { plan: hplan, item };
}

async function holidayStarts(planId: string, itemId: string) {
  const d = (await import("@aivo/db")) as any;
  const { eq, and } = await import("drizzle-orm");
  return db
    .select()
    .from(d.holidayLearningProgressEvents)
    .where(and(eq(d.holidayLearningProgressEvents.planId, planId), eq(d.holidayLearningProgressEvents.idempotencyKey, `holiday-start|${itemId}`)));
}

test("6. only a plain lesson launch takes today's item — intake, LMS, supplemental and homework launches never hijack it", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const ITEM = "Keep multiplication facts strong over break.";
  const { plan: hplan, item } = await activePlanForToday(ITEM);
  try {
    const launches: Array<[string, Record<string, unknown>]> = [
      ["intake objective", { objectiveGraphSkillId: "ccss-math.3.NF.A.1" }],
      ["LMS assignment", { lmsAssignmentId: "55555555-5555-4555-8555-555555555555" }],
      ["supplemental", { supplemental: true }],
      ["homework", { mode: "homework" }],
    ];
    for (const [label, payload] of launches) {
      const body = await prepare(breakContext(), payload);
      const { prov, planRow } = await persisted(body.sessionId);
      assert.equal(prov.holiday, undefined, `${label}: no holiday provenance`);
      assert.doesNotMatch(String(body.lessonGoal?.goal ?? ""), new RegExp(ITEM), `${label}: the item's goal is not draped`);
      if (label === "intake objective") {
        assert.equal((planRow.targetStandard as any).targetSkillId, "ccss-math.3.NF.A.1", "the child's own ask is taught");
      }
      assert.equal((await holidayStarts(hplan.id, item.id)).length, 0, `${label}: no holiday start written`);
    }
    const [still] = await db.select().from(d.holidayLearningPlanItems).where(eq(d.holidayLearningPlanItems.id, item.id));
    assert.equal(still.status, "planned", "the parent-approved item is untouched");

    // A plain launch still takes it (precedence 1).
    const plain = await prepare(breakContext());
    const { prov } = await persisted(plain.sessionId);
    assert.equal(prov.holiday?.itemId, item.id);
    assert.equal((await holidayStarts(hplan.id, item.id)).length, 1);
  } finally {
    await db.update(d.holidayLearningPlans).set({ status: "ENDED" }).where(eq(d.holidayLearningPlans.id, hplan.id));
  }
});

test("7. a skill-graph preview whose code matches no graph node never claims the class goal (prepare and GET)", { skip: SKIP }, async () => {
  // 4.OA.Z.9 matches no graph node anywhere (4.OA.A.1 did since the
  // 2026-11-06 promotion — the Wave-1 graph carries it, so the old fixture
  // code now binds legitimately; this test pins the UNMATCHED case).
  const TXT = "Interpret a multiplication equation as a comparison.";
  const ctx = breakContext({
    breakTarget: {
      objectives: [{ id: null, text: TXT, standardCodes: ["CCSS.Math.Content.4.OA.Z.9"], focusStandardCodes: ["4.OA.Z.9"], skillRefs: [], mappingStatus: null }],
      standards: ["CCSS.Math.Content.4.OA.Z.9"],
      focusStandardCodes: ["4.OA.Z.9"],
    },
    root: { objectives: [TXT], standards: ["CCSS.Math.Content.4.OA.Z.9"] },
  });
  const body = await prepare(ctx);
  const { decision, prov } = await persisted(body.sessionId);
  assert.equal(decision.gradeTarget, "4", "still a grade-4 preview");
  assert.equal(prov.objectiveBinding ?? null, null, "the unmatched code-only canonical is dropped (no binding)");
  assert.equal(body.whyLesson, null, "no 'your class is working on' card");
  assert.doesNotMatch(JSON.stringify(body.whyLesson ?? {}), new RegExp(TXT));
  const res = await app.inject({
    method: "GET",
    url: `/api/learning/lesson-shell/${body.sessionId}`,
    headers: { authorization: `Bearer ${ids.parentToken}` },
  });
  assert.equal(res.statusCode, 200, res.body.slice(0, 300));
  assert.equal(res.json().whyLesson ?? null, null, "the persisted read agrees");
});

test("8. 'today' for a plan without its own timezone is its calendar's date, then the learner's — never UTC", { skip: SKIP }, async () => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  // 12:00 UTC on 2027-01-04 is already 2027-01-05 in Kiritimati (UTC+14)
  // but still 2027-01-04 in Chicago.
  const now = new Date("2027-01-04T12:00:00Z");
  const FAR = "Pacific/Kiritimati";
  const [calendar] = await db
    .insert(d.schoolCalendars)
    .values({ tenantId: ids.tenantId, learnerId: ids.learnerId, scopeType: "LEARNER", scopeId: ids.learnerId, name: "far cal", timezone: FAR })
    .returning();
  const mk = async (calendarId: string | null) => {
    const [p] = await db
      .insert(d.holidayLearningPlans)
      .values({ tenantId: ids.tenantId, learnerId: ids.learnerId, calendarId, planVersion: 1, status: "ACTIVE", startDate: "2027-01-05", endDate: "2027-01-05", timezone: null, parentApprovedBy: ids.parentId, parentApprovedAt: new Date(), activatedAt: new Date() })
      .returning();
    const [i] = await db
      .insert(d.holidayLearningPlanItems)
      .values({ planId: p.id, plannedDate: "2027-01-05", orderIndex: 0, subject: "math", activityType: "review", minutes: 10, adaptationPlan: {}, status: "planned" })
      .returning();
    return { p, i };
  };
  const withCal = await mk(calendar.id);
  try {
    const found = await findTodaysHolidayItem(db, ids.learnerId, "math", { now });
    assert.equal(found?.itemId, withCal.i.id, "the plan's calendar timezone decides the date");
    assert.equal(found?.timezone, FAR);
  } finally {
    await db.update(d.holidayLearningPlans).set({ status: "ENDED" }).where(eq(d.holidayLearningPlans.id, withCal.p.id));
  }
  const noCal = await mk(null);
  try {
    assert.equal(await findTodaysHolidayItem(db, ids.learnerId, "math", { now }), null, "the Chicago fallback is still the 4th");
    const found = await findTodaysHolidayItem(db, ids.learnerId, "math", { now, timezone: FAR });
    assert.equal(found?.itemId, noCal.i.id, "the resolver's learner timezone comes before the Chicago fallback");
  } finally {
    await db.update(d.holidayLearningPlans).set({ status: "ENDED" }).where(eq(d.holidayLearningPlans.id, noCal.p.id));
  }
});

/** Every reader of the session's "Why this lesson" card after prepare. */
async function whyLessonReaders(sessionId: string) {
  const headers = { authorization: `Bearer ${ids.parentToken}` };
  const shell = await app.inject({ method: "GET", url: `/api/learning/lesson-shell/${sessionId}`, headers });
  assert.equal(shell.statusCode, 200, shell.body.slice(0, 300));
  const sessions = await app.inject({ method: "GET", url: `/api/learning/sessions/${sessionId}`, headers });
  assert.equal(sessions.statusCode, 200, sessions.body.slice(0, 300));
  // The session list returns the same learner copy for each row.
  const list = await app.inject({ method: "GET", url: `/api/learning/sessions?learnerId=${ids.learnerId}`, headers });
  assert.equal(list.statusCode, 200, list.body.slice(0, 300));
  const listed = (list.json() as any[]).find((r) => r.id === sessionId);
  assert.ok(listed, "the session is listed");
  return {
    shellGet: shell.json().whyLesson ?? null,
    sessionsGet: sessions.json().whyLesson ?? null,
    bodies: [
      ["Lesson Shell GET", shell.json()],
      ["sessions GET", sessions.json()],
      ["sessions list", listed],
    ] as Array<[string, any]>,
  };
}

/**
 * Port of the clients' legacy "Why this lesson?" chip sentence
 * (apps/mobile/src/lib/whyLessonChip.ts `pickWhyLessonSentence`, the
 * verbatim twin of apps/web WhyLessonChip.tsx) — what the child reads when
 * the card is null: classPlan = "Your class is working on {unit}, this
 * lesson helps you with it!".
 */
const CHIP_CLASS_PLAN_SOURCES: ReadonlySet<string> = new Set(["teacher_uploaded_plan", "school_curriculum", "district_curriculum"]);
function chipLearnerSafeUnit(unit: unknown): string | null {
  if (typeof unit !== "string") return null;
  const s = unit.trim();
  if (!s || s.length > 80) return null;
  if (s.includes("@")) return null;
  if (/\.(pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g)$/i.test(s)) return null;
  return s;
}
function pickWhyLessonSentence(session: {
  curriculumSource?: string | null;
  curriculumProvenance?: Record<string, unknown> | null;
}): { kind: "classPlan"; unit: string } | { kind: "standards"; grade: string } | { kind: "fallback" } {
  const source = session.curriculumSource ?? null;
  const prov = session.curriculumProvenance ?? null;
  const unit = chipLearnerSafeUnit(prov?.unit);
  if (source && CHIP_CLASS_PLAN_SOURCES.has(source) && unit) return { kind: "classPlan", unit };
  const grade = typeof prov?.gradeLevel === "string" && prov.gradeLevel.trim() ? prov.gradeLevel.trim() : null;
  if (source === "jurisdictional_curriculum" && grade) return { kind: "standards", grade };
  return { kind: "fallback" };
}

/** A learner GET body hands the child no class unit and no level gap. */
function assertLearnerCopy(label: string, body: any, opts: { chip: "fallback" | "classPlan" }) {
  const prov = body.curriculumProvenance as Record<string, any>;
  assert.ok(prov, `${label}: provenance present`);
  for (const key of ["breakTarget", "breakPreview"]) {
    const block = prov[key];
    if (!block) continue;
    for (const field of ["previewBand", "deliveryLevel", "enrolledGrade"]) {
      assert.equal(field in block, false, `${label}: ${key}.${field} reaches the child`);
    }
  }
  // No enrolled grade for the chip's "This matches what {grade} graders
  // learn" (IX03: on any day; a break-day lesson is a preview at its own band).
  for (const key of ["gradeLevel", "upcomingGradeLevel", "planGradeLevel"]) {
    assert.equal(key in prov, false, `${label}: ${key} reaches the child`);
  }
  // The binding travels in the prepare's learner shape only.
  if (prov.objectiveBinding) {
    assert.deepEqual(Object.keys(prov.objectiveBinding).sort(), ["classClaimAllowed", "state"], `${label}: binding internals reach the child`);
  }
  if (opts.chip === "fallback") {
    assert.equal("unit" in prov, false, `${label}: the next term's unit reaches the chip`);
    assert.deepEqual(pickWhyLessonSentence(body), { kind: "fallback" }, `${label}: the chip's plain line`);
  } else {
    assert.equal(pickWhyLessonSentence(body).kind, "classPlan", label);
  }
  assert.doesNotMatch(JSON.stringify(body.whyLesson ?? null), /grade \d|below|the AI\b/i, label);
}

test("9. the Why-this-lesson card withholds the class goal on a break day for every reader, whatever the binding", { skip: SKIP }, async () => {
  const objectiveId = randomUUID();
  const previewPins = { versionId: randomUUID(), unitId: randomUUID() };
  const objective = { id: objectiveId, text: NEXT_UNIT, standardCodes: ["4.NBT.B.4"], focusStandardCodes: ["4.NBT.B.4"], skillRefs: ["ccss-math.4.NBT.B.4"], mappingStatus: "confirmed" };
  const ctx = () => teacherSyllabusBreakContext([objective], ["ccss-math.4.NBT.B.4"], previewPins);

  // holidayPlans off: the persisted provenance still names the NEXT term's
  // unit under the class's source, with no objective binding — the
  // sessions GET used to render "Your class is working on Multi-digit
  // addition" from it. Withheld on every reader now (no degraded card).
  const prior = process.env.AIVO_FEATURE_HOLIDAY_PLANS;
  process.env.AIVO_FEATURE_HOLIDAY_PLANS = "false";
  try {
    const dark = await prepare(ctx());
    const { prov } = await persisted(dark.sessionId);
    assert.equal(prov.unit, "Multi-digit addition", "the next term's unit is on the persisted provenance");
    assert.ok(prov.breakTarget, "the break day is on the persisted provenance");
    assert.equal(prov.objectiveBinding ?? null, null);
    assert.equal(dark.whyLesson, null, "prepare");
    const readers = await whyLessonReaders(dark.sessionId);
    assert.equal(readers.shellGet, null, "Lesson Shell GET");
    assert.equal(readers.sessionsGet, null, "sessions GET");
    // With no card the clients render the legacy chip from the returned
    // provenance: it must not say "Your class is working on Multi-digit
    // addition", and no delivery-level-vs-grade field rides along.
    assert.equal(prov.breakTarget.deliveryLevel, "3", "the stored row keeps the adult fields");
    for (const [label, body] of readers.bodies) assertLearnerCopy(label, body, { chip: "fallback" });
  } finally {
    process.env.AIVO_FEATURE_HOLIDAY_PLANS = prior;
  }

  // A bound teacher_syllabus preview (the planner's classClaimAllowed): IX03
  // changed the BX08 pin, which let every reader name the class's next
  // unit. The class is on break, so no reader names it — no card, the
  // chip's plain line, and every learner verdict says no class claim.
  const bound = await prepare(ctx());
  const { prov } = await persisted(bound.sessionId);
  assert.equal(prov.objectiveBinding?.state, "bound");
  assert.equal(prov.objectiveBinding?.classClaimAllowed, true, "the adult record keeps the planner's verdict");
  assert.equal(bound.whyLesson, null, "prepare");
  assert.deepEqual(bound.objectiveBinding, { state: "bound", classClaimAllowed: false }, "prepare: no class claim on a break day");
  const readers = await whyLessonReaders(bound.sessionId);
  assert.equal(readers.shellGet, null, "Lesson Shell GET");
  assert.equal(readers.sessionsGet, null, "sessions GET");
  for (const [label, body] of readers.bodies) {
    assertLearnerCopy(label, body, { chip: "fallback" });
    assert.deepEqual(body.curriculumProvenance.objectiveBinding, bound.objectiveBinding, `${label}: the prepare's learner verdict`);
  }

  // A parent-approved holiday item on the same break day (today's open
  // item wins the plain launch): the persisted `unit` is still the next
  // term's, with no binding — every reader shows the holiday card alone,
  // never "Your class is working on Multi-digit addition".
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const today = todayInTimezone(PLAN_TZ);
  const [hplan] = await db
    .insert(d.holidayLearningPlans)
    .values({ tenantId: ids.tenantId, learnerId: ids.learnerId, planVersion: 1, status: "ACTIVE", startDate: today, endDate: today, timezone: PLAN_TZ, parentApprovedBy: ids.parentId, parentApprovedAt: new Date(), activatedAt: new Date() })
    .returning();
  await db
    .insert(d.holidayLearningPlanItems)
    .values({ planId: hplan.id, plannedDate: today, orderIndex: 0, subject: "math", activityType: "review", minutes: 10, adaptationPlan: { objectiveText: "Keep multiplication facts strong over break." }, status: "planned" });
  try {
    const item = await prepare(ctx());
    const { prov: itemProv } = await persisted(item.sessionId);
    assert.equal(itemProv.holiday?.planId, hplan.id, "today's item took the launch");
    assert.equal(itemProv.unit, "Multi-digit addition");
    assert.equal(itemProv.objectiveBinding ?? null, null);
    const itemReaders = await whyLessonReaders(item.sessionId);
    const holidayCard = { planDay: 1, planLength: 1, breakName: "School break", approvedByParent: true };
    for (const [label, card] of [["prepare", item.whyLesson], ["Lesson Shell GET", itemReaders.shellGet], ["sessions GET", itemReaders.sessionsGet]] as const) {
      assert.ok(card, `${label}: the holiday card renders`);
      assert.deepEqual(card.holidayContext, holidayCard, label);
      assert.equal(card.goal.unitTitle, null, `${label}: no class unit`);
      assert.equal(card.goal.objectiveText, null, `${label}: no class objective`);
      assert.equal(card.contextKind, undefined, `${label}: no class heading`);
      assert.equal(card.degraded, undefined, label);
      assert.equal(card.source, "holiday_plan", `${label}: "From your break plan", never "From your school's plan"`);
      assert.equal(card.goal.gradeBand, null, `${label}: no class grade`);
      assert.doesNotMatch(JSON.stringify(card), /Multi-digit addition/);
    }
    for (const [label, body] of itemReaders.bodies) assertLearnerCopy(label, body, { chip: "fallback" });
  } finally {
    await db.update(d.holidayLearningPlans).set({ status: "ENDED" }).where(eq(d.holidayLearningPlans.id, hplan.id));
  }

  // A ZIP/state-tier learner (jurisdictional_curriculum kept through the
  // break) on a skill-graph preview: no card, and the chip's standards line
  // ("This matches what 5 graders learn") would be false above a band-4
  // preview — the learner copy carries no grade, so the chip says its plain line.
  const base = breakContext();
  const stateTier = await prepare({
    ...base,
    curriculumSource: "jurisdictional_curriculum",
    curriculumSourceTier: "state",
    provenance: { ...(base.provenance as Record<string, unknown>), curriculumSource: "jurisdictional_curriculum", sourceTier: "state" },
  });
  const { session: stateRow } = await persisted(stateTier.sessionId);
  assert.equal(stateRow.curriculumSource, "jurisdictional_curriculum");
  assert.equal(stateTier.whyLesson, null, "prepare");
  const stateReaders = await whyLessonReaders(stateTier.sessionId);
  assert.equal(stateReaders.shellGet, null, "Lesson Shell GET");
  assert.equal(stateReaders.sessionsGet, null, "sessions GET");
  for (const [label, body] of stateReaders.bodies) assertLearnerCopy(label, body, { chip: "fallback" });
});

test("10. /holiday-today reads the learner's local day — plan, its calendar, the learner's, then Chicago — never UTC", { skip: SKIP }, async (t) => {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const LA = "America/Los_Angeles";
  const [calendar] = await db
    .insert(d.schoolCalendars)
    .values({ tenantId: ids.tenantId, learnerId: ids.learnerId, scopeType: "LEARNER", scopeId: ids.learnerId, name: "LA cal", timezone: LA })
    .returning();
  // A plan over the last three break days; Dec 21 is the last one.
  const [hplan] = await db
    .insert(d.holidayLearningPlans)
    .values({ tenantId: ids.tenantId, learnerId: ids.learnerId, planVersion: 1, status: "ACTIVE", startDate: "2026-12-19", endDate: "2026-12-21", timezone: LA, parentApprovedBy: ids.parentId, parentApprovedAt: new Date(), activatedAt: new Date() })
    .returning();
  const itemOn: Record<string, string> = {};
  for (const [i, day] of ["2026-12-19", "2026-12-20", "2026-12-21"].entries()) {
    const [item] = await db
      .insert(d.holidayLearningPlanItems)
      .values({ planId: hplan.id, plannedDate: day, orderIndex: 0, subject: "math", activityType: "review", minutes: 10, adaptationPlan: { objectiveText: `Day ${i + 1} practice.` }, status: "planned" })
      .returning();
    itemOn[day] = item.id;
  }
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-21T05:00:00Z") });
  try {
    // Tokens are signed on the mocked clock, so each "now" signs its own.
    const card = async () => {
      const token = await signJWT({ sub: ids.parentId, tenantId: ids.tenantId, role: "PARENT" });
      const res = await app.inject({ method: "GET", url: `/api/learning/learners/${ids.learnerId}/holiday-today`, headers: { authorization: `Bearer ${token}` } });
      assert.equal(res.statusCode, 200, res.body.slice(0, 300));
      const body = res.json();
      assert.equal(body.plan?.id, hplan.id);
      return { planDay: body.plan.planDay as number | null, today: (body.today as Array<{ id: string }>).map((i) => i.id) };
    };
    // 05:00Z is 21:00 on Dec 20 in Los Angeles; UTC is already Dec 21.
    assert.deepEqual(await card(), { planDay: 2, today: [itemOn["2026-12-20"]] }, "the plan's own timezone");
    // 09:00Z is 01:00 on Dec 21 in Los Angeles.
    t.mock.timers.setTime(new Date("2026-12-21T09:00:00Z").getTime());
    assert.deepEqual(await card(), { planDay: 3, today: [itemOn["2026-12-21"]] });

    // 07:00Z is 23:00 on Dec 20 in Los Angeles but 01:00 on Dec 21 in Chicago.
    t.mock.timers.setTime(new Date("2026-12-21T07:00:00Z").getTime());
    await db.update(d.holidayLearningPlans).set({ timezone: null, calendarId: calendar.id }).where(eq(d.holidayLearningPlans.id, hplan.id));
    assert.deepEqual(await card(), { planDay: 2, today: [itemOn["2026-12-20"]] }, "no plan timezone: its calendar's");
    await db.update(d.holidayLearningPlans).set({ calendarId: null }).where(eq(d.holidayLearningPlans.id, hplan.id));
    assert.deepEqual(await card(), { planDay: 3, today: [itemOn["2026-12-21"]] }, "nothing named: the America/Chicago fallback");
    await db.insert(d.holidayLearningPreferences).values({ tenantId: ids.tenantId, learnerId: ids.learnerId, parentId: ids.parentId, timezone: LA });
    assert.deepEqual(await card(), { planDay: 2, today: [itemOn["2026-12-20"]] }, "the learner's planning timezone comes before Chicago");
  } finally {
    t.mock.timers.reset();
    await db.update(d.holidayLearningPlans).set({ status: "ENDED" }).where(eq(d.holidayLearningPlans.id, hplan.id));
    await db.delete(d.holidayLearningPreferences).where(eq(d.holidayLearningPreferences.learnerId, ids.learnerId));
  }
});
