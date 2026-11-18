/**
 * Planning Assistant (WS4–6) — DB-backed session/orchestrator/tool tests.
 *
 * Proves against real Postgres: server-side flag gating (409, never a dark
 * client), role separation (teacher vs parent 403), cross-family isolation
 * (404 on a foreign learner — existence never leaks), session creation that
 * pins verified scope from rows (never client input), the bounded turn loop
 * against a STUBBED ai-svc (kind=action state transitions, tool roundtrips
 * with durable tool-run receipts, boundary re-validation of illegal action
 * kinds, client-event idempotency), typed MODEL_UNAVAILABLE degradation
 * that keeps the session + drafts alive, the registry's structural
 * refusals (prohibited ops, wrong workflow/state, invalid args, idempotent
 * replay), and the human apply step: a DRAFT proposal's typed changes
 * replay through the SAME tool transforms with staleness protection.
 *
 * ai-svc and brain-svc are stubbed at the fetch boundary only — every DB
 * behavior is real. Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

// Server-side flag gates (default off) — on for tests; individual tests
// flip them off to prove the gate.
process.env.AIVO_FEATURE_PLANNING_ASSISTANT ??= "true";
process.env.AIVO_FEATURE_SYLLABUS_ASSISTANT ??= "true";
process.env.AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT ??= "true";
process.env.AIVO_FEATURE_HOLIDAY_PLANS ??= "true";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;
const realFetch = globalThis.fetch;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerPlanningAssistantRoutes } = await import("../src/routes/planning-assistant.js");
  const { registerHolidayPlanRoutes } = await import("../src/routes/holiday-plans.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  // Holiday-plan routes ride along because parent draft-write tools
  // self-inject them — the assistant uses the same plane as the manual UI.
  await registerHolidayPlanRoutes(app);
  await registerPlanningAssistantRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
    globalThis.fetch = realFetch;
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/** Tenant + parent + grade-6 learner + a winter break on their calendar. */
async function parentWorld(db: any) {
  const { tenants, users, learners, schoolCalendars, schoolCalendarBreaks } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: uniq("pa"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Planning Parent", role: "PARENT", email: `${uniq("pp")}@test.local`, emailVerified: true } as any)
    .returning();
  const [kidUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Naya", role: "LEARNER", email: `${uniq("pk")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: kidUser.id,
      parentId: parent.id,
      name: "Naya",
      gradeLevel: "6",
      schoolingMode: "in_school",
    } as any)
    .returning();
  const today = new Date();
  const start = new Date(today.getTime() + 7 * 86400_000).toISOString().slice(0, 10);
  const end = new Date(today.getTime() + 18 * 86400_000).toISOString().slice(0, 10);
  const [calendar] = await db
    .insert(schoolCalendars)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      scopeType: "LEARNER",
      scopeId: learner.id,
      name: "AY calendar",
      academicYear: "2026-27",
      timezone: "America/Chicago",
    } as any)
    .returning();
  const [brk] = await db
    .insert(schoolCalendarBreaks)
    .values({ calendarId: calendar.id, kind: "holiday", name: "Winter break", startDate: start, endDate: end } as any)
    .returning();
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: parent.id, tenantId: tenant.id, role: "PARENT", email: parent.email })}`,
    "content-type": "application/json",
  };
  return { tenant, parent, learner, calendar, brk, headers, breakStart: start, breakEnd: end };
}

async function teacherWorld(db: any) {
  const { tenants, users } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: uniq("pat"), type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Ms. Plan", role: "TEACHER", email: `${uniq("pt")}@test.local` } as any)
    .returning();
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: teacher.id, tenantId: tenant.id, role: "TEACHER", email: teacher.email })}`,
    "content-type": "application/json",
  };
  return { tenant, teacher, headers };
}

/**
 * Stub the fetch boundary. `aiTurns` is consumed one reply per ai-svc turn
 * call (the last entry repeats); brain recommend/calendar get static
 * handlers. Everything else falls through to real fetch.
 */
function stubOutbound(opts: {
  aiTurns?: Array<{ status?: number; body?: unknown; reject?: boolean }>;
  recommend?: () => { status: number; body: unknown };
}) {
  const aiQueue = [...(opts.aiTurns ?? [])];
  const calls: string[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : (input?.url ?? input));
    calls.push(url);
    if (url.includes("/api/ai/planning-assistant/turn")) {
      const next = aiQueue.length > 1 ? aiQueue.shift()! : aiQueue[0];
      if (!next) throw new Error("ai stub: no reply configured");
      if (next.reject) throw new Error("ECONNREFUSED");
      return new Response(JSON.stringify(next.body ?? {}), {
        status: next.status ?? 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/holiday-plan/recommend") && opts.recommend) {
      const r = opts.recommend();
      return new Response(JSON.stringify(r.body), {
        status: r.status,
        headers: { "content-type": "application/json" },
      });
    }
    return realFetch(input, init);
  }) as typeof fetch;
  return { calls };
}

function aiAction(kind: string, extra: Record<string, unknown> = {}, display = "Here you go.") {
  return {
    status: 200,
    body: {
      schema_version: 1,
      kind: "action",
      action: { kind, ...extra },
      display_message: display,
      tool_calls: null,
      fallback_reason: null,
      usage: { prompt_tokens: 100, completion_tokens: 40 },
      serving: { mode: "self_hosted", model_id: "stub", degraded: false },
    },
  };
}

const PREFS = {
  availableDays: ["monday", "tuesday", "wednesday"],
  preferredTimes: ["morning"],
  maxMinutesPerDay: 20,
  restDays: ["thursday"],
  offlineDays: [],
  emphasizeSubjects: ["math"],
  excludeSubjects: [],
  focus: "review",
};

function activityDay(date: string, minutes = 15, over: Record<string, unknown> = {}) {
  return {
    date,
    kind: "activity",
    activities: [
      {
        subject: "math",
        activityType: "review",
        minutes,
        objectiveText: "Use ratio reasoning to solve unit-rate problems.",
        whySelected: "Your class worked on this in the fall.",
        adaptationExpected: "Short steps with pictures first.",
        optional: false,
        sourceRef: { kind: "unmastered_objective", label: "Ratios & unit rates" },
        ...over,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Gate + authorization
// ---------------------------------------------------------------------------

test("flag gate: disabled workflow flag returns 409 feature_disabled server-side", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await parentWorld(db);
  const prior = process.env.AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT;
  process.env.AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT = "false";
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
      headers: world.headers,
      payload: {},
    });
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().error, "feature_disabled");
    assert.equal(res.json().feature, "holidayLearningAssistant");
  } finally {
    process.env.AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT = prior;
  }
});

test("master kill: planningAssistant=false darkens BOTH workflows at once", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await parentWorld(db);
  const teacher = await teacherWorld(db);
  const prior = process.env.AIVO_FEATURE_PLANNING_ASSISTANT;
  process.env.AIVO_FEATURE_PLANNING_ASSISTANT = "false";
  try {
    const parentRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
      headers: world.headers,
      payload: {},
    });
    assert.equal(parentRes.statusCode, 409);
    const teacherRes = await app.inject({
      method: "POST",
      url: "/api/teacher/curriculum/assistant/sessions",
      headers: teacher.headers,
      payload: {},
    });
    assert.equal(teacherRes.statusCode, 409);
  } finally {
    process.env.AIVO_FEATURE_PLANNING_ASSISTANT = prior;
  }
});

test("auth: no token 401; wrong role 403; workflows never cross", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await parentWorld(db);
  const teacher = await teacherWorld(db);

  const anon = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    payload: {},
  });
  assert.equal(anon.statusCode, 401);

  // A TEACHER token on the parent workflow is refused (and vice versa) —
  // strict role separation, not shared "adult" access.
  const teacherOnParent = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: teacher.headers,
    payload: {},
  });
  assert.equal(teacherOnParent.statusCode, 403);

  const parentOnTeacher = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/assistant/sessions",
    headers: world.headers,
    payload: {},
  });
  assert.equal(parentOnTeacher.statusCode, 403);
});

test("cross-family isolation: a foreign learner's assistant is 404, never 403", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const worldA = await parentWorld(db);
  const worldB = await parentWorld(db);

  const res = await app.inject({
    method: "POST",
    url: `/api/family/learners/${worldA.learner.id}/holiday-assistant/sessions`,
    headers: worldB.headers,
    payload: {},
  });
  assert.equal(res.statusCode, 404, "existence must not leak cross-family");

  // Session ids are owner-scoped too: create as A, read as B → 404.
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${worldA.learner.id}/holiday-assistant/sessions`,
    headers: worldA.headers,
    payload: {},
  });
  assert.equal(created.statusCode, 201, created.body);
  const sessionId = created.json().id;
  const foreignRead = await app.inject({
    method: "GET",
    url: `/api/family/learners/${worldB.learner.id}/holiday-assistant/sessions/${sessionId}`,
    headers: worldB.headers,
  });
  assert.equal(foreignRead.statusCode, 404);
});

// ---------------------------------------------------------------------------
// Session creation pins verified scope
// ---------------------------------------------------------------------------

test("parent session pins learner + verified grade from the ROW, not the client", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { planningAssistantSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await parentWorld(db);

  const res = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    // A hostile client cannot smuggle scope — unknown keys are ignored.
    payload: { gradeLevel: "12", learnerId: "someone-else", locale: "en" },
  });
  assert.equal(res.statusCode, 201, res.body);
  const wire = res.json();
  assert.equal(wire.workflow, "parent_holiday_learning");
  assert.equal(wire.status, "CREATED");
  assert.equal(wire.learnerId, world.learner.id);
  assert.ok(wire.expiresAt, "sessions carry a TTL");

  const [row] = await db
    .select()
    .from(planningAssistantSessions)
    .where(eq(planningAssistantSessions.id, wire.id));
  assert.equal(row.actorUserId, world.parent.id);
  assert.equal(row.actorRole, "PARENT");
  assert.equal((row.contextSnapshot as any).gradeLevel, "6", "grade comes from the learner row");
});

test("teacher session refuses pinning another teacher's curriculum version", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { curriculumSources, curriculumDocuments, curriculumVersions } = await import("@aivo/db");
  const me = await teacherWorld(db);
  const other = await teacherWorld(db);
  // A version owned by the OTHER teacher (source → document → version).
  const [source] = await db
    .insert(curriculumSources)
    .values({
      tenantId: other.tenant.id,
      authorityType: "classroom_teacher",
      authorityName: "Other Teacher",
      authorityRef: other.teacher.id,
      sourceType: "teacher_upload",
      createdBy: other.teacher.id,
    } as any)
    .returning();
  const [doc] = await db
    .insert(curriculumDocuments)
    .values({
      sourceId: source.id,
      tenantId: other.tenant.id,
      storageKey: `test/${uniq("doc")}`,
      originalFileName: "algebra.txt",
      mimeType: "text/plain",
      byteSize: 10,
      sha256: uniq("sha").padEnd(64, "0").slice(0, 64),
      uploadedBy: other.teacher.id,
    } as any)
    .returning();
  const [version] = await db
    .insert(curriculumVersions)
    .values({
      sourceId: source.id,
      tenantId: other.tenant.id,
      documentId: doc.id,
      title: "Algebra scope & sequence",
      subject: "math",
      gradeLevel: "8",
      versionNumber: 1,
      status: "NEEDS_REVIEW",
      createdBy: other.teacher.id,
    } as any)
    .returning();

  const res = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/assistant/sessions",
    headers: me.headers,
    payload: { curriculumVersionId: version.id },
  });
  assert.equal(res.statusCode, 403, res.body);

  const own = await app.inject({
    method: "POST",
    url: "/api/teacher/curriculum/assistant/sessions",
    headers: other.headers,
    payload: { curriculumVersionId: version.id },
  });
  assert.equal(own.statusCode, 201, own.body);
  assert.equal(own.json().curriculumVersionId, version.id);
});

// ---------------------------------------------------------------------------
// The bounded turn loop (ai-svc stubbed at the fetch boundary)
// ---------------------------------------------------------------------------

test("turn: validated action transitions state and persists user+assistant turns", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { planningAssistantSessions, planningAssistantTurns } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await parentWorld(db);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    payload: {},
  });
  const sessionId = created.json().id;

  stubOutbound({
    aiTurns: [
      aiAction("present_break", {
        break_name: "Winter break",
        start_date: world.breakStart,
        end_date: world.breakEnd,
        source: "school_calendar",
        text: "Naya's winter break runs 12 days.",
      }, "I found the verified winter break on the calendar."),
    ],
  });
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/turns`,
      headers: world.headers,
      payload: { message: "Help me plan the winter break", clientEventId: "evt-1" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const out = res.json();
    assert.equal(out.kind, "action");
    assert.equal(out.action.kind, "present_break");
    assert.equal(out.state, "COLLECTING_CONTEXT", "present_break moves CREATED → COLLECTING_CONTEXT");
    assert.equal(out.replayed, false);
    assert.equal(out.servingMode, "self_hosted");

    const turns = await db
      .select()
      .from(planningAssistantTurns)
      .where(eq(planningAssistantTurns.sessionId, sessionId))
      .orderBy(planningAssistantTurns.seq);
    assert.equal(turns.length, 2);
    assert.equal(turns[0].actorType, "user");
    assert.equal(turns[0].visibleContent, "Help me plan the winter break");
    assert.equal(turns[1].actorType, "assistant");
    assert.equal((turns[1].structuredAction as any).kind, "present_break");
    assert.equal(turns[1].stateAfter, "COLLECTING_CONTEXT");

    const [row] = await db
      .select()
      .from(planningAssistantSessions)
      .where(eq(planningAssistantSessions.id, sessionId));
    assert.equal(row.status, "COLLECTING_CONTEXT");
    assert.equal(row.lastModelServingMode, "self_hosted");
    assert.ok(Number(row.promptTokensUsed) >= 100, "token usage is metered on the session");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("turn idempotency: a replayed clientEventId returns the recorded turn, no new rows", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { planningAssistantTurns } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await parentWorld(db);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    payload: {},
  });
  const sessionId = created.json().id;
  const url = `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/turns`;

  stubOutbound({ aiTurns: [aiAction("say", { text: "Hello!" }, "Hello!")] });
  try {
    const first = await app.inject({ method: "POST", url, headers: world.headers, payload: { message: "hi", clientEventId: "evt-dup" } });
    assert.equal(first.statusCode, 200, first.body);
    assert.equal(first.json().replayed, false);

    // Same clientEventId again — even with the model DOWN the recorded
    // turn replays; the double-submit never reaches ai-svc.
    stubOutbound({ aiTurns: [{ reject: true }] });
    const second = await app.inject({ method: "POST", url, headers: world.headers, payload: { message: "hi", clientEventId: "evt-dup" } });
    assert.equal(second.statusCode, 200, second.body);
    assert.equal(second.json().replayed, true);
    assert.equal(second.json().action.kind, "say");

    const turns = await db
      .select()
      .from(planningAssistantTurns)
      .where(eq(planningAssistantTurns.sessionId, sessionId));
    assert.equal(turns.length, 2, "replay must not append turns");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("tool roundtrip: server executes the requested read tool and records a durable receipt", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { planningAssistantSessions, planningAssistantToolRuns } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await parentWorld(db);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    payload: {},
  });
  const sessionId = created.json().id;

  stubOutbound({
    aiTurns: [
      // Roundtrip 0: the model asks for the eligibility read.
      {
        status: 200,
        body: {
          schema_version: 1,
          kind: "tool_request",
          action: null,
          display_message: null,
          tool_calls: [{ name: "get_holiday_plan_eligibility", arguments: {} }],
          fallback_reason: null,
          usage: { prompt_tokens: 80, completion_tokens: 20 },
          serving: { mode: "self_hosted", model_id: "stub", degraded: false },
        },
      },
      // Roundtrip 1: with the tool result in hand it asks a preference.
      aiAction("ask_preference", {
        question: "Which days work best?",
        preference_key: "availableDays",
        options: ["weekdays", "weekends"],
      }, "Which days work best for Naya?"),
    ],
  });
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/turns`,
      headers: world.headers,
      payload: { message: "Is there a break coming up?" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const out = res.json();
    assert.equal(out.kind, "action");
    assert.equal(out.action.kind, "ask_preference");
    assert.equal(out.state, "NEEDS_INPUT");
    assert.equal(out.toolRuns, 1);

    const runs = await db
      .select()
      .from(planningAssistantToolRuns)
      .where(eq(planningAssistantToolRuns.sessionId, sessionId));
    assert.equal(runs.length, 1);
    assert.equal(runs[0].toolName, "get_holiday_plan_eligibility");
    assert.equal(runs[0].toolClass, "read");
    assert.equal(runs[0].status, "succeeded");
    assert.ok(runs[0].outputDigest, "receipt carries an output digest");
    assert.equal((runs[0].redactedOutput as any).eligible, true, "server-computed eligibility reached the model");

    // The verified break got pinned into the session snapshot by the tool.
    const [row] = await db
      .select()
      .from(planningAssistantSessions)
      .where(eq(planningAssistantSessions.id, sessionId));
    assert.equal((row.contextSnapshot as any).breakId, world.brk.id);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("boundary re-validation: an action kind illegal for the state falls back, never lands", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { planningAssistantSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await parentWorld(db);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    payload: {},
  });
  const sessionId = created.json().id;

  // A (hypothetically compromised) model claims approval-readiness in
  // CREATED state — family-svc's own allowlist refuses it independently.
  stubOutbound({ aiTurns: [aiAction("present_ready_for_approval", { summary: "all done!" })] });
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/turns`,
      headers: world.headers,
      payload: { message: "skip ahead" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const out = res.json();
    assert.equal(out.kind, "fallback");
    assert.equal(out.fallbackReason, "action_not_allowed_in_state");
    const [row] = await db
      .select()
      .from(planningAssistantSessions)
      .where(eq(planningAssistantSessions.id, sessionId));
    assert.equal(row.status, "CREATED", "state must not advance on a refused action");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("model down: typed 503 MODEL_UNAVAILABLE — session survives, manual path stays open", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { planningAssistantSessions, planningAssistantTurns } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await parentWorld(db);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    payload: {},
  });
  const sessionId = created.json().id;

  stubOutbound({ aiTurns: [{ reject: true }] });
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/turns`,
      headers: world.headers,
      payload: { message: "hello?" },
    });
    assert.equal(res.statusCode, 503, res.body);
    const out = res.json();
    assert.equal(out.code, "MODEL_UNAVAILABLE");
    assert.equal(out.manualPathAvailable, true);
    assert.equal(out.retryable, true);

    // The session row survives with the honest error code; the user's
    // message is preserved; a later GET still works.
    const [row] = await db
      .select()
      .from(planningAssistantSessions)
      .where(eq(planningAssistantSessions.id, sessionId));
    assert.equal(row.lastErrorCode, "MODEL_UNAVAILABLE");
    const turns = await db
      .select()
      .from(planningAssistantTurns)
      .where(eq(planningAssistantTurns.sessionId, sessionId));
    assert.equal(turns.filter((t: any) => t.actorType === "user").length, 1);

    globalThis.fetch = realFetch;
    const read = await app.inject({
      method: "GET",
      url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}`,
      headers: world.headers,
    });
    assert.equal(read.statusCode, 200, read.body);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("cancel closes the session; further turns are 409 session_closed", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const world = await parentWorld(db);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    payload: {},
  });
  const sessionId = created.json().id;
  const cancel = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/cancel`,
    headers: world.headers,
    payload: {},
  });
  assert.equal(cancel.statusCode, 200, cancel.body);
  const turn = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions/${sessionId}/turns`,
    headers: world.headers,
    payload: { message: "still there?" },
  });
  assert.equal(turn.statusCode, 409);
  assert.equal(turn.json().code, "session_closed");
});

// ---------------------------------------------------------------------------
// Registry structural guarantees (real DB receipts, no route layer)
// ---------------------------------------------------------------------------

test("registry: prohibited operations can never be registered; duplicates refused", { skip: SKIP }, async () => {
  const { registerTool, PROHIBITED_OPERATIONS, getTool } = await import(
    "../src/lib/planning-assistant/tool-registry.js"
  );
  // Import for side effect: real registrations happened at module load.
  await import("../src/lib/planning-assistant/tools-parent.js");

  for (const name of ["approve_holiday_plan", "publish_curriculum", "change_mastery", "write_to_lms"]) {
    assert.ok(PROHIBITED_OPERATIONS.includes(name));
    assert.equal(getTool(name), null, `${name} must be structurally absent`);
    assert.throws(
      () => registerTool({ name } as any),
      /prohibited operation/,
      `${name} must be unregistrable`,
    );
  }
  assert.throws(
    () => registerTool({ name: "get_holiday_plan_eligibility" } as any),
    /duplicate/,
  );
});

test("executeTool: unknown tool, wrong workflow, wrong state, bad args → typed refusals", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { executeTool } = await import("../src/lib/planning-assistant/tool-registry.js");
  await import("../src/lib/planning-assistant/tools-parent.js");
  await import("../src/lib/planning-assistant/tools-teacher.js");
  const world = await parentWorld(db);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    payload: {},
  });
  const wire = created.json();
  const ctx = {
    app,
    db,
    session: {
      id: wire.id,
      tenantId: world.tenant.id,
      actorUserId: world.parent.id,
      actorRole: "PARENT",
      workflow: "parent_holiday_learning" as const,
      learnerId: world.learner.id,
      classroomId: null,
      curriculumRequestId: null,
      curriculumDocumentId: null,
      curriculumVersionId: null,
      holidayPlanId: null,
      status: "CREATED",
      contextSnapshot: {},
      sessionVersion: 1,
    },
    authHeaders: { authorization: world.headers.authorization },
    snapshotPatch: {},
    log: { warn: () => {}, info: () => {} },
  };

  const unknown = await executeTool(ctx as any, "publish_curriculum", {}, null);
  assert.equal(unknown.ok, false);
  assert.equal(unknown.errorCode, "unknown_tool");

  const crossed = await executeTool(ctx as any, "get_curriculum_version", {}, null);
  assert.equal(crossed.errorCode, "wrong_workflow", "teacher tools are invisible to the parent workflow");

  const wrongState = await executeTool(ctx as any, "move_holiday_plan_item", { itemId: wire.id, toDate: "2026-12-29" }, null);
  assert.equal(wrongState.errorCode, "state_not_allowed", "draft-writes are not available in CREATED");

  ctx.session.status = "PROPOSAL_READY";
  const badArgs = await executeTool(ctx as any, "move_holiday_plan_item", { itemId: "not-a-uuid", toDate: "tomorrow" }, null);
  assert.equal(badArgs.errorCode, "invalid_arguments");
});

// ---------------------------------------------------------------------------
// Proposal → human apply (the full loop against a REAL draft plan)
// ---------------------------------------------------------------------------

async function draftPlanWorld(app: any, db: any) {
  const world = await parentWorld(db);
  // Real plan draft through the manual routes (two activity days + rest).
  const secondDay = new Date(new Date(`${world.breakStart}T00:00:00Z`).getTime() + 86_400_000)
    .toISOString()
    .slice(0, 10);
  const recDays = [
    activityDay(world.breakStart),
    activityDay(secondDay, 15, { optional: true, subject: "reading" }),
    { date: world.breakEnd, kind: "rest", activities: [] },
  ];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(typeof input === "string" ? input : (input?.url ?? input));
    if (url.includes("/holiday-plan/recommend")) {
      return new Response(
        JSON.stringify({
          days: recDays,
          totals: { plannedMinutes: 30, activeDays: 2, restDays: 1 },
          workloadWarning: null,
          provenance: { recommendationInputs: ["unmastered_required_objectives"], generatedAt: "2026-12-01T00:00:00Z" },
          generationPolicyVersion: "holiday-planner/1",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return prevFetch(input, init);
  }) as typeof fetch;
  let created: any;
  try {
    created = await app.inject({
      method: "POST",
      url: `/api/family/learners/${world.learner.id}/holiday-plans`,
      headers: world.headers,
      payload: {
        breakId: world.brk.id,
        preferences: PREFS,
        days: recDays,
        provenance: { recommendationInputs: ["unmastered_required_objectives"], generatedAt: "2026-12-01T00:00:00Z" },
        generationPolicyVersion: "holiday-planner/1",
      },
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
  assert.equal(created.statusCode, 201, created.body);
  const plan = created.json();
  // A session created AFTER the plan pins it automatically.
  const sessionRes = await app.inject({
    method: "POST",
    url: `/api/family/learners/${world.learner.id}/holiday-assistant/sessions`,
    headers: world.headers,
    payload: {},
  });
  assert.equal(sessionRes.statusCode, 201, sessionRes.body);
  const session = sessionRes.json();
  assert.equal(session.holidayPlanId, plan.id, "an existing live plan is pinned at session start");
  return { ...world, plan, session, secondDay };
}

test("apply: a DRAFT proposal's typed changes replay through the tool transforms", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const {
    holidayLearningPlanItems,
    planningAssistantApprovals,
    planningAssistantProposals,
    planningAssistantSessions,
  } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { executeTool } = await import("../src/lib/planning-assistant/tool-registry.js");
  const w = await draftPlanWorld(app, db);

  // Move PROPOSAL_READY (as a validated present_holiday_plan turn would).
  await db
    .update(planningAssistantSessions)
    .set({ status: "PROPOSAL_READY" })
    .where(eq(planningAssistantSessions.id, w.session.id));

  const items = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, w.plan.id));
  const mathItem = items.find((i: any) => i.subject === "math")!;
  const moveTarget = w.secondDay;

  // The assistant persists the proposal via its own draft-write tool.
  const ctx = {
    app,
    db,
    session: {
      id: w.session.id,
      tenantId: w.tenant.id,
      actorUserId: w.parent.id,
      actorRole: "PARENT",
      workflow: "parent_holiday_learning" as const,
      learnerId: w.learner.id,
      classroomId: null,
      curriculumRequestId: null,
      curriculumDocumentId: null,
      curriculumVersionId: null,
      holidayPlanId: w.plan.id,
      status: "PROPOSAL_READY",
      contextSnapshot: {},
      sessionVersion: 1,
    },
    authHeaders: { authorization: w.headers.authorization },
    snapshotPatch: {},
    log: { warn: () => {}, info: () => {} },
  };
  const saved = await executeTool(
    ctx as any,
    "save_holiday_assistant_proposal",
    {
      summary: "Move math to the second day so the first day starts light.",
      changes: [{ kind: "move", itemId: mathItem.id, toDate: moveTarget }],
    },
    null,
  );
  assert.equal(saved.ok, true, JSON.stringify(saved.result));
  const proposalId = String(saved.result.proposalId);

  // The PARENT applies — the change replays through move_holiday_plan_item,
  // which PATCHes the manual plan route (window + cap re-validated).
  const applied = await app.inject({
    method: "POST",
    url: `/api/family/learners/${w.learner.id}/holiday-assistant/sessions/${w.session.id}/proposals/${proposalId}/apply`,
    headers: w.headers,
    payload: {},
  });
  assert.equal(applied.statusCode, 200, applied.body);
  assert.equal(applied.json().applied, 1);
  assert.ok(applied.json().receipt?.proposalHash, "apply returns a persisted receipt");

  const after = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, w.plan.id));
  const movedMath = after.find((i: any) => i.subject === "math")!;
  assert.equal(String(movedMath.plannedDate), moveTarget, "the item actually moved");

  const [proposal] = await db
    .select()
    .from(planningAssistantProposals)
    .where(eq(planningAssistantProposals.id, proposalId));
  assert.equal(proposal.status, "APPLIED");
  assert.equal(proposal.appliedBy, w.parent.id, "the HUMAN is the applier of record");

  const approvals = await db
    .select()
    .from(planningAssistantApprovals)
    .where(eq(planningAssistantApprovals.proposalId, proposalId));
  assert.equal(approvals.length, 1);
  assert.equal(approvals[0].decision, "applied");
  assert.ok(approvals[0].proposalHash, "the approval pins the exact proposal content");

  // Applying the same proposal twice is refused — not re-run.
  const again = await app.inject({
    method: "POST",
    url: `/api/family/learners/${w.learner.id}/holiday-assistant/sessions/${w.session.id}/proposals/${proposalId}/apply`,
    headers: w.headers,
    payload: {},
  });
  assert.equal(again.statusCode, 409);
  assert.equal(again.json().code, "proposal_not_draft");
});

test("apply staleness: a plan edited after the proposal was built is refused with 409", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { holidayLearningPlanItems, planningAssistantSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { executeTool } = await import("../src/lib/planning-assistant/tool-registry.js");
  const w = await draftPlanWorld(app, db);
  await db
    .update(planningAssistantSessions)
    .set({ status: "PROPOSAL_READY" })
    .where(eq(planningAssistantSessions.id, w.session.id));

  const items = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, w.plan.id));
  const mathItem = items.find((i: any) => i.subject === "math")!;

  const ctx = {
    app,
    db,
    session: {
      id: w.session.id,
      tenantId: w.tenant.id,
      actorUserId: w.parent.id,
      actorRole: "PARENT",
      workflow: "parent_holiday_learning" as const,
      learnerId: w.learner.id,
      classroomId: null,
      curriculumRequestId: null,
      curriculumDocumentId: null,
      curriculumVersionId: null,
      holidayPlanId: w.plan.id,
      status: "PROPOSAL_READY",
      contextSnapshot: {},
      sessionVersion: 1,
    },
    authHeaders: { authorization: w.headers.authorization },
    snapshotPatch: {},
    log: { warn: () => {}, info: () => {} },
  };
  const saved = await executeTool(
    ctx as any,
    "save_holiday_assistant_proposal",
    {
      summary: "Move math later.",
      changes: [{ kind: "move", itemId: mathItem.id, toDate: w.secondDay }],
    },
    null,
  );
  assert.equal(saved.ok, true, JSON.stringify(saved.result));
  const proposalId = String(saved.result.proposalId);

  // The parent edits the plan MANUALLY in the meantime (planVersion bumps).
  const manualEdit = await app.inject({
    method: "PATCH",
    url: `/api/family/learners/${w.learner.id}/holiday-plans/${w.plan.id}`,
    headers: w.headers,
    payload: {
      expectedVersion: 1,
      days: [
        { date: w.breakStart, kind: "activity", activities: [{ id: mathItem.id, minutes: 20 }] },
        { date: w.breakEnd, kind: "rest", activities: [] },
      ],
    },
  });
  assert.equal(manualEdit.statusCode, 200, manualEdit.body);

  const applied = await app.inject({
    method: "POST",
    url: `/api/family/learners/${w.learner.id}/holiday-assistant/sessions/${w.session.id}/proposals/${proposalId}/apply`,
    headers: w.headers,
    payload: {},
  });
  assert.equal(applied.statusCode, 409, applied.body);
  assert.equal(applied.json().code, "stale_proposal");
});

test("required items are never silently deleted — the tool refuses with alternatives", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { holidayLearningPlanItems, planningAssistantSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { executeTool } = await import("../src/lib/planning-assistant/tool-registry.js");
  const w = await draftPlanWorld(app, db);
  await db
    .update(planningAssistantSessions)
    .set({ status: "PROPOSAL_READY" })
    .where(eq(planningAssistantSessions.id, w.session.id));
  const items = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.planId, w.plan.id));
  const required = items.find((i: any) => i.requiredOrOptional === "required")!;
  const optional = items.find((i: any) => i.requiredOrOptional !== "required")!;

  const ctx = {
    app,
    db,
    session: {
      id: w.session.id,
      tenantId: w.tenant.id,
      actorUserId: w.parent.id,
      actorRole: "PARENT",
      workflow: "parent_holiday_learning" as const,
      learnerId: w.learner.id,
      classroomId: null,
      curriculumRequestId: null,
      curriculumDocumentId: null,
      curriculumVersionId: null,
      holidayPlanId: w.plan.id,
      status: "PROPOSAL_READY",
      contextSnapshot: {},
      sessionVersion: 1,
    },
    authHeaders: { authorization: w.headers.authorization },
    snapshotPatch: {},
    log: { warn: () => {}, info: () => {} },
  };

  const refuse = await executeTool(
    ctx as any,
    "remove_optional_holiday_plan_item",
    { itemId: required.id },
    null,
  );
  assert.equal((refuse.result as any).error, "item_required");
  assert.ok(Array.isArray((refuse.result as any).alternatives), "the refusal names honest alternatives");
  const still = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.id, required.id));
  assert.equal(still.length, 1, "the required item is untouched");

  const removed = await executeTool(
    ctx as any,
    "remove_optional_holiday_plan_item",
    { itemId: optional.id },
    null,
  );
  assert.equal((removed.result as any).error, undefined, JSON.stringify(removed.result));
  const gone = await db
    .select()
    .from(holidayLearningPlanItems)
    .where(eq(holidayLearningPlanItems.id, optional.id));
  assert.equal(gone.length, 0, "the optional item is removed via the manual plane");
});

// ---------------------------------------------------------------------------
// Education context (CTX): pinned at create, exposed on the wire, honest.
// ---------------------------------------------------------------------------

test("CTX: session creation pins the resolved education context; the wire exposes it honestly", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learners, planningAssistantSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  // Default world: in_school with NO confirmed school binding — the pinned
  // context must be honestly incomplete (affiliation unsettled), never
  // silently "fine".
  const unsettled = await parentWorld(db);
  const created = await app.inject({
    method: "POST",
    url: `/api/family/learners/${unsettled.learner.id}/holiday-assistant/sessions`,
    headers: unsettled.headers,
    payload: {},
  });
  assert.equal(created.statusCode, 201, created.body);
  const wire = created.json();
  assert.ok(wire.educationContext, "the session wire must expose the pinned context");
  assert.equal(wire.educationContext.schoolingMode, "in_school");
  assert.equal(wire.educationContext.complete, false);
  assert.ok(wire.educationContext.missing.includes("affiliation"));
  assert.match(wire.educationContext.summaryLine, /mode=in_school/);
  assert.match(wire.educationContext.summaryLine, /context=incomplete/);

  // The snapshot is PINNED on the row (the model's context comes from the
  // session, never a per-turn re-parse of assessment answers).
  const [row] = await db
    .select()
    .from(planningAssistantSessions)
    .where(eq(planningAssistantSessions.id, wire.id));
  assert.equal(
    (row.contextSnapshot as any).educationContext.schoolingMode,
    "in_school",
  );

  // Confirmed homeschool world: complete context, no school facts asked.
  const settled = await parentWorld(db);
  await db
    .update(learners)
    .set({
      schoolingMode: "homeschool",
      affiliationStatus: "confirmed",
      parentConfirmedAt: new Date(),
      affiliationConfirmedBy: settled.parent.id,
      academicYear: "2026-2027",
      scheduleRhythm: "year_round",
    } as any)
    .where(eq(learners.id, settled.learner.id));
  const created2 = await app.inject({
    method: "POST",
    url: `/api/family/learners/${settled.learner.id}/holiday-assistant/sessions`,
    headers: settled.headers,
    payload: {},
  });
  assert.equal(created2.statusCode, 201, created2.body);
  const wire2 = created2.json();
  assert.equal(wire2.educationContext.schoolingMode, "homeschool");
  assert.equal(wire2.educationContext.complete, true);
  assert.deepEqual(wire2.educationContext.missing, []);
  assert.equal(wire2.educationContext.facts.affiliation, "not_applicable");
  assert.match(wire2.educationContext.summaryLine, /context=confirmed/);
  assert.match(wire2.educationContext.summaryLine, /rhythm=year_round/);

  // GET returns the same pinned context (resume keeps it visible).
  const got = await app.inject({
    method: "GET",
    url: `/api/family/learners/${settled.learner.id}/holiday-assistant/sessions/${wire2.id}`,
    headers: settled.headers,
  });
  assert.equal(got.statusCode, 200, got.body);
  assert.equal(got.json().educationContext.complete, true);

  // Hybrid world (E2E-3): the parent-confirmed subject map is IN the pinned
  // summary line the model receives — the assistant uses the mapping, never
  // re-asks who owns which subject.
  const hybrid = await parentWorld(db);
  await db
    .update(learners)
    .set({
      schoolingMode: "hybrid",
      affiliationStatus: "confirmed",
      parentConfirmedAt: new Date(),
      affiliationConfirmedBy: hybrid.parent.id,
      externalSchool: { name: "Cedar Charter", type: "charter", city: "Austin", state: "TX" },
      subjectSourcePolicies: { math: "school", reading: "home" },
      academicYear: "2026-2027",
    } as any)
    .where(eq(learners.id, hybrid.learner.id));
  const created3 = await app.inject({
    method: "POST",
    url: `/api/family/learners/${hybrid.learner.id}/holiday-assistant/sessions`,
    headers: hybrid.headers,
    payload: {},
  });
  assert.equal(created3.statusCode, 201, created3.body);
  const wire3 = created3.json();
  assert.equal(wire3.educationContext.schoolingMode, "hybrid");
  assert.equal(wire3.educationContext.complete, true);
  assert.equal(wire3.educationContext.facts.subject_sources, "confirmed");
  assert.match(wire3.educationContext.summaryLine, /mode=hybrid/);
  assert.match(wire3.educationContext.summaryLine, /subjects=math:school,reading:home/);
});
