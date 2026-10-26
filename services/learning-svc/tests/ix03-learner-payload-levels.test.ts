/**
 * IX03 — no level internals on any read of a learner's OWN session (DB-backed).
 *
 * A grade-5 child whose math delivery level is 3, signed in with their own
 * learner token (relationship "self"), calls every learning-svc route the
 * learner client reads for its lessons:
 *
 *   POST /api/learning/lesson-shell/prepare        GET /api/learning/lesson-shell/:id
 *     (fresh, the resume offer, and a resumed lesson)
 *   GET  /api/learning/sessions/:id                GET /api/learning/sessions?learnerId= (list)
 *   GET  /api/learning/learners/:id/mission        GET /api/learning/learners/:id/holiday-today
 *
 * on a SCHOOL day (a bound class objective) and on a teacher-syllabus BREAK
 * day, beside a row in the general sessions route's shape (delivery_level,
 * brain_context_snapshot, quality_gate_result columns). A recursive scan of
 * each whole body finds:
 *   - no value under a level or grade key (the break blocks' level fields,
 *     gradeLevel / upcomingGradeLevel / planGradeLevel, targetGradeLevel,
 *     gradeTarget, targetGrade, objectiveGradeBand) at any depth;
 *   - no selection internal (templateId, adaptation, qualityGateResult,
 *     brainContextSnapshot, selectionRationale, graphSkillIds);
 *   - no generated-lesson cell id (`gen-…-g<band>-d<level>` IS the level),
 *     even after the shell's template id is rewritten to one;
 *   - no `whyLesson.goal.gradeBand`;
 *   - on the break day, no class claim: the prepare's and every copy's
 *     binding verdict is classClaimAllowed false, no card, no `unit`, even
 *     though the planner bound the class's own next-term objective.
 * The parent's list read of the same rows keeps every level column (adult
 * surfaces keep them), and the stored rows are never rewritten.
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
import { todayInTimezone } from "../src/services/holiday-target.js";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const RUN = randomUUID().slice(0, 8);
const TZ = "America/Chicago";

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

const UNIT = "Multi-digit addition";
const OBJECTIVE = "Fluently add and subtract multi-digit whole numbers.";
const OBJECTIVE_SKILL = "ccss-math.4.NBT.B.4";

/** Every name a level or grade travels under (contract B.9 + the planner's / quality gate's names). */
const LEVEL_KEYS = new Set([
  "previewBand",
  "deliveryLevel",
  "enrolledGrade",
  "capped",
  "basis",
  "gradeLevel",
  "upcomingGradeLevel",
  "planGradeLevel",
  "targetGradeLevel",
  "gradeTarget",
  "targetGrade",
  "objectiveGradeBand",
]);
/** Selection internals that carry the level beside them (template cell, adaptation profile, gate window, brain snapshot). */
const INTERNAL_KEYS = new Set([
  "templateId",
  "adaptation",
  "qualityGateResult",
  "brainContextSnapshot",
  "selectionRationale",
  "graphSkillIds",
]);
/** A generated lesson's id names its cell (lesson-script-generator.ts templateId). */
const GENERATED_CELL_ID = /^gen-.+-g[^-]+-d[^-]+$/;
const CLASS_CLAIM = /your class|from your class|class goal|class topic/i;

/** Every level / internal key with a value, and every generated cell id, anywhere in `body`. */
function levelHits(body: unknown): string[] {
  const hits: string[] = [];
  const walk = (v: unknown, at: string): void => {
    if (typeof v === "string") {
      if (GENERATED_CELL_ID.test(v)) hits.push(`${at} = ${v}`);
    } else if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, `${at}[${i}]`));
    } else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        const p = `${at}.${k}`;
        if ((LEVEL_KEYS.has(k) || INTERNAL_KEYS.has(k)) && x !== null && x !== undefined) {
          hits.push(`${p} = ${JSON.stringify(x).slice(0, 120)}`);
        }
        if (k === "whyLesson" && x && typeof x === "object" && (x as any).goal?.gradeBand != null) {
          hits.push(`${p}.goal.gradeBand = ${JSON.stringify((x as any).goal.gradeBand)}`);
        }
        walk(x, p);
      }
    }
  };
  walk(body, "");
  return hits;
}

function assertNoLevels(where: string, body: unknown): void {
  assert.deepEqual(levelHits(body), [], `${where}: a level, grade or selection internal reached the child`);
}

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions, lessonSessions } = dbmod as any;
  const [tenant] = await db.insert(tenants).values({ name: `IX03 levels ${RUN}`, type: "B2C_FAMILY" }).returning();
  const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "IX03 Parent", role: "PARENT", email: `ix03-lv-p-${RUN}@test.local` }).returning();
  const [child] = await db.insert(users).values({ tenantId: tenant.id, name: "IX03 Learner", role: "LEARNER", email: `ix03-lv-l-${RUN}@test.local` }).returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "IX03 Learner", gradeLevel: "5", schoolingMode: "in_school" })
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
  // A finished lesson in the general sessions route's shape: the level
  // columns and the resolver's grade fields are all on the stored row.
  const [legacy] = await db
    .insert(lessonSessions)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      tutorSku: "ADDON_TUTOR_MATH",
      subject: "Math",
      status: "COMPLETED",
      functioningLevel: "STANDARD",
      deliveryLevel: "3",
      brainContextSnapshot: { curriculumAlignment: { grade_band: "5", delivery_levels: { math: "3" } } },
      qualityGateResult: { passed: true, gradeTarget: "5", deliveryLevel: "3" },
      curriculumSource: "teacher_uploaded_plan",
      curriculumProvenance: {
        curriculumSource: "teacher_uploaded_plan",
        gradeLevel: "5",
        upcomingGradeLevel: "6",
        planGradeLevel: "5",
        unit: UNIT,
        objectiveBinding: { state: "bound", basis: "grounded_generation", classClaimAllowed: true, objectiveId: randomUUID() },
      },
      sessionData: { stagePlan: { beats: [] } },
      startedAt: new Date(Date.now() - 3 * 24 * 3600_000),
      completedAt: new Date(Date.now() - 3 * 24 * 3600_000 + 600_000),
    })
    .returning();
  Object.assign(ids, {
    tenantId: tenant.id,
    parentId: parent.id,
    learnerId: learner.id,
    legacySessionId: legacy.id,
    parentToken: await signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" }),
    learnerToken: await signJWT({ sub: child.id, tenantId: tenant.id, role: "LEARNER", learnerId: learner.id }),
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
  const plans = await db.select({ id: d.holidayLearningPlans.id }).from(d.holidayLearningPlans).where(eq(d.holidayLearningPlans.learnerId, ids.learnerId));
  const planIds = plans.map((r: any) => r.id);
  if (planIds.length) {
    await safe(() => db.delete(d.holidayLearningPlanItems).where(inArray(d.holidayLearningPlanItems.planId, planIds)));
    await safe(() => db.delete(d.holidayLearningPlans).where(inArray(d.holidayLearningPlans.id, planIds)));
  }
  await safe(() => closeDbFn(db));
});

function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

const objectiveId = randomUUID();
const pins = { versionId: randomUUID(), unitId: randomUUID(), assignmentId: randomUUID() };
const objectiveDetail = {
  id: objectiveId,
  text: OBJECTIVE,
  standardCodes: ["4.NBT.B.4"],
  focusStandardCodes: ["4.NBT.B.4"],
  skillRefs: [OBJECTIVE_SKILL],
  mappingStatus: "confirmed",
};

/** brain-svc's context on a school day: the teacher's published unit, this objective mapped and confirmed. */
function schoolDayContext(): Record<string, unknown> {
  return {
    learnerId: ids.learnerId,
    tenantId: ids.tenantId,
    timezone: TZ,
    subject: "math",
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "teacher_uploaded_plan",
    curriculumSourceTier: "teacher_plan",
    curriculumVersionId: pins.versionId,
    sourceStatus: "published",
    gradeLevel: "5",
    upcomingGradeLevel: "6",
    calendarState: "instruction",
    activeUnit: UNIT,
    activeUnitId: pins.unitId,
    standards: ["4.NBT.B.4"],
    objectives: [OBJECTIVE],
    objectiveDetails: [{ ...objectiveDetail, requirement: "required" }],
    resolutionState: "resolved",
    resolverVersion: "curriculum-resolver/2",
    resolutionHash: `sha256:${"d".repeat(64)}`,
    provenance: {
      schoolingMode: "in_school",
      deliveryMode: "school_sync",
      curriculumSource: "teacher_uploaded_plan",
      sourceTier: "teacher_plan",
      assignmentId: pins.assignmentId,
      gradeLevel: "5",
      upcomingGradeLevel: "6",
      planGradeLevel: "5",
      unit: UNIT,
      unitId: pins.unitId,
      objectiveIds: [objectiveId],
      curriculumVersionId: pins.versionId,
      effectiveDate: isoDay(0),
      degradationReason: null,
      breakTarget: null,
    },
    degradationReason: null,
    fallbackUsed: false,
  };
}

/** brain-svc's context on a winter-break day whose next term is the teacher's own syllabus (contract B.1 source 1). */
function teacherSyllabusBreakContext(): Record<string, unknown> {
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
    timezone: TZ,
    previewBand: "4",
    deliveryLevel: "3",
    enrolledGrade: "5",
    capped: false,
    basis: "delivery_level",
    nextTermSource: "teacher_syllabus",
    curriculumVersionId: pins.versionId,
    assignmentId: pins.assignmentId,
    unitId: pins.unitId,
    unitTitle: UNIT,
    objectives: [objectiveDetail],
    standards: ["4.NBT.B.4"],
    focusStandardCodes: ["4.NBT.B.4"],
    skillRefs: [OBJECTIVE_SKILL],
    reviewTopics: [],
    reviewStandards: [],
    summerBridgeOptIn: false,
  };
  const school = schoolDayContext();
  return {
    ...school,
    deliveryMode: "holiday_prep",
    calendarState: "holiday",
    calendar: { calendarId: breakTarget.calendarId, scopeType: "DISTRICT", timezone: TZ, breakCalendarIds: [breakTarget.calendarId] },
    breakTarget,
    provenance: {
      ...(school.provenance as Record<string, unknown>),
      deliveryMode: "holiday_prep",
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
  };
}

function inject(method: "GET" | "POST", url: string, token: string, payload?: Record<string, unknown>) {
  return app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload ? { payload } : {}) });
}

async function prepareAsLearner(context: Record<string, unknown>) {
  installBrainStub(() => context);
  try {
    const res = await inject("POST", "/api/learning/lesson-shell/prepare", ids.learnerToken, {
      learnerId: ids.learnerId,
      tutorSlug: "nova",
      startFresh: true,
    });
    assert.equal(res.statusCode, 200, res.body.slice(0, 400));
    const body = res.json();
    assert.equal(body.status, "ready", JSON.stringify(body).slice(0, 400));
    return body;
  } finally {
    restoreFetch();
  }
}

/** Every learner-side read after a prepare, with the learner's own token. */
async function learnerReads(sessionId: string) {
  const reads: Array<[string, any]> = [];
  for (const [where, url] of [
    ["GET /lesson-shell/:id", `/api/learning/lesson-shell/${sessionId}`],
    ["GET /sessions/:id", `/api/learning/sessions/${sessionId}`],
    ["GET /sessions (list)", `/api/learning/sessions?learnerId=${ids.learnerId}`],
    ["GET /learners/:id/mission", `/api/learning/learners/${ids.learnerId}/mission`],
    ["GET /learners/:id/holiday-today", `/api/learning/learners/${ids.learnerId}/holiday-today`],
  ] as const) {
    const res = await inject("GET", url, ids.learnerToken);
    assert.equal(res.statusCode, 200, `${where}: ${res.body.slice(0, 300)}`);
    reads.push([where, res.json()]);
  }
  return reads;
}

async function storedRow(sessionId: string) {
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(d.lessonSessions).where(eq(d.lessonSessions.id, sessionId));
  return row;
}

test("pure scan: it finds a level at any depth, a generated cell id, and a card's grade band", () => {
  assert.deepEqual(levelHits({ a: [{ b: { deliveryLevel: "3" } }] }), ['.a[0].b.deliveryLevel = "3"']);
  assert.deepEqual(levelHits({ lessonId: "gen-nova-ccss-math-4-nbt-b-4-g4-d3" }), [".lessonId = gen-nova-ccss-math-4-nbt-b-4-g4-d3"]);
  assert.deepEqual(levelHits({ whyLesson: { goal: { gradeBand: "4" } } }), ['.whyLesson.goal.gradeBand = "4"']);
  assert.deepEqual(levelHits({ templateId: "nova.comparing-fractions.v1", gradeLevel: null }), ['.templateId = "nova.comparing-fractions.v1"']);
  assert.deepEqual(levelHits({ whyLesson: { goal: { gradeBand: null } }, lessonId: "nova.comparing-fractions.v1" }), []);
});

test("school day: the prepare and every read of the child's own session carry no level, grade or selection internal", { skip: SKIP }, async () => {
  // Today's holiday item for ANOTHER subject, so /holiday-today has a body
  // and the math launch is not taken over by it.
  const d = (await import("@aivo/db")) as any;
  const today = todayInTimezone(TZ);
  const [hplan] = await db
    .insert(d.holidayLearningPlans)
    .values({ tenantId: ids.tenantId, learnerId: ids.learnerId, planVersion: 1, status: "ACTIVE", startDate: today, endDate: today, timezone: TZ, parentApprovedBy: ids.parentId, parentApprovedAt: new Date(), activatedAt: new Date() })
    .returning();
  await db
    .insert(d.holidayLearningPlanItems)
    .values({ planId: hplan.id, plannedDate: today, orderIndex: 0, subject: "reading", activityType: "review", minutes: 10, adaptationPlan: { objectiveText: "Read a short story." }, status: "planned" });

  const p = await prepareAsLearner(schoolDayContext());
  ids.schoolSessionId = p.sessionId;
  assertNoLevels("prepare (school day)", p);
  // The class claim is the server's own: bound or bridged to the class
  // objective on a school day, and the card names the class's unit.
  assert.ok(["bound", "bridge"].includes(p.objectiveBinding?.state), JSON.stringify(p.objectiveBinding));
  assert.equal(p.objectiveBinding.classClaimAllowed, true);
  assert.equal(p.whyLesson?.goal?.unitTitle, UNIT);
  assert.equal(p.whyLesson.goal.gradeBand, null, "the card carries no grade");

  const reads = await learnerReads(p.sessionId);
  for (const [where, body] of reads) assertNoLevels(`${where} (school day)`, body);
  const [, shellGet] = reads[0]!;
  const [, sessionGet] = reads[1]!;
  for (const body of [shellGet, sessionGet]) {
    assert.equal(body.whyLesson?.goal?.unitTitle, UNIT);
    assert.equal(body.curriculumProvenance.unit, UNIT, "the legacy chip may name the class's unit");
    assert.deepEqual(body.curriculumProvenance.objectiveBinding, p.objectiveBinding);
  }
  const holidayToday = reads[4]![1];
  assert.equal(holidayToday.today?.[0]?.subject, "reading", "holiday-today has a body to scan");

  // The stored rows keep every adult field.
  const row = await storedRow(p.sessionId);
  const prov = row.curriculumProvenance as Record<string, any>;
  assert.equal(prov.gradeLevel, "5");
  assert.equal(prov.upcomingGradeLevel, "6");
  assert.equal(prov.planGradeLevel, "5");
  const shell = (row.sessionData as any).lessonShell;
  assert.ok(shell.templateId, "the stored shell keeps its template id");
  assert.ok(shell.adaptation, "the stored shell keeps its adaptation profile");
  const legacy = await storedRow(ids.legacySessionId);
  assert.equal(legacy.deliveryLevel, "3");
});

test("break day: no level, and no class claim even though the planner bound the class's own next-term objective", { skip: SKIP }, async () => {
  const p = await prepareAsLearner(teacherSyllabusBreakContext());
  ids.breakSessionId = p.sessionId;
  assert.equal(p.curriculum.deliveryMode, "holiday_prep");
  assertNoLevels("prepare (break day)", p);
  // The adult record keeps the planner's verdict; the child gets none.
  const row = await storedRow(p.sessionId);
  const prov = row.curriculumProvenance as Record<string, any>;
  assert.ok(["bound", "bridge"].includes(prov.objectiveBinding?.state), JSON.stringify(prov.objectiveBinding));
  assert.equal(prov.objectiveBinding.classClaimAllowed, true, "adult record: the class's own published next unit");
  assert.equal(prov.breakTarget.previewBand, "4", "adult record keeps the level fields");
  assert.deepEqual(p.objectiveBinding, { state: prov.objectiveBinding.state, classClaimAllowed: false });
  assert.equal(p.whyLesson, null, "no card names next term's unit under 'Your class is working on'");
  assert.doesNotMatch(String(p.lessonGoal?.goal ?? ""), CLASS_CLAIM);

  const reads = await learnerReads(p.sessionId);
  for (const [where, body] of reads) assertNoLevels(`${where} (break day)`, body);
  const listed = (reads[2]![1] as any[]).find((r) => r.id === p.sessionId);
  assert.ok(listed, "the break session is in the child's list");
  for (const [where, body] of [["GET /lesson-shell/:id", reads[0]![1]], ["GET /sessions/:id", reads[1]![1]], ["GET /sessions (list)", listed]] as const) {
    const copy = body.curriculumProvenance;
    assert.equal(body.whyLesson ?? null, null, `${where}: no card`);
    assert.equal("unit" in copy, false, `${where}: the legacy chip gets no class unit`);
    assert.equal("objectiveText" in copy, false, where);
    assert.deepEqual(copy.objectiveBinding, p.objectiveBinding, `${where}: the prepare's learner verdict`);
    assert.equal(copy.breakPreview?.classClaimAllowed, false, `${where}: the preview's learner verdict`);
    assert.doesNotMatch(JSON.stringify({ whyLesson: body.whyLesson ?? null, copy }), CLASS_CLAIM, where);
  }
});

test("the child's list row drops the level columns and the shell's selection internals; the parent's keeps them", { skip: SKIP }, async () => {
  assert.ok(ids.breakSessionId, "runs after the break-day prepare");
  // A generated lesson's template id names its cell: put one on the newest
  // shell, parked past its first step so the mission offers to resume it,
  // and neither the mission nor the list may carry it.
  const GEN_ID = "gen-nova-ccss-math-4-nbt-b-4-g4-d3";
  const { sql } = await import("drizzle-orm");
  await db.execute(
    sql`update lesson_sessions set session_data = jsonb_set(jsonb_set(session_data, '{lessonShell,templateId}', ${JSON.stringify(GEN_ID)}::jsonb), '{lessonShell,state,stepIndex}', '1'::jsonb) where id = ${ids.breakSessionId}`,
  );

  const mine = await inject("GET", `/api/learning/sessions?learnerId=${ids.learnerId}`, ids.learnerToken);
  assert.equal(mine.statusCode, 200, mine.body.slice(0, 300));
  assertNoLevels("GET /sessions (list, self)", mine.json());
  const mineRows = mine.json() as any[];
  const shellRow = mineRows.find((r) => r.id === ids.breakSessionId);
  assert.deepEqual(Object.keys(shellRow.sessionData.lessonShell).sort(), ["entry", "lesson", "mode", "renderProfile", "state", "tutorSlug"]);
  assert.ok(Array.isArray(shellRow.sessionData.lessonShell.lesson.steps), "the lesson's client projection travels");
  const legacyRow = mineRows.find((r) => r.id === ids.legacySessionId);
  for (const column of ["deliveryLevel", "qualityGateResult", "brainContextSnapshot"]) assert.equal(column in legacyRow, false, column);

  const mission = await inject("GET", `/api/learning/learners/${ids.learnerId}/mission`, ids.learnerToken);
  assert.equal(mission.statusCode, 200, mission.body.slice(0, 300));
  assertNoLevels("GET /learners/:id/mission", mission.json());
  assert.equal(mission.json().mission.kind, "continue");
  assert.equal(mission.json().mission.resumeSessionId, ids.breakSessionId);
  assert.equal(mission.json().mission.lessonId, null, "a generated lesson's id is never the mission's lesson id");

  // The prepare's resume paths are learner reads of the same session too:
  // the offer, and the resumed lesson itself.
  installBrainStub(() => teacherSyllabusBreakContext());
  try {
    const offer = await inject("POST", "/api/learning/lesson-shell/prepare", ids.learnerToken, { learnerId: ids.learnerId, tutorSlug: "nova" });
    assert.equal(offer.statusCode, 200, offer.body.slice(0, 300));
    assert.equal(offer.json().status, "resume", JSON.stringify(offer.json()).slice(0, 300));
    assertNoLevels("prepare (resume offer)", offer.json());
    const resumed = await inject("POST", "/api/learning/lesson-shell/prepare", ids.learnerToken, {
      learnerId: ids.learnerId,
      tutorSlug: "nova",
      resumeSessionId: ids.breakSessionId,
    });
    assert.equal(resumed.statusCode, 200, resumed.body.slice(0, 300));
    assert.equal(resumed.json().status, "ready", JSON.stringify(resumed.json()).slice(0, 300));
    assert.equal(resumed.json().sessionId, ids.breakSessionId);
    assertNoLevels("prepare (resumed)", resumed.json());
  } finally {
    restoreFetch();
  }

  // Adult surfaces keep them: the parent's list row carries the columns and the full shell.
  const theirs = await inject("GET", `/api/learning/sessions?learnerId=${ids.learnerId}`, ids.parentToken);
  assert.equal(theirs.statusCode, 200, theirs.body.slice(0, 300));
  const parentRows = theirs.json() as any[];
  const parentLegacy = parentRows.find((r) => r.id === ids.legacySessionId);
  assert.equal(parentLegacy.deliveryLevel, "3");
  assert.equal(parentLegacy.qualityGateResult?.gradeTarget, "5");
  assert.equal(parentLegacy.brainContextSnapshot?.curriculumAlignment?.grade_band, "5");
  const parentShell = parentRows.find((r) => r.id === ids.breakSessionId).sessionData.lessonShell;
  assert.equal(parentShell.templateId, GEN_ID);
  assert.ok(parentShell.adaptation, "the adult row keeps the adaptation profile");
  // Answer keys stay server-side for every caller (A06).
  assert.ok(Array.isArray(parentShell.lesson.steps));
});
