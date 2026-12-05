/**
 * Adaptive Lesson Shell × canonical instructional target (syllabus-sync WS3)
 * — DB-backed integration tests.
 *
 * Proves against a real Postgres that the PRIMARY Lesson Shell:
 *   1. resolves the canonical instructional target (brain-svc resolver +
 *      focus overlay) BEFORE lesson selection, and persists the exact
 *      curriculum pins (version/unit/objectives/pacing/effective-date/mode)
 *      on its lesson_sessions row — the same columns the general sessions
 *      route persists (one decision plane, WS4);
 *   2. returns the server-assembled WhyLessonDescriptor with the class goal
 *      preserved and adaptations separated;
 *   3. records a typed degraded provenance (never silent blank) when the
 *      resolver is unreachable, and the response says so honestly.
 *
 * Skipped when DATABASE_URL is unset.
 */
process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";

process.env.AIVO_FEATURE_HOLIDAY_PLANS ??= "true";
process.env.AIVO_FEATURE_WHY_LESSON_PANEL ??= "true";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: any;
let db: any;
let closeDb: any;

type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

/** Stub ONLY http(s) service calls; everything else never reaches fetch. */
function installFetchStub(handler: (url: string) => Response | Error) {
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    const out = handler(url);
    if (out instanceof Error) throw out;
    return out;
  }) as FetchFn;
}
function restoreFetch() {
  globalThis.fetch = originalFetch;
}

before(async function (this: any) {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
});

after(async () => {
  restoreFetch();
  if (app) await app.close();
  if (closeDb) await closeDb();
});

async function seedFamily(): Promise<{ tenantId: string; learnerId: string; parentToken: string }> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `shellcur-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Curriculum Parent", email: `sc-p-${stamp}@test.local`, role: "PARENT" } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Maya", email: `sc-l-${stamp}@test.local`, role: "LEARNER" } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: t.id,
      userId: child.id,
      parentId: parent.id,
      name: "Maya",
      gradeLevel: "6",
      schoolingMode: "in_school",
    } as any)
    .returning();
  await db.insert(brainStates).values({
    tenantId: t.id,
    learnerId: learner.id,
    masteryLevels: { math: 0.62 },
    functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [],
    curriculumAlignment: { grade_band: "6" },
    approvalStatus: "approved",
    version: 1,
  } as any);
  await db.insert(learnerProfiles).values({
    learnerId: learner.id,
    tenantId: t.id,
    thetaPlacement: 0.1,
    subjectThetas: { math: 0.1 },
  } as any);
  await db.insert(subscriptions).values({
    tenantId: t.id,
    userId: parent.id,
    plan: "premium",
    stripeStatus: "active",
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
  } as any);
  const parentToken = await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" });
  return { tenantId: t.id, learnerId: learner.id, parentToken };
}

/** The resolver context the stub serves — a published grade-6 target
 *  (`standardCode`: the class objective's code; 6.RP.A.2 is not a graph
 *  frameworkRef, 6.RP.A.3 is). */
function resolvedContext(learnerId: string, tenantId: string, standardCode = "6.RP.A.2") {
  return {
    learnerId,
    tenantId,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "teacher_uploaded_plan",
    curriculumSourceId: "asg-e2e-1",
    curriculumVersionId: "22222222-2222-4222-8222-222222222222",
    sourceStatus: "published",
    sourceAuthority: "Ms. Rivera",
    gradeLevel: "6",
    activeUnit: "Ratios & unit rates",
    activeUnitId: "33333333-3333-4333-8333-333333333333",
    timezone: "America/Chicago",
    resolutionState: "resolved",
    resolverVersion: "curriculum-resolver/2",
    resolutionHash: `sha256:${"b".repeat(64)}`,
    standards: [standardCode],
    objectiveDetails: [
      {
        id: "44444444-4444-4444-8444-444444444444",
        text: "Use ratio reasoning to solve unit-rate problems.",
        requirement: "required",
        standardCodes: [standardCode],
        // BX06 (contract C): the objective's confirmed graph-skill mapping —
        // an UNMAPPED teacher objective never steers and the WhyLesson card
        // then makes no class claim (see bx06-syllabus-steering.test.ts).
        skillRefs: ["ccss-math.6.RP.A.3"],
        mappingStatus: "confirmed",
      },
    ],
    provenance: {
      schoolingMode: "in_school",
      deliveryMode: "school_sync",
      curriculumSource: "teacher_uploaded_plan",
      gradeLevel: "6",
      unit: "Ratios & unit rates",
      unitId: "33333333-3333-4333-8333-333333333333",
      objectiveIds: ["44444444-4444-4444-8444-444444444444"],
      curriculumVersionId: "22222222-2222-4222-8222-222222222222",
      assignmentId: "asg-e2e-1",
      pacingPlanId: "55555555-5555-4555-8555-555555555555",
      pacingWeekId: "66666666-6666-4666-8666-666666666666",
      effectiveDate: "2026-08-27",
      degradationReason: null,
    },
    degradationReason: null,
    fallbackUsed: false,
  };
}

async function prepare(fam: { learnerId: string; parentToken: string }) {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: { authorization: `Bearer ${fam.parentToken}` },
    payload: { learnerId: fam.learnerId, tutorSlug: "nova" },
  });
  return { status: res.statusCode, body: res.json() };
}

test("shell prepare persists the canonical curriculum pins and returns WhyLesson", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  installFetchStub((url) => {
    if (url.includes("/curriculum-context")) return jsonResponse(resolvedContext(fam.learnerId, fam.tenantId));
    if (url.includes("/instructional-focus")) return jsonResponse({}, { status: 404 });
    return jsonResponse({}, { status: 404 });
  });
  try {
    const { status, body } = await prepare(fam);
    assert.equal(status, 200);
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));

    // Persisted pins — the exact class-goal identity, on the SHELL's row.
    const { lessonSessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, body.sessionId));
    assert.ok(row);
    assert.equal(row.schoolingMode, "in_school");
    assert.equal(row.deliveryMode, "school_sync");
    assert.equal(row.curriculumSource, "teacher_uploaded_plan");
    assert.equal(row.curriculumVersionId, "22222222-2222-4222-8222-222222222222");
    assert.equal(row.curriculumUnitId, "33333333-3333-4333-8333-333333333333");
    assert.deepEqual(row.curriculumObjectiveIds, ["44444444-4444-4444-8444-444444444444"]);
    assert.equal(row.pacingPlanId, "55555555-5555-4555-8555-555555555555");
    assert.equal(row.pacingWeekId, "66666666-6666-4666-8666-666666666666");
    assert.equal(row.effectiveDate, "2026-08-27");
    // Brain + profile pins were already persisted pre-WS3 and must remain.
    assert.ok(row.brainStateId);
    assert.equal(row.brainApprovalStatus, "approved");

    // Server-assembled WhyLesson: class goal preserved, adaptation separate.
    assert.ok(body.whyLesson, "whyLesson missing from prepare response");
    assert.equal(body.whyLesson.goal.unitTitle, "Ratios & unit rates");
    assert.equal(body.whyLesson.goal.objectiveText, "Use ratio reasoning to solve unit-rate problems.");
    assert.equal(body.whyLesson.goalUnchanged, true);
    assert.equal(body.whyLesson.source, "teacher_uploaded_plan");
    assert.equal(body.curriculum.resolutionState, "resolved");
    assert.equal(body.curriculum.deliveryMode, "school_sync");

    // The shell session read serves the same persisted truth.
    const read = await app.inject({
      method: "GET",
      url: `/api/learning/lesson-shell/${body.sessionId}`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
    });
    assert.equal(read.statusCode, 200);
    const readBody = read.json();
    assert.equal(readBody.curriculumSource, "teacher_uploaded_plan");
    assert.equal(readBody.whyLesson.goal.unitTitle, "Ratios & unit rates");
  } finally {
    restoreFetch();
  }
});

test("resolver unreachable → typed degraded provenance, honest response, lesson still serves", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  installFetchStub((url) => {
    if (url.includes("/curriculum-context")) return new Error("ECONNREFUSED");
    return jsonResponse({}, { status: 404 });
  });
  try {
    const { status, body } = await prepare(fam);
    assert.equal(status, 200);
    assert.equal(body.status, "ready");
    const { lessonSessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, body.sessionId));
    assert.equal(row.deliveryMode, "degraded_fallback");
    assert.equal(row.curriculumSource, "grade_level_fallback");
    assert.equal(
      (row.curriculumProvenance as Record<string, unknown>).degradationReason,
      "resolver_unavailable",
    );
    // Honest, typed, retryable — never dressed as school sync.
    assert.equal(body.curriculum.resolutionState, "unavailable");
    assert.equal(body.curriculum.degradation.code, "resolver_unavailable");
    assert.equal(body.curriculum.degradation.retryable, true);
    // The descriptor never claims a goal it does not have.
    assert.ok(!body.whyLesson || body.whyLesson.goal.unitTitle === null);
  } finally {
    restoreFetch();
  }
});

test("approved external focus is persisted with provider provenance", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  installFetchStub((url) => {
    if (url.includes("/curriculum-context")) return jsonResponse(resolvedContext(fam.learnerId, fam.tenantId));
    if (url.includes("/instructional-focus")) {
      return jsonResponse({
        focusEnabled: true,
        entries: [
          {
            id: "queue-1",
            sourceType: "EXTERNAL_ASSIGNMENT",
            priority: 100,
            priorityReason: "DUE_SOON",
            state: "ACTIVE",
            dueAt: "2026-12-10T00:00:00Z",
            item: {
              id: "item-1",
              title: "Ratio tables — Practice set B",
              itemKind: "ASSIGNMENT",
              alternateUrl: "https://classroom.google.com/x",
            },
            provenance: {
              supplemental: false,
              provider: "google_classroom",
              externalCourseId: "course-9",
              reviewStatus: "APPROVED",
            },
          },
        ],
      });
    }
    return jsonResponse({}, { status: 404 });
  });
  try {
    const { status, body } = await prepare(fam);
    assert.equal(status, 200);
    assert.equal(body.status, "ready");
    const { lessonSessions } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, body.sessionId));
    const prov = row.curriculumProvenance as Record<string, any>;
    assert.ok(prov.externalFocus, "external focus provenance missing");
    assert.equal(prov.externalFocus.itemTitle, "Ratio tables — Practice set B");
    assert.equal(prov.externalFocus.provider, "google_classroom");
    assert.equal(prov.externalFocus.dueAt, "2026-12-10T00:00:00Z");
    assert.equal(prov.externalFocus.reviewStatus, "APPROVED");
    // The published class target stays pinned — focus prioritizes, never
    // replaces (invariant 6).
    assert.equal(row.curriculumVersionId, "22222222-2222-4222-8222-222222222222");
    // WhyLesson carries the provider-attributed assignment card.
    assert.ok(body.whyLesson.assignmentContext);
    assert.equal(body.whyLesson.assignmentContext.provider, "google_classroom");
  } finally {
    restoreFetch();
  }
});

test("CC11: approved classwork aligned to the unit's second objective pins that objective, not the unit's list", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const VERSION = "22222222-2222-4222-8222-222222222222";
  const UNIT = "33333333-3333-4333-8333-333333333333";
  const FIRST = "44444444-4444-4444-8444-444444444444";
  const ALIGNED = "77777777-7777-4777-8777-777777777777";
  const ctx = resolvedContext(fam.learnerId, fam.tenantId) as Record<string, any>;
  ctx.objectiveDetails = [
    ...ctx.objectiveDetails,
    {
      id: ALIGNED,
      text: "Make tables of equivalent ratios and compare them.",
      requirement: "required",
      standardCodes: ["6.RP.A.2"],
      skillRefs: ["ccss-math.6.RP.A.3"],
      mappingStatus: "confirmed",
    },
  ];
  ctx.provenance = { ...ctx.provenance, objectiveIds: [FIRST, ALIGNED] };
  installFetchStub((url) => {
    if (url.includes("/curriculum-context")) return jsonResponse(ctx);
    if (url.includes("/instructional-focus")) {
      return jsonResponse({
        focusEnabled: true,
        entries: [
          {
            id: "queue-cc11",
            sourceType: "EXTERNAL_ASSIGNMENT",
            priority: 100,
            priorityReason: "DUE_SOON",
            state: "ACTIVE",
            dueAt: "2026-12-10T00:00:00Z",
            item: { id: "item-cc11", title: "Ratio tables practice", itemKind: "ASSIGNMENT", alternateUrl: null },
            provenance: {
              supplemental: false,
              provider: "google_classroom",
              reviewStatus: "APPROVED",
              alignmentId: "align-cc11",
              curriculumVersionId: VERSION,
              unitId: UNIT,
              objectiveIds: [ALIGNED],
            },
          },
        ],
      });
    }
    return jsonResponse({}, { status: 404 });
  });
  try {
    const { status, body } = await prepare(fam);
    assert.equal(status, 200);
    assert.equal(body.status, "ready");
    const { lessonSessions, adaptiveLessonPlans } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, body.sessionId));
    const prov = row.curriculumProvenance as Record<string, any>;
    assert.equal(prov.externalFocus?.plannerConsumedExternalFocus, true, "the alignment formed the planner's target");
    // The lesson taught the aligned objective: the row names it alone, not
    // the resolver's whole-unit list [FIRST, ALIGNED].
    assert.equal(row.curriculumVersionId, VERSION);
    assert.equal(row.curriculumUnitId, UNIT);
    assert.deepEqual(row.curriculumObjectiveIds, [ALIGNED]);
    if (prov.objectiveBinding) assert.equal(prov.objectiveBinding.objectiveId, ALIGNED);
    // The instruction contract's id and text name the same objective.
    const [plan] = await db.select().from(adaptiveLessonPlans).where(eq(adaptiveLessonPlans.lessonSessionId, body.sessionId));
    const contract = plan?.instructionContract as Record<string, any> | null;
    assert.ok(contract, "instruction contract persisted");
    assert.equal(contract.curriculum.objectiveId, ALIGNED);
    assert.equal(contract.curriculum.unitId, UNIT);
    assert.equal(contract.curriculum.plannerTargetSource, "external_alignment");
  } finally {
    restoreFetch();
  }
});

test("holiday-plan item launches through the canonical shell and completes on session completion", { skip: SKIP }, async () => {
  // The class code off the graph (no binding) and on it (the walk matches a
  // class code, so the holiday canonical's binding reads `bound` — against
  // the ITEM's objective, not the class's): the card is the holiday card
  // alone either way. (6.RP.A.2 was the off-graph case until the 2026-11-06
  // promotion — the Wave-1 graph now carries it, so a code no graph carries
  // stands in.)
  for (const standardCode of ["6.RP.Z.9", "6.RP.A.3"]) await holidayLaunchCase(standardCode);
});

async function holidayLaunchCase(standardCode: string) {
  const fam = await seedFamily();
  const { holidayLearningPlans, holidayLearningPlanItems, schoolCalendars, schoolCalendarBreaks } =
    await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const today = new Date().toISOString().slice(0, 10);
  const [calendar] = await db
    .insert(schoolCalendars)
    .values({ tenantId: fam.tenantId, learnerId: fam.learnerId, scopeType: "LEARNER", scopeId: fam.learnerId, name: "cal", timezone: "America/Chicago" } as any)
    .returning();
  const [brk] = await db
    .insert(schoolCalendarBreaks)
    .values({ calendarId: calendar.id, kind: "holiday", name: "Winter break", startDate: today, endDate: today } as any)
    .returning();
  const [plan] = await db
    .insert(holidayLearningPlans)
    .values({
      tenantId: fam.tenantId,
      learnerId: fam.learnerId,
      calendarId: calendar.id,
      breakId: brk.id,
      planVersion: 1,
      status: "ACTIVE",
      startDate: today,
      endDate: today,
      timezone: "America/Chicago",
      parentApprovedBy: null,
      parentApprovedAt: new Date(),
      activatedAt: new Date(),
    } as any)
    .returning();
  const [item] = await db
    .insert(holidayLearningPlanItems)
    .values({
      planId: plan.id,
      plannedDate: today,
      orderIndex: 0,
      subject: "math",
      activityType: "review",
      minutes: 15,
      objectiveIds: [],
      standardCodes: [],
      adaptationPlan: { objectiveText: "Keep unit rates strong over break." },
      rationale: "Your class worked on this in the fall.",
      status: "planned",
    } as any)
    .returning();

  installFetchStub((url) => {
    if (url.includes("/curriculum-context")) return jsonResponse(resolvedContext(fam.learnerId, fam.tenantId, standardCode));
    return jsonResponse({}, { status: 404 });
  });
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { learnerId: fam.learnerId, tutorSlug: "nova", holidayPlanItemId: item.id },
    });
    const body = res.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 300));
    // The plan item's objective IS the immediate target (WS3 rule F), but it
    // is the parent's plan, not the class's. Copy rule (changed from the WS3
    // pin that showed it under "Your class is working on"): with no
    // objective binding that binds or bridges one of the CLASS's own
    // objectives, the card is the holiday card alone — no unit, no
    // objective, no class heading, no class grade — and its source line
    // reads "From your break plan".
    assert.deepEqual(body.whyLesson.holidayContext, { planDay: 1, planLength: 1, breakName: "School break", approvedByParent: true });
    assert.deepEqual(body.whyLesson.goal, { unitTitle: null, objectiveText: null, classLabel: null, gradeBand: null }, standardCode);
    assert.equal(body.whyLesson.contextKind, undefined);
    assert.equal(body.whyLesson.degraded, undefined);
    assert.equal(body.whyLesson.source, "holiday_plan");
    assert.doesNotMatch(JSON.stringify(body.whyLesson), /Ratios|unit rates strong/);
    // The prepare's learner verdict for the "from your class" chip agrees.
    assert.equal(body.objectiveBinding?.classClaimAllowed ?? false, false, standardCode);

    // Launch marked the item started (idempotent progress event).
    const [afterStart] = await db
      .select()
      .from(holidayLearningPlanItems)
      .where(eq(holidayLearningPlanItems.id, item.id));
    assert.equal(afterStart.status, "planned"); // start marks progress, not status
    const [row] = await db
      .select()
      .from((await import("@aivo/db")).lessonSessions)
      .where(eq((await import("@aivo/db")).lessonSessions.id, body.sessionId));
    const prov = row.curriculumProvenance as Record<string, any>;
    assert.equal(prov.holiday.itemId, item.id);
    assert.equal(prov.holiday.planId, plan.id);
    assert.equal(prov.holiday.objectiveText, "Keep unit rates strong over break.", "the item's objective rides the holiday leg");
    if (standardCode === "6.RP.Z.9") {
      assert.equal(prov.objectiveBinding ?? null, null);
    } else {
      // The case discriminates: a class-claiming verdict exists, but on the
      // item's objective (it names no class objective id).
      assert.equal(prov.objectiveBinding?.state, "bound", JSON.stringify(prov.objectiveBinding));
      assert.equal(prov.objectiveBinding?.classClaimAllowed, true);
      assert.equal(prov.objectiveBinding?.objectiveId ?? null, null);
    }
    // Both session reads build the same holiday card from the persisted leg,
    // and their provenance gives the legacy chip no class unit to name.
    for (const url of [`/api/learning/lesson-shell/${body.sessionId}`, `/api/learning/sessions/${body.sessionId}`]) {
      const read = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${fam.parentToken}` } });
      assert.equal(read.statusCode, 200, read.body.slice(0, 300));
      const readBody = read.json();
      // (Adaptation rows are the Lesson Shell's own read of the plan; the
      // sessions GET carries none — the goal and holiday legs are the card.)
      for (const key of ["goal", "holidayContext", "contextKind", "degraded", "source"]) {
        assert.deepEqual(readBody.whyLesson[key], body.whyLesson[key], `${url}: the prepare's ${key}`);
      }
      assert.equal(readBody.curriculumProvenance.unit, undefined, `${url}: no class unit for the chip`);
      assert.equal(readBody.curriculumProvenance.holiday.itemId, item.id);
      if (readBody.curriculumProvenance.objectiveBinding) {
        assert.deepEqual(Object.keys(readBody.curriculumProvenance.objectiveBinding).sort(), ["classClaimAllowed", "state"], `${url}: the learner shape only`);
        assert.equal(readBody.curriculumProvenance.objectiveBinding.classClaimAllowed, false, `${url}: no class claim`);
      }
    }

    // Completing the session commits the item completion BEFORE responding.
    const complete = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${body.sessionId}/complete`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: {},
    });
    assert.equal(complete.statusCode, 200, complete.body);
    assert.equal(complete.json().holiday?.committed, true);
    const [afterComplete] = await db
      .select()
      .from(holidayLearningPlanItems)
      .where(eq(holidayLearningPlanItems.id, item.id));
    assert.equal(afterComplete.status, "completed");
    assert.ok(afterComplete.completedAt);
  } finally {
    restoreFetch();
  }
}

test("a paused holiday plan refuses the launch with a typed reason", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const { holidayLearningPlans, holidayLearningPlanItems, schoolCalendars, schoolCalendarBreaks } =
    await import("@aivo/db");
  const today = new Date().toISOString().slice(0, 10);
  const [calendar] = await db
    .insert(schoolCalendars)
    .values({ tenantId: fam.tenantId, learnerId: fam.learnerId, scopeType: "LEARNER", scopeId: fam.learnerId, name: "cal", timezone: "America/Chicago" } as any)
    .returning();
  const [brk] = await db
    .insert(schoolCalendarBreaks)
    .values({ calendarId: calendar.id, kind: "holiday", name: "Break", startDate: today, endDate: today } as any)
    .returning();
  const [plan] = await db
    .insert(holidayLearningPlans)
    .values({
      tenantId: fam.tenantId, learnerId: fam.learnerId, calendarId: calendar.id, breakId: brk.id,
      planVersion: 1, status: "PAUSED", startDate: today, endDate: today, timezone: "America/Chicago",
    } as any)
    .returning();
  const [item] = await db
    .insert(holidayLearningPlanItems)
    .values({
      planId: plan.id, plannedDate: today, orderIndex: 0, subject: "math", activityType: "review",
      minutes: 10, objectiveIds: [], standardCodes: [], adaptationPlan: {}, status: "planned",
    } as any)
    .returning();
  installFetchStub(() => jsonResponse({}, { status: 404 }));
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { learnerId: fam.learnerId, tutorSlug: "nova", holidayPlanItemId: item.id },
    });
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, "holiday_plan_not_active");
  } finally {
    restoreFetch();
  }
});
