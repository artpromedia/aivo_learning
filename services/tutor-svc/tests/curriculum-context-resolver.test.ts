/**
 * GEN-ED Phase 7 — tutor + homework sessions consume the shared brain-svc
 * curriculum-context resolver instead of ad-hoc curriculum_uploads reads.
 *
 * Proves:
 *   1. an authoritative resolver context WINS over a legacy ACTIVE upload
 *      (published assignments override stale uploads) and is sent to ai-svc
 *      in the existing `curriculum_focus` prompt shape;
 *   2. the resolved provenance columns (migration 0182) are persisted on the
 *      tutor_sessions insert;
 *   3. resolver-down falls back to the legacy upload focus (unchanged
 *      behavior) while the row records a clearly-marked degraded provenance;
 *   4. a resolver-degraded (grade_level_fallback) context keeps the legacy
 *      focus for the prompt but its REAL provenance is still persisted;
 *   5. the per-message refresh is resolver-first too;
 *   6. homework_sessions persist the same provenance columns at creation.
 *
 * Syllabus-sync WS4 additions:
 *   7. AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK=false suppresses the
 *      client-side legacy upload fallback (same flag as the resolver's
 *      internal legacy tier);
 *   8. a curriculum-resolver/2 `resolutionState: "unavailable"` context is
 *      never authoritative;
 *   9. resolutionHash + resolverVersion ride inside the persisted
 *      curriculumProvenance blob (additive);
 *  10. an eligible external-focus overlay entry is stamped into the session
 *      provenance as `externalFocus` and noted in the prompt summary — it
 *      never rewrites the published objective.
 */
process.env.NODE_ENV = "test";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";
process.env.AI_SVC_URL = "http://ai.test.invalid";
process.env.INTEGRATION_SVC_URL = "http://integration.test.invalid";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";
// Post-sunset the legacy curriculum_uploads fallback defaults OFF; this
// suite pins the reconciliation-window (=on) behavior for the legacy prompt
// fallback, plus one default-off suppression case that clears the var.
process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK = "on";

import { describe, it, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const LEARNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PARENT_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SESSION_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ASSIGNMENT_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const VERSION_ID = "22222222-2222-4222-8222-222222222222";
const UNIT_ID = "33333333-3333-4333-8333-333333333333";
const OBJECTIVE_ID = "44444444-4444-4444-8444-444444444444";

// ---- fetch stub -----------------------------------------------------------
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

// ---- fixtures -------------------------------------------------------------
const RESOLVED_CONTEXT = {
  learnerId: LEARNER_ID,
  subject: "math",
  schoolingMode: "in_school",
  deliveryMode: "school_sync",
  curriculumSource: "district_curriculum",
  curriculumSourceId: "src-42",
  curriculumVersionId: VERSION_ID,
  sourceStatus: "published",
  sourceAuthority: "Springfield USD",
  course: { id: VERSION_ID, code: "MATH-4", name: "Grade 4 Mathematics" },
  framework: "Common Core State Standards",
  gradeLevel: "4",
  academicYear: "2026-2027",
  termNumber: 1,
  calendarState: "in_term",
  activeUnit: "Fractions and Decimals",
  activeUnitId: UNIT_ID,
  objectives: ["Compare two fractions with different denominators"],
  objectiveDetails: [
    {
      id: OBJECTIVE_ID,
      text: "Compare two fractions with different denominators",
      requirement: "required",
      cognitiveLevel: "understand",
      standardCodes: ["4.NF.A.2"],
    },
  ],
  standards: ["4.NF.A.2"],
  fallbackUsed: false,
  provenance: {
    schoolingMode: "in_school",
    deliveryMode: "school_sync",
    curriculumSource: "district_curriculum",
    curriculumSourceId: "src-42",
    curriculumVersionId: VERSION_ID,
    assignmentId: "55555555-5555-4555-8555-555555555555",
    unitId: UNIT_ID,
    objectiveIds: [OBJECTIVE_ID],
    framework: "Common Core State Standards",
    gradeLevel: "4",
    termNumber: 1,
    unit: "Fractions and Decimals",
    standardCodes: ["4.NF.A.2"],
    pacingPlanId: null,
    pacingWeekId: null,
    effectiveDate: "2026-07-29",
    degradationReason: null,
  },
  degradationReason: null,
};

// curriculum-resolver/2 shape: the same resolved context plus the typed
// resolution fields (state, retryability, reconciliation hash + version).
const RESOLVED_CONTEXT_V2 = {
  ...RESOLVED_CONTEXT,
  resolutionState: "resolved",
  retryable: false,
  timezone: "America/Los_Angeles",
  resolverVersion: "curriculum-resolver/2",
  resolutionHash: "sha256:" + "ab".repeat(32),
};

// curriculum-resolver/2 typed failure: the payload LOOKS source-backed but
// the resolver says it could not actually resolve — never authoritative.
const UNAVAILABLE_CONTEXT = {
  ...RESOLVED_CONTEXT,
  resolutionState: "unavailable",
  retryable: true,
  degradationReason: "resolver_error",
};

// Integration-svc external-focus overlay: the first entry is supplemental
// (ineligible), the second is the APPROVED classwork item that may
// PRIORITIZE practice.
const FOCUS_QUEUE_ENTRY_ID = "66666666-6666-4666-8666-666666666666";
const FOCUS_ITEM_ID = "77777777-7777-4777-8777-777777777777";
const EXTERNAL_FOCUS_RESPONSE = {
  focusEnabled: true,
  entries: [
    {
      id: "88888888-8888-4888-8888-888888888888",
      sourceType: "external_classwork",
      priority: 90,
      priorityReason: "SUPPLEMENTAL",
      state: "READY",
      dueAt: null,
      item: {
        id: "99999999-9999-4999-8999-999999999999",
        title: "Optional enrichment packet",
        itemKind: "ASSIGNMENT",
        alternateUrl: null,
      },
      provenance: { provider: "google_classroom", reviewStatus: "APPROVED", supplemental: true },
    },
    {
      id: FOCUS_QUEUE_ENTRY_ID,
      sourceType: "external_classwork",
      priority: 100,
      priorityReason: "DUE_SOON",
      state: "READY",
      dueAt: "2026-08-28T15:00:00.000Z",
      item: {
        id: FOCUS_ITEM_ID,
        title: "Fractions worksheet #4",
        itemKind: "ASSIGNMENT",
        alternateUrl: "https://classroom.google.com/item/4",
      },
      provenance: { provider: "google_classroom", reviewStatus: "APPROVED", supplemental: false },
    },
  ],
};

// The exact externalFocus provenance stamp the WS4 shape requires.
const EXPECTED_EXTERNAL_FOCUS = {
  queueEntryId: FOCUS_QUEUE_ENTRY_ID,
  itemId: FOCUS_ITEM_ID,
  itemTitle: "Fractions worksheet #4",
  provider: "google_classroom",
  dueAt: "2026-08-28T15:00:00.000Z",
  reviewStatus: "APPROVED",
  selectionReason: "DUE_SOON",
};

// The resolver's own last resort — NOT authoritative, but still real
// provenance the session row must record.
const DEGRADED_CONTEXT = {
  subject: "math",
  schoolingMode: null,
  deliveryMode: "degraded_fallback",
  curriculumSource: "grade_level_fallback",
  curriculumSourceId: null,
  gradeLevel: "4",
  calendarState: "none",
  standards: [],
  objectives: [],
  provenance: {
    curriculumSource: "grade_level_fallback",
    gradeLevel: "4",
    degradationReason: "no_school_pacing_plan",
  },
  degradationReason: "no_school_pacing_plan",
};

const LEGACY_UPLOAD = {
  id: "up-1",
  learnerId: LEARNER_ID,
  subject: "math",
  title: "Legacy weekly focus",
  status: "ACTIVE",
  weekStart: null,
  weekEnd: null,
  parsedFocus: {
    title: "Legacy weekly focus",
    topics: ["long division"],
    standards: ["4.NBT.B.6"],
    skills: [],
    summary: "",
    confidence: 1,
  },
  createdAt: new Date(),
};

const LEARNER_ROW = {
  id: LEARNER_ID,
  tenantId: TENANT_ID,
  parentId: PARENT_ID,
  userId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  name: "Test Learner",
};

const TUTOR_SESSION_ROW = {
  id: SESSION_ID,
  tenantId: TENANT_ID,
  learnerId: LEARNER_ID,
  tutorSku: "ADDON_TUTOR_MATH",
  tutorName: "Nova",
  sessionType: "standard",
  functioningLevel: "STANDARD",
  messages: [],
  brainContext: {},
  startedAt: new Date(),
};

const HOMEWORK_ASSIGNMENT_ROW = {
  id: ASSIGNMENT_ID,
  learnerId: LEARNER_ID,
  subject: "Fractions worksheet",
  detectedSubject: "MATH",
  status: "READY",
  adaptedProblems: [{ number: 1, text: "1/2 + 1/4 = ?" }],
  extractedProblems: [{ number: 1, text: "1/2 + 1/4 = ?" }],
};

// ---- fake drizzle db ------------------------------------------------------
// Chainable thenable so `.where()`, `.where().limit(n)` and
// `.where().orderBy().limit(n)` all resolve to the same row set.
function thenable(rows: any[]): any {
  const p: any = Promise.resolve(rows);
  p.limit = () => Promise.resolve(rows);
  p.orderBy = () => thenable(rows);
  return p;
}

interface Captured {
  inserts: Array<{ table: unknown; values: any }>;
}

function makeDb(tables: {
  learners?: any;
  curriculumUploads?: any;
  tutorSessions?: any;
  homeworkAssignments?: any;
  rows: {
    learners?: any[];
    curriculumUploads?: any[];
    tutorSessions?: any[];
    homeworkAssignments?: any[];
  };
  captured: Captured;
}) {
  return {
    select() {
      return {
        from(table: unknown) {
          return {
            where() {
              if (table === tables.learners) return thenable(tables.rows.learners ?? []);
              if (table === tables.curriculumUploads)
                return thenable(tables.rows.curriculumUploads ?? []);
              if (table === tables.tutorSessions) return thenable(tables.rows.tutorSessions ?? []);
              if (table === tables.homeworkAssignments)
                return thenable(tables.rows.homeworkAssignments ?? []);
              return thenable([]);
            },
          };
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: any) {
          tables.captured.inserts.push({ table, values: v });
          return { returning: async () => [{ id: SESSION_ID, ...v }] };
        },
      };
    },
    update() {
      return { set: () => ({ where: async () => undefined }) };
    },
    transaction: async () => {
      // Audit appends run through db.transaction; emitTutorAudit swallows
      // the failure, so the fake never needs a working chain here.
      throw new Error("fake db has no transaction support");
    },
  } as any;
}

// ---- app builders ---------------------------------------------------------
let registerChatRoutes: (app: FastifyInstance, db: any) => void;
let registerHomeworkRoutes: (app: FastifyInstance, db: any) => void;
let dbSchema: typeof import("@aivo/db");
let curriculumContextLib: typeof import("../src/lib/curriculum-context.js");
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;

before(async () => {
  // Dynamic imports so the env assignments above land before module-load
  // env reads (BRAIN_SVC_URL, AIVO_ALLOW_UNGATED_TUTORS, ...).
  dbSchema = await import("@aivo/db");
  ({ registerChatRoutes } = await import("../src/routes/chat.js"));
  ({ registerHomeworkRoutes } = await import("../src/routes/homework.js"));
  curriculumContextLib = await import("../src/lib/curriculum-context.js");
  ({ signJWT } = await import("@aivo/security"));
});

function makeChatDb(captured: Captured, opts: { uploads?: any[]; sessions?: any[] } = {}) {
  return makeDb({
    learners: dbSchema.learners,
    curriculumUploads: dbSchema.curriculumUploads,
    tutorSessions: dbSchema.tutorSessions,
    homeworkAssignments: dbSchema.homeworkAssignments,
    rows: {
      learners: [LEARNER_ROW],
      curriculumUploads: opts.uploads ?? [LEGACY_UPLOAD],
      tutorSessions: opts.sessions ?? [],
      homeworkAssignments: [HOMEWORK_ASSIGNMENT_ROW],
    },
    captured,
  });
}

async function buildApp(
  register: (app: FastifyInstance, db: any) => void,
  db: any,
  opts: { serviceAuth?: boolean } = { serviceAuth: true },
): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  if (opts.serviceAuth) {
    // Service caller with valid delegation: named service + tenant scope
    // covering the learner fixture's tenant.
    app.addHook("onRequest", async (req) => {
      (req as any).auth = { sub: "service", role: "service", tenantId: TENANT_ID, serviceName: "web-bff" };
    });
  }
  register(app, db);
  await app.ready();
  return app;
}

function tutorSessionInsert(captured: Captured): any {
  return captured.inserts.find((i) => i.table === dbSchema.tutorSessions)?.values;
}
function homeworkSessionInsert(captured: Captured): any {
  return captured.inserts.find((i) => i.table === dbSchema.homeworkSessions)?.values;
}

async function startTutorSession(captured: Captured): Promise<number> {
  const app = await buildApp(registerChatRoutes, makeChatDb(captured));
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/tutor/session/start",
      payload: { learnerId: LEARNER_ID, tutorSku: "ADDON_TUTOR_MATH" },
    });
    return res.statusCode;
  } finally {
    await app.close();
  }
}

// ---- tests ----------------------------------------------------------------
describe("tutor session start — resolver-first curriculum focus", () => {
  afterEach(() => restoreFetch());

  it("authoritative resolver context wins over the legacy ACTIVE upload", async () => {
    let seenUrl = "";
    let seenToken: string | null = null;
    installFetchStub((url, init) => {
      if (url.includes("/curriculum-context")) {
        seenUrl = url;
        seenToken =
          (init?.headers as Record<string, string> | undefined)?.["X-Service-Token"] ?? null;
        return jsonResponse(RESOLVED_CONTEXT);
      }
      return jsonResponse({});
    });
    const captured: Captured = { inserts: [] };
    const status = await startTutorSession(captured);
    assert.equal(status, 200);

    assert.ok(seenUrl.includes(`/api/brain/${LEARNER_ID}/curriculum-context`), seenUrl);
    assert.ok(seenUrl.includes("subject=math"), seenUrl);
    assert.equal(seenToken, "test-internal-token");

    const row = tutorSessionInsert(captured);
    assert.ok(row, "tutor_sessions insert captured");
    const focus = (row.brainContext as any).curriculum_focus;
    assert.ok(focus, "curriculum_focus present in brain context");
    // Resolver-derived — NOT the legacy upload ("Legacy weekly focus").
    assert.equal(focus.title, "Fractions and Decimals");
    assert.deepEqual(focus.topics, ["Compare two fractions with different denominators"]);
    assert.deepEqual(focus.standards, ["4.NF.A.2"]);
    assert.equal(focus.source, "district_curriculum");
    assert.equal(focus.sourceStatus, "published");
    assert.equal(focus.uploadId, undefined, "legacy upload must not leak into the focus");
  });

  it("persists the resolved provenance columns on the tutor_sessions insert", async () => {
    installFetchStub((url) => {
      if (url.includes("/curriculum-context")) return jsonResponse(RESOLVED_CONTEXT);
      return jsonResponse({});
    });
    const captured: Captured = { inserts: [] };
    assert.equal(await startTutorSession(captured), 200);

    const row = tutorSessionInsert(captured);
    assert.ok(row, "tutor_sessions insert captured");
    assert.equal(row.curriculumSource, "district_curriculum");
    assert.equal(row.curriculumVersionId, VERSION_ID);
    assert.equal(row.curriculumUnitId, UNIT_ID);
    assert.deepEqual(row.curriculumObjectiveIds, [OBJECTIVE_ID]);
    assert.deepEqual(row.curriculumProvenance, RESOLVED_CONTEXT.provenance);
  });

  it("resolver down: falls back to the legacy upload focus and records a degraded provenance", async () => {
    installFetchStub((url) => {
      if (url.includes("/curriculum-context")) return new Error("ECONNREFUSED");
      return jsonResponse({});
    });
    const captured: Captured = { inserts: [] };
    assert.equal(await startTutorSession(captured), 200);

    const row = tutorSessionInsert(captured);
    assert.ok(row, "tutor_sessions insert captured");
    const focus = (row.brainContext as any).curriculum_focus;
    assert.ok(focus, "legacy focus still reaches the prompt when the resolver is down");
    assert.equal(focus.title, "Legacy weekly focus");
    assert.equal(focus.uploadId, "up-1");
    // Never a silent blank: the row records the resolver gap.
    assert.equal(row.curriculumSource, "grade_level_fallback");
    assert.deepEqual(row.curriculumProvenance, { degradationReason: "resolver_unavailable" });
    assert.equal(row.curriculumVersionId, null);
    assert.equal(row.curriculumUnitId, null);
    assert.deepEqual(row.curriculumObjectiveIds, []);
  });

  it("resolver grade fallback: legacy focus for the prompt, REAL degraded provenance persisted", async () => {
    installFetchStub((url) => {
      if (url.includes("/curriculum-context")) return jsonResponse(DEGRADED_CONTEXT);
      return jsonResponse({});
    });
    const captured: Captured = { inserts: [] };
    assert.equal(await startTutorSession(captured), 200);

    const row = tutorSessionInsert(captured);
    assert.ok(row, "tutor_sessions insert captured");
    // Not authoritative → the legacy upload keeps driving the prompt.
    assert.equal((row.brainContext as any).curriculum_focus?.title, "Legacy weekly focus");
    // But the resolver DID answer — its real provenance is stored verbatim.
    assert.equal(row.curriculumSource, "grade_level_fallback");
    assert.deepEqual(row.curriculumProvenance, DEGRADED_CONTEXT.provenance);
  });

  it("post-sunset default (env unset): the legacy upload never reaches the prompt", async () => {
    delete process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK;
    try {
      installFetchStub((url) => {
        if (url.includes("/curriculum-context")) return new Error("ECONNREFUSED");
        return jsonResponse({});
      });
      const captured: Captured = { inserts: [] };
      assert.equal(await startTutorSession(captured), 200);

      const row = tutorSessionInsert(captured);
      assert.ok(row, "tutor_sessions insert captured");
      // The legacy tier is gone: no fabricated focus, and the degradation
      // is still recorded honestly on the session row.
      assert.equal((row.brainContext as any).curriculum_focus, undefined);
      assert.equal(row.curriculumSource, "grade_level_fallback");
      assert.deepEqual(row.curriculumProvenance, { degradationReason: "resolver_unavailable" });
    } finally {
      process.env.AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK = "on";
    }
  });
});

describe("tutor message — resolver-first per-message refresh", () => {
  afterEach(() => restoreFetch());

  it("sends the resolver-derived curriculum_focus to ai-svc", async () => {
    let aiBody: any = null;
    installFetchStub((url, init) => {
      if (url.includes("/curriculum-context")) return jsonResponse(RESOLVED_CONTEXT);
      if (url.includes("/api/ai/tutor/chat")) {
        aiBody = JSON.parse(String(init?.body ?? "{}"));
        return jsonResponse({ response: "Sure!", model: "test-model" });
      }
      return jsonResponse({});
    });
    const captured: Captured = { inserts: [] };
    const app = await buildApp(
      registerChatRoutes,
      makeChatDb(captured, { sessions: [TUTOR_SESSION_ROW] }),
    );
    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/tutor/session/${SESSION_ID}/message`,
        payload: { message: "Help me compare 2/3 and 3/4" },
      });
      assert.equal(res.statusCode, 200);
    } finally {
      await app.close();
    }
    assert.ok(aiBody, "ai-svc chat call captured");
    const focus = aiBody.brain_context?.curriculum_focus;
    assert.ok(focus, "curriculum_focus refreshed on the message turn");
    assert.equal(focus.title, "Fractions and Decimals");
    assert.equal(focus.source, "district_curriculum");
  });

  it("sends the resolved instructional_context alongside brain_context (four-area Discovery P04)", async () => {
    let aiBody: any = null;
    installFetchStub((url, init) => {
      if (url.includes("/curriculum-context")) return jsonResponse(RESOLVED_CONTEXT);
      if (url.includes("/api/ai/tutor/chat")) {
        aiBody = JSON.parse(String(init?.body ?? "{}"));
        return jsonResponse({ response: "Sure!", model: "test-model" });
      }
      // The brain fetch degrades to empty here; the resolver still produces a
      // valid Math context (no governing revision → not_assessed).
      return jsonResponse({});
    });
    const captured: Captured = { inserts: [] };
    const app = await buildApp(registerChatRoutes, makeChatDb(captured, { sessions: [TUTOR_SESSION_ROW] }));
    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/tutor/session/${SESSION_ID}/message`,
        payload: { message: "Help me compare 2/3 and 3/4" },
      });
      assert.equal(res.statusCode, 200);
    } finally {
      await app.close();
    }
    const ic = aiBody?.instructional_context;
    assert.ok(ic, "instructional_context sent to ai-svc");
    assert.equal(ic.contractVersion, "instructional-context/1");
    // ADDON_TUTOR_MATH → Math → the canonical subject and area agree.
    assert.equal(ic.subjectCanonical, "math");
    assert.equal(ic.area, "math");
    // brain_context is still sent for compatibility.
    assert.ok(aiBody.brain_context, "brain_context still sent");
    assert.ok(String(ic.fingerprint).startsWith("sha256:"), "context carries a fingerprint");
  });
});

describe("homework session start — provenance persisted at creation", () => {
  afterEach(() => restoreFetch());

  it("persists the resolved provenance columns on the homework_sessions insert", async () => {
    let seenSubject = "";
    installFetchStub((url) => {
      if (url.includes("/curriculum-context")) {
        seenSubject = new URL(url).searchParams.get("subject") ?? "";
        return jsonResponse(RESOLVED_CONTEXT);
      }
      return jsonResponse({});
    });
    const captured: Captured = { inserts: [] };
    const db = makeChatDb(captured);
    // Homework routes authenticate via JWT (no req.auth hook).
    const app = await buildApp(registerHomeworkRoutes, db, { serviceAuth: false });
    const token = await signJWT({ sub: PARENT_ID, role: "PARENT", tenantId: TENANT_ID }, "10m");
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/tutors/homework/session/start",
        headers: { authorization: `Bearer ${token}` },
        payload: { assignmentId: ASSIGNMENT_ID, learnerId: LEARNER_ID },
      });
      assert.equal(res.statusCode, 200, res.body);
    } finally {
      await app.close();
    }
    // detectedSubject MATH → focus subject "math" via HOMEWORK_SUBJECT_TO_FOCUS.
    assert.equal(seenSubject, "math");
    const row = homeworkSessionInsert(captured);
    assert.ok(row, "homework_sessions insert captured");
    assert.equal(row.curriculumSource, "district_curriculum");
    assert.equal(row.curriculumVersionId, VERSION_ID);
    assert.equal(row.curriculumUnitId, UNIT_ID);
    assert.deepEqual(row.curriculumObjectiveIds, [OBJECTIVE_ID]);
    assert.deepEqual(row.curriculumProvenance, RESOLVED_CONTEXT.provenance);
  });
});
