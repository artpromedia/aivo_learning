/**
 * GEN-ED Curriculum Alignment (Phase 7) — curriculum-grounded topic selection.
 *
 * Proves that creating a lesson run (POST /api/learning/sessions):
 *   1. lets the resolved published objective drive the lesson topic — a
 *      client-supplied topic is ignored on a curriculum-synced run,
 *   2. honours the explicit `supplemental` escape hatch: the client topic is
 *      used but the run drops the published-objective provenance it does not
 *      follow (no objective ids / unit / version claimed),
 *   3. persists curriculumVersionId / curriculumUnitId / curriculumObjectiveIds
 *      on the lesson_sessions insert, and
 *   4. keeps the legacy client-topic behavior unchanged when the resolver is
 *      down (degraded_fallback), and
 *   5. BX08 / D-28: names no class course on a skill-graph break day, and a
 *      teacher objective the learner's teacherAlignment switch turned off
 *      never steers, pins or binds the run (so it is never counted taught).
 */

process.env.NODE_ENV = "test";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";
process.env.AI_SVC_URL = "http://ai.test.invalid";
process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.LEARNING_SVC_FAIL_OPEN = "true";
// These suites exercise topic selection, not responsible-AI. An UNSET flag
// is guardrails ON since SEC-3 (fail closed when no verdict arrives — see
// sessions.degraded.test.ts), and this harness runs no evaluator, so the
// operator kill-switch is stated explicitly (the old implicit default).
process.env.AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS = "false";

import { describe, it, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

type FetchFn = typeof fetch;
const originalFetch: FetchFn = globalThis.fetch;

function installFetchStub(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response> | Error,
) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : (input?.url ?? String(input));
    const out = await handler(url, init);
    if (out instanceof Error) throw out;
    return out;
  }) as FetchFn;
}
function restoreFetch() {
  globalThis.fetch = originalFetch;
}
function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

const LEARNER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const TENANT_ID = "00000000-0000-0000-0000-000000000000";
const TUTOR_SKU = "ADDON_TUTOR_MATH";
const INTERNAL_HEADERS = {
  "x-internal-service": "learning-svc-test",
  "x-service-token": "test-internal-token",
  "content-type": "application/json",
} as const;

const VERSION_ID = "11111111-1111-1111-1111-111111111111";
const UNIT_ID = "22222222-2222-2222-2222-222222222222";
const OBJECTIVE_ID = "33333333-3333-3333-3333-333333333333";
const OBJECTIVE_TEXT = "Compare two fractions with different numerators and denominators";

// A curriculum-synced context: authoritative source backed by a PUBLISHED
// assignment, with the version's own unit/objective ids (resolver shape).
const SYNCED_CONTEXT = {
  learnerId: LEARNER_ID,
  subject: "math",
  schoolingMode: "in_school",
  deliveryMode: "school_sync",
  curriculumSource: "school_curriculum",
  curriculumSourceId: "school-9",
  curriculumVersionId: VERSION_ID,
  sourceStatus: "published",
  gradeLevel: "4",
  activeUnit: "Fractions & Decimals",
  activeUnitId: UNIT_ID,
  standards: ["4.NF.A.1", "4.NF.A.2"],
  objectives: [OBJECTIVE_TEXT],
  objectiveDetails: [
    {
      id: OBJECTIVE_ID,
      text: OBJECTIVE_TEXT,
      requirement: "required",
      cognitiveLevel: "understand",
      standardCodes: ["4.NF.A.1", "4.NF.A.2"],
    },
  ],
  course: { id: VERSION_ID, code: "MATH-4", name: "Grade 4 Mathematics" },
  fallbackUsed: false,
  provenance: {
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "school_curriculum",
    curriculumVersionId: VERSION_ID,
    assignmentId: "44444444-4444-4444-4444-444444444444",
    unitId: UNIT_ID,
    objectiveIds: [OBJECTIVE_ID],
    framework: "Common Core State Standards",
    gradeLevel: "4",
    termNumber: 1,
    unit: "Fractions & Decimals",
    standardCodes: ["4.NF.A.1", "4.NF.A.2"],
    pacingPlanId: "55555555-5555-5555-5555-555555555555",
    pacingWeekId: "66666666-6666-6666-6666-666666666666",
    effectiveDate: "2026-03-01",
    degradationReason: null,
  },
  degradationReason: null,
};

const AI_GENERATE_OK = {
  content: '{"title":"Comparing Fractions"}',
  model: "test-model",
  prompt_tokens: 10,
  completion_tokens: 20,
  quality_score: 0.95,
  quality_gate_passed: true,
  quality_gate_log: {},
};

type Captured = { rows: any[]; updates: any[] };

/** A `.where()` result that is awaitable as is and also takes `.limit()`. */
function rowsQuery(rows: unknown[]) {
  return Object.assign(Promise.resolve(rows), { limit: async () => rows });
}

/**
 * `alignment` answers the teacherAlignment reader's learner_settings read
 * (BX06 / D-28): a learner choice, no row (`undefined` → platform default
 * on), or a read that fails (`"throw"` → unreadable, counted as off).
 */
function makeDb(captured: Captured, opts: { alignment?: "on" | "off" | "throw" } = {}) {
  return {
    select(fields?: Record<string, unknown>) {
      if (fields && "alignmentPreferences" in fields) {
        if (opts.alignment === "throw") throw new Error("learner_settings unreadable");
        const rows = opts.alignment ? [{ alignmentPreferences: { teacherAlignment: opts.alignment } }] : [];
        return { from: () => ({ where: () => rowsQuery(rows) }) };
      }
      if (fields && "settings" in fields) {
        return { from: () => ({ where: () => rowsQuery([{ settings: {} }]) }) };
      }
      return { from: () => ({ where: () => rowsQuery([{ tenantId: TENANT_ID, gradeLevel: "4" }]) }) };
    },
    insert() {
      return {
        values(v: any) {
          const row = { id: "test-session-1", ...v };
          captured.rows.push(row);
          return { returning: async () => [row] };
        },
      };
    },
    update() {
      return {
        set(v: any) {
          captured.updates.push(v);
          return { where: async () => undefined };
        },
      };
    },
  } as any;
}

// The lesson_sessions insert is the one carrying provenance columns.
function sessionRow(captured: Captured): any {
  return captured.rows.find((r) => r && "deliveryMode" in r);
}
// The lesson_content insert is the one carrying a sessionId + topic.
function contentRow(captured: Captured): any {
  return captured.rows.find((r) => r && "sessionId" in r && "topic" in r);
}

let registerSessionRoutes: (app: FastifyInstance, db: any) => void;
let coverage: typeof import("../../services/objective-coverage.js");

before(async () => {
  ({ registerSessionRoutes } = await import("../sessions.js"));
  coverage = await import("../../services/objective-coverage.js");
});

async function buildApp(
  captured: Captured,
  opts: { alignment?: "on" | "off" | "throw" } = {},
): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerSessionRoutes(app, makeDb(captured, opts));
  await app.ready();
  return app;
}

/**
 * Stub brain-svc + ai-svc; records every /api/ai/generate request body.
 * `focus` answers integration-svc's Classroom Sync instructional-focus read
 * (absent → no overlay).
 */
function installSyncedStubs(aiBodies: any[], context: unknown = SYNCED_CONTEXT, focus?: unknown) {
  installFetchStub((url, init) => {
    if (url.includes("/curriculum-context")) {
      if (context instanceof Error) return context;
      return jsonResponse(context);
    }
    if (focus !== undefined && url.includes("/instructional-focus")) {
      return jsonResponse(focus);
    }
    if (url.includes("/api/ai/generate")) {
      aiBodies.push(JSON.parse(String(init?.body)));
      return jsonResponse(AI_GENERATE_OK);
    }
    if (url.includes("/api/brain/")) {
      return jsonResponse({ curriculumAlignment: { grade_band: "4" } });
    }
    return jsonResponse({});
  });
}

async function createSession(
  app: FastifyInstance,
  payload: Record<string, unknown>,
): Promise<{ statusCode: number; body: any }> {
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/sessions",
    headers: INTERNAL_HEADERS,
    payload: { learnerId: LEARNER_ID, tutorSku: TUTOR_SKU, ...payload },
  });
  return { statusCode: res.statusCode, body: res.json() };
}

describe("GEN-ED Phase 7 — curriculum-grounded topic selection", () => {
  afterEach(() => restoreFetch());

  it("the resolved objective drives the topic — a client topic is ignored on a curriculum-synced run", async () => {
    const aiBodies: any[] = [];
    installSyncedStubs(aiBodies);
    const captured: Captured = { rows: [], updates: [] };
    const app = await buildApp(captured);
    try {
      const { statusCode } = await createSession(app, { topic: "dinosaur battles" });
      assert.equal(statusCode, 200);
    } finally {
      await app.close();
    }
    assert.equal(aiBodies.length, 1);
    assert.equal(aiBodies[0].topic, OBJECTIVE_TEXT);
    // Curriculum grounding travels to ai-svc so the prompt can cite the
    // objective verbatim and the validated standard codes.
    const cc = aiBodies[0].curriculum_context;
    assert.ok(cc, "curriculum_context should be in the ai-svc request body");
    assert.equal(cc.curriculumSource, "school_curriculum");
    assert.equal(cc.sourceStatus, "published");
    assert.equal(cc.activeUnit, "Fractions & Decimals");
    assert.equal(cc.curriculumVersionId, VERSION_ID);
    assert.equal(cc.course, "Grade 4 Mathematics");
    assert.deepEqual(cc.standards, ["4.NF.A.1", "4.NF.A.2"]);
    assert.equal(cc.objectives[0].id, OBJECTIVE_ID);
    assert.equal(cc.objectives[0].text, OBJECTIVE_TEXT);
    // The stored lesson content is titled by the objective, not the client topic.
    assert.equal(contentRow(captured)?.topic, OBJECTIVE_TEXT);
    // Grounding check passed — no validation_failed stamp, objective ids kept.
    const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
    assert.ok(ready);
    assert.equal(ready.curriculumObjectiveIds, undefined);
    assert.equal(ready.sessionData.supplemental, undefined);
  });

  it("supplemental=true uses the client topic and does NOT claim the published objectives", async () => {
    const aiBodies: any[] = [];
    installSyncedStubs(aiBodies);
    const captured: Captured = { rows: [], updates: [] };
    const app = await buildApp(captured);
    try {
      const { statusCode } = await createSession(app, {
        topic: "dinosaur battles",
        supplemental: true,
      });
      assert.equal(statusCode, 200);
    } finally {
      await app.close();
    }
    assert.equal(aiBodies[0].topic, "dinosaur battles");
    // No published-objective grounding on an off-plan exploration lesson.
    assert.equal(aiBodies[0].curriculum_context, undefined);
    const row = sessionRow(captured);
    assert.ok(row, "a lesson_sessions row should have been inserted");
    assert.equal(row.curriculumVersionId, null);
    assert.equal(row.curriculumUnitId, null);
    assert.deepEqual(row.curriculumObjectiveIds, []);
    assert.equal(row.curriculumProvenance.supplementalTopic, true);
    // The rest of the resolved provenance is still recorded verbatim.
    assert.equal(row.curriculumSource, "school_curriculum");
    assert.equal(row.curriculumProvenance.unitId, UNIT_ID);
    // The run is marked supplemental on the stored session data.
    const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
    assert.equal(ready?.sessionData?.supplemental, true);
    assert.equal(contentRow(captured)?.topic, "dinosaur battles");
  });

  it("persists curriculumVersionId / curriculumUnitId / curriculumObjectiveIds on the insert", async () => {
    const aiBodies: any[] = [];
    installSyncedStubs(aiBodies);
    const captured: Captured = { rows: [], updates: [] };
    const app = await buildApp(captured);
    try {
      const { statusCode } = await createSession(app, {});
      assert.equal(statusCode, 200);
    } finally {
      await app.close();
    }
    const row = sessionRow(captured);
    assert.ok(row, "a lesson_sessions row should have been inserted");
    assert.equal(row.curriculumVersionId, VERSION_ID);
    assert.equal(row.curriculumUnitId, UNIT_ID);
    assert.deepEqual(row.curriculumObjectiveIds, [OBJECTIVE_ID]);
    // Provenance blob stays verbatim on a non-supplemental run.
    assert.deepEqual(row.curriculumProvenance, SYNCED_CONTEXT.provenance);
  });

  it("resolver-down path is unchanged: degraded_fallback provenance and the client topic wins", async () => {
    const aiBodies: any[] = [];
    installSyncedStubs(aiBodies, new Error("ECONNREFUSED"));
    const captured: Captured = { rows: [], updates: [] };
    const app = await buildApp(captured);
    try {
      const { statusCode } = await createSession(app, { topic: "fractions" });
      assert.equal(statusCode, 200);
    } finally {
      await app.close();
    }
    const row = sessionRow(captured);
    assert.ok(row, "a lesson_sessions row should still be inserted (fail-open)");
    assert.equal(row.deliveryMode, "degraded_fallback");
    assert.equal(row.curriculumSource, "grade_level_fallback");
    assert.equal(row.curriculumProvenance.degradationReason, "resolver_unavailable");
    assert.equal(row.curriculumVersionId, null);
    assert.equal(row.curriculumUnitId, null);
    assert.deepEqual(row.curriculumObjectiveIds, []);
    // Legacy behavior: the client topic (or default) drives generation, and no
    // curriculum grounding is fabricated for the prompt.
    assert.equal(aiBodies[0].topic, "fractions");
    assert.equal(aiBodies[0].curriculum_context, undefined);
  });

  it("copy rule: a grounded run records its bound verdict; the create response is the learner copy", async () => {
    const aiBodies: any[] = [];
    installSyncedStubs(aiBodies);
    const captured: Captured = { rows: [], updates: [] };
    const app = await buildApp(captured);
    let body: any;
    try {
      ({ body } = await createSession(app, {}));
    } finally {
      await app.close();
    }
    // The lesson verifiably targets the resolved class objective, so the row
    // records the verdict the "Your class is working on" copy needs.
    const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
    assert.deepEqual(ready?.curriculumProvenance?.objectiveBinding, {
      state: "bound",
      basis: "grounded_generation",
      reason: null,
      objectiveId: OBJECTIVE_ID,
      objectiveText: OBJECTIVE_TEXT,
      unitTitle: "Fractions & Decimals",
      sourceType: "school_curriculum",
      classClaimAllowed: true,
    });
    assert.equal(ready.curriculumProvenance.unit, "Fractions & Decimals", "the rest of the blob is kept");
    // The response is the learner copy: the class unit may be named, the
    // binding travels in its learner shape only.
    assert.equal(body.curriculumProvenance.unit, "Fractions & Decimals");
    assert.deepEqual(body.curriculumProvenance.objectiveBinding, { state: "bound", classClaimAllowed: true });
  });

  it("copy rule: a run without a verdict (supplemental) and a break-day preview run name no class goal in the create response", async () => {
    // Supplemental: the client topic, no verdict → no class unit for the chip.
    {
      const aiBodies: any[] = [];
      installSyncedStubs(aiBodies);
      const captured: Captured = { rows: [], updates: [] };
      const app = await buildApp(captured);
      let body: any;
      try {
        ({ body } = await createSession(app, { topic: "dinosaur battles", supplemental: true }));
      } finally {
        await app.close();
      }
      const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
      assert.equal(ready?.curriculumProvenance, undefined, "no verdict is written");
      assert.equal("unit" in body.curriculumProvenance, false);
      assert.equal(body.curriculumProvenance.supplementalTopic, true);
      restoreFetch();
    }
    // BX08: a break day whose next term is a skill-graph preview — the
    // resolver's objective is not the class's published syllabus, so the
    // verdict refuses the class claim, and the learner copy drops the unit,
    // the grade and every level field.
    const level = { previewBand: "4", deliveryLevel: "3", enrolledGrade: "5", capped: false, basis: "delivery_level" };
    const breakDay = {
      ...SYNCED_CONTEXT,
      breakTarget: { mode: "holiday_prep", nextTermSource: "skill_graph", ...level },
      provenance: { ...SYNCED_CONTEXT.provenance, breakTarget: { mode: "holiday_prep", nextTermSource: "skill_graph", ...level } },
    };
    const aiBodies: any[] = [];
    installSyncedStubs(aiBodies, breakDay);
    const captured: Captured = { rows: [], updates: [] };
    const app = await buildApp(captured);
    let body: any;
    try {
      ({ body } = await createSession(app, {}));
    } finally {
      await app.close();
    }
    const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
    assert.equal(ready?.curriculumProvenance?.objectiveBinding?.state, "bound");
    assert.equal(ready.curriculumProvenance.objectiveBinding.classClaimAllowed, false);
    const prov = body.curriculumProvenance;
    for (const key of ["unit", "gradeLevel"]) assert.equal(key in prov, false, key);
    for (const field of Object.keys(level)) assert.equal(field in prov.breakTarget, false, `breakTarget.${field}`);
    assert.equal(prov.breakTarget.mode, "holiday_prep");
    assert.deepEqual(prov.objectiveBinding, { state: "bound", classClaimAllowed: false });
    restoreFetch();

    // A break block the parser refuses (a summer bridge without the parent
    // opt-in) is still a break day: never class work.
    const unopted = {
      ...SYNCED_CONTEXT,
      breakTarget: { mode: "summer_bridge", nextTermSource: "teacher_syllabus", summerBridgeOptIn: false },
      provenance: { ...SYNCED_CONTEXT.provenance, breakTarget: { mode: "summer_bridge", nextTermSource: "teacher_syllabus" } },
    };
    installSyncedStubs([], unopted);
    const captured2: Captured = { rows: [], updates: [] };
    const app2 = await buildApp(captured2);
    try {
      ({ body } = await createSession(app2, {}));
    } finally {
      await app2.close();
    }
    const ready2 = captured2.updates.find((u) => u?.status === "CONTENT_READY");
    assert.equal(ready2?.curriculumProvenance?.objectiveBinding?.classClaimAllowed, false);
    assert.equal("unit" in body.curriculumProvenance, false);
  });

  it("falls back to the active unit as topic when the published unit has no objectives", async () => {
    const aiBodies: any[] = [];
    installSyncedStubs(aiBodies, {
      ...SYNCED_CONTEXT,
      objectives: [],
      objectiveDetails: [],
      provenance: { ...SYNCED_CONTEXT.provenance, objectiveIds: [] },
    });
    const captured: Captured = { rows: [], updates: [] };
    const app = await buildApp(captured);
    try {
      const { statusCode } = await createSession(app, { topic: "dinosaur battles" });
      assert.equal(statusCode, 200);
    } finally {
      await app.close();
    }
    assert.equal(aiBodies[0].topic, "Fractions & Decimals");
    const row = sessionRow(captured);
    assert.deepEqual(row.curriculumObjectiveIds, []);
    assert.equal(row.curriculumUnitId, UNIT_ID);
  });
});

// ---------------------------------------------------------------------------
// BX08 / D-28 — the class course on a break day, and the teacherAlignment
// switch on the sessions route.
// ---------------------------------------------------------------------------

const BREAK_LEVEL = { previewBand: "4", deliveryLevel: "3", enrolledGrade: "5", capped: false, basis: "delivery_level" };

/**
 * brain-svc's wire on a break day whose next term is a skill-graph preview
 * over the class's live assignment: catalogue content at the preview band —
 * `standards_catalogue`, no version / unit / objective ids — while `course`
 * is still the current assignment's.
 */
const SKILL_GRAPH_BREAK = {
  ...SYNCED_CONTEXT,
  deliveryMode: "holiday_prep",
  curriculumVersionId: null,
  sourceStatus: "standards_catalogue",
  activeUnit: null,
  activeUnitId: null,
  objectives: ["Add and subtract fractions with like denominators"],
  objectiveDetails: [],
  standards: ["4.NF.B.3"],
  course: { id: null, code: "MATH-4", name: "Grade 4 Mathematics" },
  breakTarget: { mode: "holiday_prep", nextTermSource: "skill_graph", ...BREAK_LEVEL },
  provenance: {
    ...SYNCED_CONTEXT.provenance,
    deliveryMode: "holiday_prep",
    curriculumVersionId: null,
    unitId: null,
    unit: null,
    objectiveIds: [],
    breakTarget: { mode: "holiday_prep", nextTermSource: "skill_graph", ...BREAK_LEVEL },
  },
};

/** A break day whose next term is the class's own published syllabus (stays `published`). */
const TEACHER_SYLLABUS_BREAK = {
  ...SYNCED_CONTEXT,
  deliveryMode: "holiday_prep",
  breakTarget: { mode: "holiday_prep", nextTermSource: "teacher_syllabus", ...BREAK_LEVEL },
  provenance: {
    ...SYNCED_CONTEXT.provenance,
    deliveryMode: "holiday_prep",
    breakTarget: { mode: "holiday_prep", nextTermSource: "teacher_syllabus", ...BREAK_LEVEL },
  },
};

/** The teacher's own published syllabus, its objective mapped (confirmed). */
const TEACHER_CONTEXT = {
  ...SYNCED_CONTEXT,
  curriculumSource: "teacher_uploaded_plan",
  curriculumSourceId: "teacher-7",
  objectiveDetails: [
    { ...SYNCED_CONTEXT.objectiveDetails[0], skillRefs: [{ graph: "ccss-math", skillId: "ccss-math.4.NF.A.2" }], mappingStatus: "confirmed" },
  ],
  provenance: { ...SYNCED_CONTEXT.provenance, curriculumSource: "teacher_uploaded_plan" },
};

const FOCUS_UNIT_ID = "77777777-7777-7777-7777-777777777777";
const FOCUS_OBJECTIVE_ID = "88888888-8888-8888-8888-888888888888";
const FOCUS_ITEM_TITLE = "Unit 3 Fractions Quiz (Ms Smith)";

/**
 * Classroom Sync (ADR 0016): one approved LMS item, aligned by the teacher
 * to the class's version but its OWN unit and objective (so a test can tell
 * the alignment's pins from the resolver's).
 */
const LMS_FOCUS = {
  focusEnabled: true,
  entries: [
    {
      id: "queue-entry-1",
      sourceType: "lms_assignment",
      priority: 1,
      priorityReason: "due_soon",
      state: "active",
      dueAt: null,
      item: { id: "item-1", title: FOCUS_ITEM_TITLE, itemKind: "assignment", alternateUrl: null },
      provenance: {
        provider: "google_classroom",
        curriculumVersionId: VERSION_ID,
        unitId: FOCUS_UNIT_ID,
        objectiveIds: [FOCUS_OBJECTIVE_ID],
        reviewStatus: "approved",
      },
    },
  ],
};

async function runWith(
  context: unknown,
  payload: Record<string, unknown> = {},
  opts: { alignment?: "on" | "off" | "throw"; focus?: unknown } = {},
): Promise<{ aiBodies: any[]; captured: Captured; statusCode: number; body: any }> {
  const aiBodies: any[] = [];
  installSyncedStubs(aiBodies, context, opts.focus);
  const captured: Captured = { rows: [], updates: [] };
  const app = await buildApp(captured, opts);
  try {
    const { statusCode, body } = await createSession(app, payload);
    return { aiBodies, captured, statusCode, body };
  } finally {
    await app.close();
    restoreFetch();
  }
}

/**
 * The cell the teacher's objective-coverage view (IX03, syllabus-unit
 * source) computes for this run once completed — from the PERSISTED row
 * only, exactly the columns its route reads.
 */
function coverageStateOf(captured: Captured): string {
  const row = sessionRow(captured);
  const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
  const prov = (ready?.curriculumProvenance ?? row.curriculumProvenance ?? {}) as Record<string, any>;
  const [objective] = coverage.syllabusUnitObjectives(
    [{ id: OBJECTIVE_ID, objectiveText: OBJECTIVE_TEXT, mappingStatus: "confirmed" }],
    false,
  );
  return coverage.coverageCell(
    [
      {
        learnerId: LEARNER_ID,
        subject: "math",
        status: "COMPLETED",
        deliveryLevel: row.deliveryLevel ?? null,
        weeklyPlanId: prov.weeklyPlan?.id ?? null,
        weeklyPlanObjectiveIndex: prov.weeklyPlan?.objectiveIndex ?? null,
        bindingState: prov.objectiveBinding?.state ?? null,
        bindingObjectiveId: prov.objectiveBinding?.objectiveId ?? null,
        curriculumObjectiveIds: ready?.curriculumObjectiveIds ?? row.curriculumObjectiveIds,
        at: new Date().toISOString(),
      },
    ],
    objective!,
    { source: "syllabus_unit", planId: null },
  ).state;
}

describe("BX08 / D-28 — break-day course and teacherAlignment on the sessions route", () => {
  afterEach(() => restoreFetch());

  it("a skill-graph break day names no class course (or unit) to generation", async () => {
    const { aiBodies, statusCode } = await runWith(SKILL_GRAPH_BREAK);
    assert.equal(statusCode, 200);
    const cc = aiBodies[0].curriculum_context;
    assert.ok(cc, "the catalogue grounding still travels");
    assert.equal(cc.sourceStatus, "standards_catalogue");
    assert.equal(cc.course, null, "the current assignment's course is not this preview's");
    assert.equal(cc.activeUnit, null);

    // A resolver that still carries the class's unit on a catalogue preview
    // does not leak it either — not to the prompt, not as the topic.
    const stale = await runWith(
      { ...SKILL_GRAPH_BREAK, activeUnit: "Fractions & Decimals", activeUnitId: UNIT_ID },
      { topic: "dinosaur battles" },
    );
    const staleCc = stale.aiBodies[0].curriculum_context;
    assert.equal(staleCc.course, null);
    assert.equal(staleCc.activeUnit, null);
    assert.equal(staleCc.activeUnitId, null);
    assert.equal(stale.aiBodies[0].topic, "dinosaur battles");
  });

  it("a skill-graph break preview is labelled catalogue content, never the class plan or `published`", async () => {
    // The live assignment is the teacher's plan; its preview is still the
    // jurisdiction's catalogue (breakTargetForPlanner's label).
    const teacher = await runWith({ ...SKILL_GRAPH_BREAK, curriculumSource: "teacher_uploaded_plan" });
    assert.equal(teacher.aiBodies[0].curriculum_context.curriculumSource, "jurisdictional_curriculum");
    assert.equal(teacher.aiBodies[0].curriculum_context.sourceStatus, "standards_catalogue");
    // The row keeps the resolver's own source; only the prompt label moves.
    assert.equal(sessionRow(teacher.captured).curriculumSource, "teacher_uploaded_plan");
    // An older resolver that still says `published` with no version pin is
    // remapped, as on the wire target (resolverSourceStatus).
    const legacy = await runWith({ ...SKILL_GRAPH_BREAK, sourceStatus: "published" });
    assert.equal(legacy.aiBodies[0].curriculum_context.sourceStatus, "standards_catalogue");
    assert.equal(legacy.aiBodies[0].curriculum_context.curriculumVersionId, null);
  });

  it("the course is kept on a teacher_syllabus break day and on a school day", async () => {
    for (const context of [TEACHER_SYLLABUS_BREAK, SYNCED_CONTEXT]) {
      const { aiBodies, captured } = await runWith(context);
      const cc = aiBodies[0].curriculum_context;
      assert.equal(cc.curriculumSource, "school_curriculum");
      assert.equal(cc.sourceStatus, "published");
      assert.equal(cc.course, "Grade 4 Mathematics");
      assert.equal(cc.activeUnit, "Fractions & Decimals");
      assert.equal(cc.activeUnitId, UNIT_ID);
      // The class's own published syllabus may claim the class.
      const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
      assert.equal(ready?.curriculumProvenance?.objectiveBinding?.classClaimAllowed, true);
    }
  });

  for (const [label, alignment, source] of [
    ["off (learner setting)", "off", "learner_setting"],
    ["unreadable (counts as off)", "throw", "unreadable"],
  ] as const) {
    it(`teacherAlignment ${label}: the teacher objective stays visible but never steers, pins or binds`, async () => {
      const { aiBodies, captured, statusCode, body } = await runWith(
        TEACHER_CONTEXT,
        { topic: "dinosaur battles" },
        { alignment },
      );
      assert.equal(statusCode, 200);
      // Not the topic, not the prompt grounding.
      assert.equal(aiBodies[0].topic, "dinosaur battles");
      assert.equal(aiBodies[0].curriculum_context, undefined);
      assert.equal(contentRow(captured)?.topic, "dinosaur battles");
      // No objective pinned; the teacher target recorded for adults.
      const row = sessionRow(captured);
      assert.deepEqual(row.curriculumObjectiveIds, []);
      assert.deepEqual(row.curriculumProvenance.teacherTarget, {
        visible: true,
        steering: false,
        reason: "teacher_alignment_off",
        source: "resolver",
        objectiveId: OBJECTIVE_ID,
        objectiveText: OBJECTIVE_TEXT,
        mappingStatus: "confirmed",
        skillRefs: [],
        teacherAlignment: "off",
        teacherAlignmentSource: source,
      });
      assert.equal(row.curriculumProvenance.supplementalTopic, undefined, "not a supplemental run");
      // No binding verdict at all — so none that claims the class goal.
      assert.equal("objectiveBinding" in row.curriculumProvenance, false);
      const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
      assert.ok(ready);
      assert.equal(ready.curriculumProvenance, undefined, "no verdict is written");
      // The learner copy names no class goal.
      assert.equal("unit" in body.curriculumProvenance, false);
      assert.equal(body.curriculumProvenance.objectiveBinding, undefined);
      assert.deepEqual(body.curriculumProvenance.teacherTarget, { steering: false });
      // The teacher's coverage view: practice, never taught.
      assert.equal(coverageStateOf(captured), "practice_only");
    });
  }

  it("teacherAlignment on (learner setting or platform default): the teacher objective steers, pins and binds as before", async () => {
    for (const alignment of ["on", undefined] as const) {
      const { aiBodies, captured, body } = await runWith(TEACHER_CONTEXT, { topic: "dinosaur battles" }, { alignment });
      assert.equal(aiBodies[0].topic, OBJECTIVE_TEXT);
      assert.equal(aiBodies[0].curriculum_context.objectives[0].id, OBJECTIVE_ID);
      const row = sessionRow(captured);
      assert.deepEqual(row.curriculumObjectiveIds, [OBJECTIVE_ID]);
      assert.equal(row.curriculumProvenance.teacherTarget, undefined);
      const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
      assert.deepEqual(ready?.curriculumProvenance?.objectiveBinding, {
        state: "bound",
        basis: "grounded_generation",
        reason: null,
        objectiveId: OBJECTIVE_ID,
        objectiveText: OBJECTIVE_TEXT,
        unitTitle: "Fractions & Decimals",
        sourceType: "teacher_uploaded_plan",
        classClaimAllowed: true,
      });
      assert.deepEqual(body.curriculumProvenance.objectiveBinding, { state: "bound", classClaimAllowed: true });
      assert.equal(coverageStateOf(captured), "taught");
    }
  });

  it("teacherAlignment governs teacher targets only: a school curriculum still binds with the switch off", async () => {
    const { captured } = await runWith(SYNCED_CONTEXT, {}, { alignment: "off" });
    const ready = captured.updates.find((u) => u?.status === "CONTENT_READY");
    assert.equal(ready?.curriculumProvenance?.objectiveBinding?.state, "bound");
    assert.equal(ready.curriculumProvenance.objectiveBinding.classClaimAllowed, true);
    assert.equal(ready.curriculumProvenance.teacherTarget, undefined);
  });

  it("Classroom Sync, teacherAlignment on: approved LMS classwork steers a teacher-plan school day (control)", async () => {
    const { aiBodies, captured } = await runWith(TEACHER_CONTEXT, { topic: "dinosaur battles" }, { alignment: "on", focus: LMS_FOCUS });
    assert.equal(aiBodies[0].topic, FOCUS_ITEM_TITLE);
    const row = sessionRow(captured);
    assert.equal(row.curriculumUnitId, FOCUS_UNIT_ID);
    assert.deepEqual(row.curriculumObjectiveIds, [FOCUS_OBJECTIVE_ID]);
    assert.equal(row.curriculumProvenance.externalFocus.queueEntryId, "queue-entry-1");
  });

  it("Classroom Sync, teacherAlignment off: classwork aligned to the teacher's plan does not steer either", async () => {
    const { aiBodies, captured } = await runWith(
      TEACHER_CONTEXT,
      { topic: "dinosaur battles" },
      { alignment: "off", focus: LMS_FOCUS },
    );
    // Not the item title, and no grounding.
    assert.equal(aiBodies[0].topic, "dinosaur battles");
    assert.equal(aiBodies[0].curriculum_context, undefined);
    assert.equal(contentRow(captured)?.topic, "dinosaur battles");
    // None of the alignment's pins; the resolver's own row columns, no objective.
    const row = sessionRow(captured);
    assert.equal(row.curriculumUnitId, UNIT_ID);
    assert.deepEqual(row.curriculumObjectiveIds, []);
    assert.equal("externalFocus" in row.curriculumProvenance, false);
    assert.equal(row.curriculumProvenance.teacherTarget.steering, false);
    assert.equal(row.curriculumProvenance.teacherTarget.source, "resolver");
    assert.equal("objectiveBinding" in row.curriculumProvenance, false);
    assert.equal(coverageStateOf(captured), "practice_only");
  });

  it("a break day never takes the LMS classwork overlay (the Lesson Shell's break rule)", async () => {
    for (const [context, topic, unitId, objectiveIds] of [
      [SKILL_GRAPH_BREAK, "Introduction to Mathematics", null, []],
      [TEACHER_SYLLABUS_BREAK, OBJECTIVE_TEXT, UNIT_ID, [OBJECTIVE_ID]],
    ] as const) {
      const { aiBodies, captured } = await runWith(context, {}, { alignment: "on", focus: LMS_FOCUS });
      // The break's own preview, never this term's classwork.
      assert.equal(aiBodies[0].topic, topic);
      assert.ok(aiBodies[0].curriculum_context, "the preview's grounding travels");
      const row = sessionRow(captured);
      assert.equal(row.curriculumUnitId, unitId);
      assert.deepEqual(row.curriculumObjectiveIds, objectiveIds);
      assert.equal("externalFocus" in row.curriculumProvenance, false);
    }
  });
});
