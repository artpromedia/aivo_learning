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
 *   GET  /api/learning/learners/:id/sessions/:id/adaptation-explanation
 *     (the lesson's "Why this lesson?" panel and chip, web and mobile)
 *   POST /api/learning/lesson-shell/:id/complete   GET /api/learning/lesson-shell/:id/summary
 *   GET  /api/learning/lesson-shell/summaries/:id  GET /api/learning/lesson-shell/tutors?learnerId=
 *   POST /api/learning/lesson-shell/intake (open topic)
 *   POST /api/learning/sessions refused by the quality gate (422)
 *
 * on a SCHOOL day (a bound class objective) and on a teacher-syllabus BREAK
 * day, beside a row in the general sessions route's shape (delivery_level,
 * brain_context_snapshot, quality_gate_result columns) and a general-route
 * row the quality gate refused (its gate log in session_data). A recursive
 * scan of each whole body finds:
 *   - no value under a level or grade key (the break blocks' level fields,
 *     gradeLevel / upcomingGradeLevel / planGradeLevel, targetGradeLevel,
 *     gradeTarget, targetGrade, target_grade, objectiveGradeBand, the
 *     reading demand / readability band) at any depth;
 *   - no selection internal (templateId, adaptation, qualityGateResult,
 *     qualityGateLog, brainContextSnapshot, selectionRationale,
 *     graphSkillIds, the explanation's adult copy and evidence refs);
 *   - no string that spells a level, in any case ("deliveryLevel=3",
 *     "grade-5", "Grade 5", "grade 3", "4th grade", a scene's seed label
 *     "Fractions · Grade 3"), and no generated-lesson cell id
 *     (`gen-…-g<band>-d<level>` IS the level), even after the shell's
 *     template id is rewritten to one;
 *   - on a scene lesson (nova.fractions-number-line.v1, the band interface
 *     the Stage labels "{pack} · {scene.skill}"), the scene's skill is the
 *     topic only — on the prepare, every read, the list and a resume, and
 *     also for a row stored with the content-pack seed's graded label;
 *   - no `whyLesson.goal.gradeBand`;
 *   - on the break day, no class claim: the prepare's and every copy's
 *     binding verdict is classClaimAllowed false, no card, no `unit`, even
 *     though the planner bound the class's own next-term objective.
 * The parent's reads of the same rows keep every level column, the full
 * explanation, the summary's template id and the hub's bands (adult
 * surfaces keep them), and the stored rows are never rewritten. The
 * session copy of the provenance is the learner copy for every caller
 * (BX08), so its grade fields are on the stored row only.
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
  "deliveryBand",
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
  "target_grade",
  "objectiveGradeBand",
  "readingDemand",
  "readabilityBand",
  "servedReadability",
]);
/** Selection internals that carry the level beside them (template cell, adaptation profile, gate window, brain snapshot). */
const INTERNAL_KEYS = new Set([
  "templateId",
  "adaptation",
  "qualityGateResult",
  "qualityGateLog",
  "brainContextSnapshot",
  "selectionRationale",
  "graphSkillIds",
  "adultExplanation",
  "evidenceRefs",
]);
/** A generated lesson's id names its cell (lesson-script-generator.ts templateId). */
const GENERATED_CELL_ID = /^gen-.+-g[^-]+-d[^-]+$/;
/**
 * A level spelled inside a string, in any case: the planner's evidence refs
 * ("deliveryLevel=3"), adult copy ("grade-5", "Grade 5", "grade 3", "4th
 * grade", "third-grade") and a scene's seed label ("Fractions · Grade 3",
 * "Phonics · K").
 */
const LEVEL_TEXT =
  /deliveryLevel=|enrolledGrade=|previewBand=|targetGrade=|readingDemand=|\bgrade[\s-]*\d|\d+(?:st|nd|rd|th)[\s-]*grade|\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)[\s-]*grade|·\s*K\b/i;
const CLASS_CLAIM = /your class|from your class|class goal|class topic/i;
/** A generated lesson's id for the break session's cell (grade target 4, delivery level 3). */
const GEN_ID = "gen-nova-ccss-math-4-nbt-b-4-g4-d3";

/**
 * Every level / internal key with a value, every generated cell id and every
 * level spelled in a string, anywhere in `body` — the authored lesson script's
 * prose (its `brainWhy`, `already`, prompts) included.
 */
function levelHits(body: unknown): string[] {
  const hits: string[] = [];
  const walk = (v: unknown, at: string): void => {
    if (typeof v === "string") {
      if (GENERATED_CELL_ID.test(v) || LEVEL_TEXT.test(v)) hits.push(`${at} = ${v.slice(0, 160)}`);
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
    .values({
      tenantId: tenant.id,
      userId: child.id,
      parentId: parent.id,
      name: "IX03 Learner",
      gradeLevel: "5",
      schoolingMode: "in_school",
      // The hub and topic intake read the learner row's alignment.
      curriculumAlignment: { grade_band: "5", delivery_levels: { math: "3" } },
    })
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
    for (const t of [d.adaptiveExplainabilityEvents, d.adaptiveLessonPlans, d.adaptiveNextActionDecisions, d.lessonSessionSummaries]) {
      await safe(() => db.delete(t).where(inArray(t.lessonSessionId, sessionIds)));
    }
    await safe(() => db.delete(d.lessonContent).where(inArray(d.lessonContent.sessionId, sessionIds)));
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
    [
      "GET /learners/:id/sessions/:id/adaptation-explanation",
      `/api/learning/learners/${ids.learnerId}/sessions/${sessionId}/adaptation-explanation`,
    ],
  ] as const) {
    const res = await inject("GET", url, ids.learnerToken);
    assert.equal(res.statusCode, 200, `${where}: ${res.body.slice(0, 300)}`);
    reads.push([where, res.json()]);
  }
  return reads;
}

/** The panel's explanation read: the learner register for the child, the full record for the parent. */
async function assertLearnerExplanation(sessionId: string, mine: any, expect: { adultGrade: string }) {
  assert.deepEqual(Object.keys(mine.explanation).sort(), [
    "confidence",
    "createdAt",
    "decisionId",
    "decisionType",
    "freshness",
    "learnerId",
    "learnerSafeExplanation",
    "reasonCodes",
    "sessionId",
    "uncertainty",
  ]);
  assert.ok(mine.explanation.learnerSafeExplanation.length > 0, "the panel's sentence travels");
  assert.deepEqual(Object.keys(mine.contentProvenance ?? {}).sort(), ["contentLocale", "contentSource", "contentVersion"]);
  const theirs = await inject("GET", `/api/learning/learners/${ids.learnerId}/sessions/${sessionId}/adaptation-explanation`, ids.parentToken);
  assert.equal(theirs.statusCode, 200, theirs.body.slice(0, 300));
  const record = theirs.json();
  assert.match(record.explanation.adultExplanation, new RegExp(expect.adultGrade), "the parent's copy keeps the grade");
  assert.ok(record.explanation.evidenceRefs.some((r: string) => r.includes("deliveryLevel=3")), JSON.stringify(record.explanation.evidenceRefs));
  assert.equal(record.contentProvenance.readingDemand, "3", "the parent's provenance keeps the reading demand");
  assert.equal(record.explanation.decisionId, mine.explanation.decisionId);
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
  // A level inside a string value, as the planner's evidence refs and adult copy spell it.
  assert.deepEqual(levelHits({ notes: ["system:breakTarget; previewBand=4; deliveryLevel=3"] }), [
    ".notes[0] = system:breakTarget; previewBand=4; deliveryLevel=3",
  ]);
  assert.deepEqual(levelHits({ s: "Lessons keep grade-5 goals" }), [".s = Lessons keep grade-5 goals"]);
  assert.deepEqual(levelHits({ s: "Target: Grade 5 standards." }), [".s = Target: Grade 5 standards."]);
  assert.deepEqual(levelHits({ s: "Today we're working on: add within 1000." }), []);
  // The authored lesson script's prose is text-scanned like every other string.
  assert.deepEqual(levelHits({ lesson: { already: ["Reading Grade 3 sentences"], steps: [{ brainWhy: "your Grade 3 path" }] } }), [
    ".lesson.already[0] = Reading Grade 3 sentences",
    ".lesson.steps[0].brainWhy = your Grade 3 path",
  ]);
  // In any case and spelling: a lower-case grade in a served brainWhy is still a grade.
  assert.deepEqual(levelHits({ brainWhy: "This is the exact skill on your grade 3 path this week." }), [
    ".brainWhy = This is the exact skill on your grade 3 path this week.",
  ]);
  assert.deepEqual(levelHits({ a: "your third-grade path", b: "a 4th grade skill", c: "deliverylevel=3" }), [
    ".a = your third-grade path",
    ".b = a 4th grade skill",
    ".c = deliverylevel=3",
  ]);
  // A scene's seed label names the grade the Stage would print to the child.
  assert.deepEqual(levelHits({ scene: { skill: "Fractions · Grade 3" } }), [".scene.skill = Fractions · Grade 3"]);
  assert.deepEqual(levelHits({ scene: { skill: "Phonics · K" } }), [".scene.skill = Phonics · K"]);
  assert.deepEqual(levelHits({ scene: { skill: "Fractions" }, a: "Upgrade 3 blocks", b: "Kind or try again?", c: "Rhythm & meter · 8 counts" }), []);
});

test("a general-route lesson the quality gate refused: the child's 422 and list row carry no gate log; the parent's row keeps it", { skip: SKIP }, async () => {
  // The readability gate's target grade is derived from the child's
  // delivery level (ai-svc quality_gate._gate_readability).
  const GATE_LOG = { passed: false, gates: [{ gate: "readability", passed: false, details: { target_grade: 3, measured_grade: 6.4 } }] };
  const ungated = process.env.AIVO_ALLOW_UNGATED_TUTORS;
  process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    if (url.includes("/curriculum-context")) return jsonResponse(schoolDayContext());
    if (url.includes("/api/brain/")) {
      return jsonResponse({
        approvalStatus: "approved",
        functioningLevelProfile: { level: "STANDARD" },
        curriculumAlignment: { grade_band: "5", delivery_levels: { math: "3" } },
      });
    }
    if (url.includes("/api/ai/generate")) {
      return jsonResponse({
        content: "Let's add multi-digit numbers. Line up the places, then add each column.",
        model: "aivo-educore",
        prompt_tokens: 1,
        completion_tokens: 1,
        quality_score: 0.2,
        quality_gate_passed: false,
        quality_gate_log: GATE_LOG,
      });
    }
    return jsonResponse({}, { status: 404 });
  }) as FetchFn;
  try {
    const res = await inject("POST", "/api/learning/sessions", ids.learnerToken, {
      learnerId: ids.learnerId,
      tutorSku: "ADDON_TUTOR_MATH",
      topic: "multi-digit addition",
    });
    assert.equal(res.statusCode, 422, res.body.slice(0, 400));
    assert.equal(res.json().error, "Content failed quality gate");
    assert.equal("qualityGateLog" in res.json(), false, "the child's refusal names no gate window");
    assertNoLevels("POST /sessions (422)", res.json());
  } finally {
    restoreFetch();
    if (ungated === undefined) delete process.env.AIVO_ALLOW_UNGATED_TUTORS;
    else process.env.AIVO_ALLOW_UNGATED_TUTORS = ungated;
  }
  const d = (await import("@aivo/db")) as any;
  const { and, eq } = await import("drizzle-orm");
  const [refused] = await db
    .select()
    .from(d.lessonSessions)
    .where(and(eq(d.lessonSessions.learnerId, ids.learnerId), eq(d.lessonSessions.status, "ABANDONED")));
  assert.ok(refused, "the refused run is an ABANDONED row");
  assert.deepEqual((refused.sessionData as any).qualityGateLog, GATE_LOG, "the row keeps the gate log");
  ids.refusedSessionId = refused.id;

  const mine = await inject("GET", `/api/learning/sessions?learnerId=${ids.learnerId}`, ids.learnerToken);
  assert.equal(mine.statusCode, 200, mine.body.slice(0, 300));
  assertNoLevels("GET /sessions (list, refused row)", mine.json());
  const myRow = (mine.json() as any[]).find((r) => r.id === refused.id);
  assert.deepEqual(myRow.sessionData, { error: "Content failed quality gate" });
  const theirs = await inject("GET", `/api/learning/sessions?learnerId=${ids.learnerId}`, ids.parentToken);
  const theirRow = (theirs.json() as any[]).find((r) => r.id === refused.id);
  assert.deepEqual(theirRow.sessionData.qualityGateLog, GATE_LOG, "the parent's row keeps the gate log");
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
  await assertLearnerExplanation(p.sessionId, reads[5]![1], { adultGrade: "Grade 5" });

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
  await assertLearnerExplanation(p.sessionId, reads[5]![1], { adultGrade: "Grade 4" });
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

test("completing the generated lesson: the child's completion and summary reads carry no template id; the parent's summary keeps it", { skip: SKIP }, async () => {
  assert.ok(ids.breakSessionId, "runs after the list test rewrote the template id");
  const done = await inject("POST", `/api/learning/lesson-shell/${ids.breakSessionId}/complete`, ids.learnerToken, {});
  assert.equal(done.statusCode, 200, done.body.slice(0, 300));
  assert.equal(done.json().status, "COMPLETED");
  assert.ok(done.json().summary?.lesson, "the completion carries its summary");
  assertNoLevels("POST /lesson-shell/:id/complete", done.json());
  for (const [where, url] of [
    ["GET /lesson-shell/:id/summary", `/api/learning/lesson-shell/${ids.breakSessionId}/summary`],
    ["GET /lesson-shell/summaries/:id", `/api/learning/lesson-shell/summaries/${ids.learnerId}`],
  ] as const) {
    const mine = await inject("GET", url, ids.learnerToken);
    assert.equal(mine.statusCode, 200, `${where}: ${mine.body.slice(0, 300)}`);
    assertNoLevels(`${where} (self)`, mine.json());
  }
  // Adults keep the provenance row (the parent session review's "template").
  const theirs = await inject("GET", `/api/learning/lesson-shell/${ids.breakSessionId}/summary`, ids.parentToken);
  assert.equal(theirs.statusCode, 200, theirs.body.slice(0, 300));
  assert.equal(theirs.json().summary.templateId, GEN_ID);
  const list = await inject("GET", `/api/learning/lesson-shell/summaries/${ids.learnerId}`, ids.parentToken);
  assert.equal((list.json() as any[]).find((r) => r.sessionId === ids.breakSessionId)?.summary?.templateId, GEN_ID);
  const d = (await import("@aivo/db")) as any;
  const { eq } = await import("drizzle-orm");
  const [stored] = await db.select().from(d.lessonSessionSummaries).where(eq(d.lessonSessionSummaries.lessonSessionId, ids.breakSessionId));
  assert.equal((stored.summary as any).templateId, GEN_ID, "the stored summary keeps its template id");
});

test("the hub's readiness and an open-topic intake carry no band to the child; the parent's keep the child's level", { skip: SKIP }, async () => {
  const url = `/api/learning/lesson-shell/tutors?learnerId=${ids.learnerId}`;
  const mine = await inject("GET", url, ids.learnerToken);
  assert.equal(mine.statusCode, 200, mine.body.slice(0, 300));
  assertNoLevels("GET /lesson-shell/tutors?learnerId (self)", mine.json());
  const myReadiness = mine.json().readiness as Record<string, { readiness: string; deliveryBand: string | null }>;
  assert.equal(Object.keys(myReadiness).length, 14, "the readiness map still travels");
  for (const [slug, entry] of Object.entries(myReadiness)) assert.equal(entry.deliveryBand, null, slug);
  const theirs = await inject("GET", url, ids.parentToken);
  assert.equal(theirs.json().readiness.nova.deliveryBand, "3", "the parent's hub keeps the child's math level");
  assert.equal(theirs.json().readiness.nova.readiness, myReadiness.nova!.readiness, "the same projection otherwise");

  const open = process.env.AIVO_OPEN_TOPIC_LESSONS;
  process.env.AIVO_OPEN_TOPIC_LESSONS = "true";
  try {
    const payload = { learnerId: ids.learnerId, text: "my cat" };
    const myIntake = await inject("POST", "/api/learning/lesson-shell/intake", ids.learnerToken, payload);
    assert.equal(myIntake.statusCode, 200, myIntake.body.slice(0, 300));
    assert.equal(myIntake.json().state, "open_topic", myIntake.body.slice(0, 300));
    assert.deepEqual(
      { gradeTarget: myIntake.json().openTopic.gradeTarget, deliveryLevel: myIntake.json().openTopic.deliveryLevel },
      { gradeTarget: null, deliveryLevel: null },
    );
    assertNoLevels("POST /lesson-shell/intake open_topic (self)", myIntake.json());
    const theirIntake = await inject("POST", "/api/learning/lesson-shell/intake", ids.parentToken, payload);
    assert.equal(theirIntake.json().openTopic.gradeTarget, "5", "the parent's reply keeps the enrolled grade");
    assert.equal(typeof theirIntake.json().openTopic.deliveryLevel, "string");
  } finally {
    if (open === undefined) delete process.env.AIVO_OPEN_TOPIC_LESSONS;
    else process.env.AIVO_OPEN_TOPIC_LESSONS = open;
  }
  // A resolved topic keeps `gradeTarget`: the SKILL's own band (frozen
  // non-null; the graph skill id and standard code name it too), not the
  // child's level — it is the topic the child asked for.
  const resolved = await inject("POST", "/api/learning/lesson-shell/intake", ids.learnerToken, {
    learnerId: ids.learnerId,
    text: "fractions on a number line",
  });
  assert.equal(resolved.json().state, "resolved", resolved.body.slice(0, 300));
  assert.ok(String(resolved.json().graphSkillId).includes(`.${resolved.json().gradeTarget}.`), resolved.body.slice(0, 300));
});

test("a scene lesson: the Stage's skill label reaches the child as its topic only — on the prepare, every read and the list, and for a row stored with the seed's graded label", { skip: SKIP }, async () => {
  // Steer band selection one lesson past the deep script (the 3-session
  // recency window) so the grade-5, level-3 child is served a band-interface
  // lesson whose content-pack seed labels its scene "Fractions · Grade 3" —
  // the label the web Stage prints as "{pack} · {scene.skill}".
  const d = (await import("@aivo/db")) as any;
  await db.insert(d.lessonSessions).values({
    tenantId: ids.tenantId,
    learnerId: ids.learnerId,
    tutorSku: "ADDON_TUTOR_MATH",
    subject: "Math",
    status: "COMPLETED",
    contentType: "LESSON",
    startedAt: new Date(Date.now() - 600_000),
    completedAt: new Date(),
    durationSeconds: 600,
    sessionData: { lessonShell: { templateId: "nova.comparing-fractions.v1", lesson: { skillCode: "seed" }, state: {} } },
  });
  const p = await prepareAsLearner(schoolDayContext());
  const row = await storedRow(p.sessionId);
  const shell = (row.sessionData as any).lessonShell;
  assert.equal(shell.templateId, "nova.fractions-number-line.v1", "the band-interface lesson was served");
  const sceneIndex = (shell.lesson.steps as any[]).findIndex((s) => s.scene);
  assert.ok(sceneIndex >= 0, "the served lesson has a scene step");
  assert.equal(shell.lesson.steps[sceneIndex].scene.sceneId, "band-fracline");
  assert.equal(p.lesson.steps[sceneIndex].scene.skill, "Fractions", "the Stage prints the topic, not the seed's grade");
  assertNoLevels("prepare (scene lesson)", p);
  const reads = await learnerReads(p.sessionId);
  for (const [where, body] of reads) assertNoLevels(`${where} (scene lesson)`, body);
  const listed = (reads[2]![1] as any[]).find((r) => r.id === p.sessionId);
  assert.equal(listed.sessionData.lessonShell.lesson.steps[sceneIndex].scene.skill, "Fractions", "the list's lesson carries the topic");

  // A row stored before the registry carried the learner label: the seed's own
  // graded label is in the store, and every wire exit still serves the topic.
  const { sql } = await import("drizzle-orm");
  const path = `{lessonShell,lesson,steps,${sceneIndex},scene,skill}`;
  await db.execute(sql`update lesson_sessions set session_data = jsonb_set(session_data, ${path}::text[], '"Fractions · Grade 3"'::jsonb) where id = ${p.sessionId}`);
  const stale = await storedRow(p.sessionId);
  assert.equal((stale.sessionData as any).lessonShell.lesson.steps[sceneIndex].scene.skill, "Fractions · Grade 3", "the stored row carries the seed label");
  const staleReads = await learnerReads(p.sessionId);
  for (const [where, body] of staleReads) assertNoLevels(`${where} (seed-labelled row)`, body);
  assert.equal(staleReads[0]![1].lesson.steps[sceneIndex].scene.skill, "Fractions");
  installBrainStub(() => schoolDayContext());
  try {
    const resumed = await inject("POST", "/api/learning/lesson-shell/prepare", ids.learnerToken, {
      learnerId: ids.learnerId,
      tutorSlug: "nova",
      resumeSessionId: p.sessionId,
    });
    assert.equal(resumed.statusCode, 200, resumed.body.slice(0, 300));
    assert.equal(resumed.json().status, "ready", JSON.stringify(resumed.json()).slice(0, 300));
    assert.equal(resumed.json().lesson.steps[sceneIndex].scene.skill, "Fractions");
    assertNoLevels("prepare (resumed seed-labelled row)", resumed.json());
  } finally {
    restoreFetch();
  }
  // The projection never rewrites the store.
  assert.equal(((await storedRow(p.sessionId)).sessionData as any).lessonShell.lesson.steps[sceneIndex].scene.skill, "Fractions · Grade 3");
});
