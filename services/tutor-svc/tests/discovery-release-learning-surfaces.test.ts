/**
 * Discovery release for tutor-svc's remaining learner learning surfaces
 * (owner decision: a learner has no access to learning until discovery is
 * complete): Speech Buddy, the executive-function breakdown, the lesson-stage
 * surface beats and surface submit, the legacy tutor plan and the agent
 * lesson plan/replan. The real routes over real Postgres, the gate read
 * through `discovery_brain_gate` (migration 0433); ai-svc, brain-svc and
 * every other outbound call are stubbed at fetch and recorded.
 *
 *   - a learner with no discovery registry row is served exactly as before;
 *   - a learner in discovery (managed, no approved revision) is answered
 *     409 { error: "discovery_review_required", state: "missing_brain" } on
 *     every one of those routes — the surface-submit replay of an operation
 *     served before the hold included — with no ai-svc call, no breakdown,
 *     step, outcome, served surface, operation, receipt or plan written;
 *   - the reads left open (best window, the surface operation read, the
 *     agent plan read) still answer;
 *   - the same learner, once the discovery is approved, is served again;
 *   - a gate that cannot be read serves nothing (503
 *     discovery_release_unavailable) and calls no model.
 *
 * Synthetic learners only. The Postgres cases are skipped when DATABASE_URL
 * is unset (and fail under AIVO_REQUIRE_DB_CERTIFICATION=1).
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { approveDiscovery, gateOf, manageDiscovery } from "./helpers/discovery-release.js";

// Before the route modules load: Speech Buddy on for every band, the
// entitlement gate out of the way (its own suites cover it). The discovery
// gate holds regardless of either.
process.env.SPEECH_BUDDY_ENABLED_GLOBAL = "all";
process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const HELD = { error: "discovery_review_required", state: "missing_brain" };
const UNAVAILABLE = { error: "Learning could not be opened right now. Please try again.", code: "discovery_release_unavailable", retryable: true };

let app: FastifyInstance;
/** The same routes over a database whose discovery gate read always fails. */
let brokenGateApp: FastifyInstance;
let db: any;
let dbm: typeof import("@aivo/db");
let orm: typeof import("drizzle-orm");
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
/** The principal the auth hook stamps on the next request (EF, surfaces, plans). */
let auth: Record<string, unknown> = {};
const realFetch = globalThis.fetch;
/** Every outbound call (ai-svc, brain-svc, …) by path. */
let outbound: string[] = [];

function isGateQuery(query: unknown): boolean {
  const chunks = (query as { queryChunks?: unknown[] } | null)?.queryChunks;
  return Array.isArray(chunks) && chunks.some((c) => Array.isArray((c as { value?: unknown })?.value) && (c as { value: string[] }).value.join("").includes("discovery_brain_gate"));
}

async function buildRoutes(target: any): Promise<FastifyInstance> {
  const { registerEfRoutes } = await import("../src/routes/ef.js");
  const { registerTutorSurfaceRoutes } = await import("../src/routes/tutorSurface.js");
  const { registerTutorSurfaceSubmitRoute } = await import("../src/routes/surfaceSubmit.js");
  const { registerTutorSessionRoutes } = await import("../src/routes/tutorSession.js");
  const { registerLearningPlanRoutes } = await import("../src/routes/learningPlan.js");
  const { registerSpeechBuddyRoutes } = await import("../src/routes/speechBuddy.js");
  const websocket = (await import("@fastify/websocket")).default;
  const instance = Fastify({ logger: false });
  instance.addHook("onRequest", async (req) => {
    if (!req.headers.authorization) (req as any).auth = auth;
  });
  await instance.register(websocket);
  registerEfRoutes(instance, target);
  registerTutorSurfaceRoutes(instance, target);
  registerTutorSurfaceSubmitRoute(instance, target);
  registerTutorSessionRoutes(instance, target);
  registerLearningPlanRoutes(instance, target);
  await registerSpeechBuddyRoutes(instance, target);
  await instance.ready();
  return instance;
}

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  db = dbm.createDb(process.env.DATABASE_URL!);
  app = await buildRoutes(db);
  const brokenDb = new Proxy(db, {
    get(target, prop) {
      if (prop === "execute") {
        return (query: unknown) => (isGateQuery(query) ? Promise.reject(new Error("gate read failed")) : target.execute(query));
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  brokenGateApp = await buildRoutes(brokenDb);
  globalThis.fetch = (async (input: any) => {
    const url = String(input?.url ?? input);
    const path = (() => {
      try {
        return new URL(url).pathname;
      } catch {
        return url;
      }
    })();
    outbound.push(path);
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    if (path === "/api/ai/speech-buddy/sessions") return json({ sessionId: "sb-session-1", state: "greeting" });
    if (/^\/api\/ai\/speech-buddy\/sessions\/[^/]+\/turn$/.test(path)) return json({ events: [{ type: "buddy_text", text: "Nice try!" }] });
    if (/^\/api\/ai\/speech-buddy\/sessions\/[^/]+$/.test(path)) return json({ sessionId: "sb-session-1", state: "listening" });
    return json({ error: "unavailable in test" }, 503);
  }) as typeof fetch;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close();
  await brokenGateApp?.close();
  await dbm.closeDb(db);
});

beforeEach(() => {
  outbound = [];
});

interface Who {
  tenantId: string;
  learnerId: string;
  childUserId: string;
  /** Speech Buddy's child JWT (sub = the learner). */
  childToken: string;
}

async function family(label: string): Promise<Who> {
  const { tenants, users, learners } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `drs-${label}-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "DRS Parent", role: "PARENT", email: `drs-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "DRS Learner", role: "LEARNER", email: `drs-l-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "DRS Learner", gradeLevel: "3" } as any).returning();
  // Consent for the legacy plan and Speech Buddy (the dev short-circuit both read at call time).
  const consents = (process.env.TUTOR_DEV_CONSENTS ?? "").split(",").filter(Boolean);
  consents.push(`${t.id}:${learner.id}:drs-consent`);
  process.env.TUTOR_DEV_CONSENTS = consents.join(",");
  return {
    tenantId: t.id,
    learnerId: learner.id,
    childUserId: child.id,
    childToken: await signJWT({ sub: learner.id, role: "LEARNER", tenantId: t.id, ageBand: "6-9" }, "10m"),
  };
}

const asLearner = (w: Who) => {
  auth = { sub: w.childUserId, role: "LEARNER", tenantId: w.tenantId, learnerId: w.learnerId };
};
const asService = (w: Who) => {
  auth = { sub: "service", role: "service", tenantId: w.tenantId, serviceName: "web-bff" };
};

type Res = { status: number; body: any };
async function callOn(target: FastifyInstance, method: "GET" | "POST", url: string, payload?: unknown, headers: Record<string, string> = {}): Promise<Res> {
  const res = await target.inject({ method, url, headers, ...(payload === undefined ? {} : { payload: payload as any }) });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = res.body;
  }
  return { status: res.statusCode, body };
}
const call = (method: "GET" | "POST", url: string, payload?: unknown, headers: Record<string, string> = {}) => callOn(app, method, url, payload, headers);

/** One request per newly gated route, built for this learner (and what the served flow produced). */
function routes(w: Who, ids: { breakdownId: string; stepId: string; agentSessionId: string }, target: FastifyInstance = app) {
  const on = (method: "GET" | "POST", url: string, payload?: unknown, headers: Record<string, string> = {}) => callOn(target, method, url, payload, headers);
  const bearer = { authorization: `Bearer ${w.childToken}` };
  return {
    "ef breakdown create": () => (asLearner(w), on("POST", "/api/ef/breakdown", { learnerId: w.learnerId, taskId: "drs-task", title: "Read the chapter" })),
    "ef breakdown read": () => (asLearner(w), on("GET", `/api/ef/breakdown/${w.learnerId}/drs-task`)),
    "ef step complete": () => (asLearner(w), on("POST", `/api/ef/breakdown/${ids.breakdownId}/step/${encodeURIComponent(ids.stepId)}/complete`, { dwellMs: 1000 })),
    "ef session outcome": () => (asLearner(w), on("POST", "/api/ef/session-outcome", { learnerId: w.learnerId, outcome: { accuracy: 0.8, localHour: 9 } })),
    "surface beats": () => (asService(w), on("POST", "/api/tutor/nova/surface-beats", { learnerId: w.learnerId, gradeBand: "3", maxActivities: 4 }, { "x-internal-service": "web-bff" })),
    "surface submit": () => (asService(w), on("POST", "/api/tutor/surface-submit", submitBody(w, ids), { "x-internal-service": "web-bff" })),
    "tutor plan": () => (asService(w), on("POST", "/api/tutors/nova/plan", { learnerId: w.learnerId, consentRecordId: "drs-consent", gradeBand: "3" }, { "x-internal-service": "web-bff", "x-tenant-id": w.tenantId })),
    "agent plan": () => (asLearner(w), on("POST", `/api/tutor/agent/session/${ids.agentSessionId}/plan`, {})),
    "agent replan": () => (asLearner(w), on("POST", `/api/tutor/agent/session/${ids.agentSessionId}/replan`, { targetSegmentId: "seg-1", reason: "struggle", basePlanVersion: 1 })),
    "speech buddy start": () => on("POST", "/speech-buddy/sessions", { ageBand: "6-9", locale: "en" }, bearer),
    "speech buddy turn": () => on("POST", "/speech-buddy/sessions/sb-session-1/turn", { text: "hello" }, bearer),
  };
}

/** The Speech Buddy stream's first event and, when the server closes it, the close code. */
async function streamOpen(target: FastifyInstance, w: Who): Promise<{ first: any; code: number | null }> {
  let first: any = null;
  let settle: (v: { first: any; code: number | null }) => void = () => {};
  const done = new Promise<{ first: any; code: number | null }>((resolve) => {
    settle = resolve;
  });
  let socket: any = null;
  const timer = setTimeout(() => {
    socket?.terminate();
    settle({ first, code: null });
  }, 1500);
  // Listeners go on before the upgrade completes: the server may answer at once.
  await (target as any).injectWS(`/speech-buddy/sessions/sb-session-1/stream?token=${encodeURIComponent(w.childToken)}`, {}, {
    onInit(ws: any) {
      socket = ws;
      ws.on("message", (data: unknown) => {
        if (first === null) first = JSON.parse(String(data));
        if (first?.type === "ready") {
          clearTimeout(timer);
          ws.terminate();
          settle({ first, code: null });
        }
      });
      ws.on("close", (code: number) => {
        clearTimeout(timer);
        settle({ first, code });
      });
    },
  });
  return done;
}

/**
 * A surface response with an idempotency key. No serve is pinned, so it is
 * scored for UX against the request's spec and stays unreceipted (F13) — the
 * operation row is what an idempotent retry replays.
 */
function submitBody(w: Who, _ids: unknown) {
  return {
    learnerId: w.learnerId,
    operationId: "drs-op-1",
    tutorKey: "nova",
    surface: { id: "drs-surf-1", type: "choice_grid", scoring: { mode: "exact", correctAnswer: "7" } },
    response: { surfaceId: "drs-surf-1", answer: "7" },
  };
}

async function count(table: any, column: any, value: string): Promise<number> {
  return (await db.select().from(table).where(orm.eq(column, value))).length;
}

/** The learner's rows on every table these routes write. */
async function writes(w: Who) {
  const t = dbm as any;
  return {
    breakdowns: await count(t.efTaskBreakdowns, t.efTaskBreakdowns.learnerId, w.learnerId),
    outcomes: await count(t.efSessionOutcomes, t.efSessionOutcomes.learnerId, w.learnerId),
    servedSurfaces: await count(t.tutorServedSurfaces, t.tutorServedSurfaces.learnerId, w.learnerId),
    operations: await count(t.tutorSurfaceOperations, t.tutorSurfaceOperations.learnerId, w.learnerId),
    receipts: await count(t.tutorScoringReceipts, t.tutorScoringReceipts.learnerId, w.learnerId),
    plans: await count(t.tutorLearningPlans, t.tutorLearningPlans.learnerId, w.learnerId),
  };
}

/** An agent lesson session row (agent open itself is covered by agent-session suites). */
async function agentSession(w: Who): Promise<string> {
  const [row] = await db
    .insert(dbm.tutorSessions)
    .values({
      tenantId: w.tenantId,
      learnerId: w.learnerId,
      tutorSku: "AGENT_NOVA",
      tutorName: "nova",
      sessionType: "agent_lesson",
      functioningLevel: "STANDARD",
      brainContext: { grade_band: "3", functioning_level_profile: { level: "STANDARD" } },
      messages: [],
      agentState: {},
      startedAt: new Date(Date.now() - 60_000),
    } as any)
    .returning();
  return row.id;
}

/** Serve the learner once (unmanaged): a breakdown, beats and one scored surface operation. */
async function served(w: Who) {
  const ids = { breakdownId: "", stepId: "", agentSessionId: await agentSession(w) };
  const r = routes(w, ids);
  const created = await r["ef breakdown create"]();
  assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
  ids.breakdownId = created.body.id;
  ids.stepId = created.body.steps[1].id;
  const beats = await r["surface beats"]();
  assert.equal(beats.status, 200, JSON.stringify(beats.body).slice(0, 300));
  assert.ok(Array.isArray(beats.body.beats) && beats.body.beats.length > 0, "beats served");
  const submitted = await r["surface submit"]();
  assert.equal(submitted.status, 200, JSON.stringify(submitted.body).slice(0, 300));
  assert.equal(submitted.body.correct, true);
  assert.equal((await r["surface submit"]()).status, 200, "an unmanaged learner's retry replays");
  return ids;
}

test("a learner with no discovery registry row is served exactly as before", { skip: SKIP }, async () => {
  const w = await family("unmanaged");
  assert.equal((await gateOf(db, w.tenantId, w.learnerId)).managed, false);
  const ids = await served(w);
  const r = routes(w, ids);
  assert.equal((await r["ef breakdown read"]()).status, 200);
  assert.equal((await r["ef step complete"]()).status, 204);
  assert.equal((await r["ef session outcome"]()).status, 201);
  const plan = await r["tutor plan"]();
  assert.equal(plan.status, 200, JSON.stringify(plan.body).slice(0, 300));
  const start = await r["speech buddy start"]();
  assert.equal(start.status, 200, JSON.stringify(start.body).slice(0, 300));
  assert.equal(start.body.sessionId, "sb-session-1");
  const turn = await r["speech buddy turn"]();
  assert.equal(turn.status, 200, JSON.stringify(turn.body).slice(0, 300));
  assert.ok(outbound.includes("/api/ai/speech-buddy/sessions"), "ai-svc was asked to start the session");
});

test("a learner in discovery is held on every route with nothing generated or written, and is served once approved", { skip: SKIP }, async () => {
  const w = await family("managed");
  const ids = await served(w);

  await manageDiscovery(db, w.tenantId, w.learnerId);
  const gate = await gateOf(db, w.tenantId, w.learnerId);
  assert.deepEqual([gate.managed, gate.active_revision_id], [true, null]);

  outbound = [];
  const before = await writes(w);
  const [breakdownBefore] = await db.select().from(dbm.efTaskBreakdowns).where(orm.eq(dbm.efTaskBreakdowns.id, ids.breakdownId));
  for (const [label, run] of Object.entries(routes(w, ids))) {
    const res = await run();
    assert.equal(res.status, 409, `${label}: ${JSON.stringify(res.body).slice(0, 300)}`);
    assert.deepEqual(res.body, HELD, label);
  }
  // The surface-submit above re-sent the operation served before the hold:
  // it was held, not replayed.
  // The Speech Buddy stream: the hold's error event, then close 4409 — ai-svc is never asked.
  const stream = await streamOpen(app, w);
  assert.deepEqual(stream.first, { type: "error", ...HELD });
  assert.equal(stream.code, 4409);
  assert.deepEqual(outbound, [], "no ai-svc, brain or other outbound call");
  assert.deepEqual(await writes(w), before, "no breakdown, outcome, served surface, operation, receipt or plan written");
  const [breakdownAfter] = await db.select().from(dbm.efTaskBreakdowns).where(orm.eq(dbm.efTaskBreakdowns.id, ids.breakdownId));
  assert.ok(breakdownAfter, "the breakdown served before the hold was not replaced");
  assert.deepEqual(breakdownAfter.steps, breakdownBefore.steps);
  const steps = await db.select().from(dbm.efTaskStepProgress).where(orm.eq(dbm.efTaskStepProgress.breakdownId, ids.breakdownId));
  assert.equal(steps.length, 0, "no step completion");

  // Left open: the parent dashboard's best window and the operation read.
  asLearner(w);
  assert.equal((await call("GET", `/api/ef/best-window/${w.learnerId}`)).status, 200);
  asService(w);
  const op = await call("GET", `/api/tutor/surface-submissions/drs-op-1?learnerId=${w.learnerId}`, undefined, { "x-internal-service": "web-bff" });
  assert.equal(op.status, 200, JSON.stringify(op.body).slice(0, 300));

  // Approved: the same learner is served again.
  await approveDiscovery(db, w.tenantId, w.learnerId);
  const r = routes(w, ids);
  assert.equal((await r["ef breakdown read"]()).status, 200);
  const step = await r["ef step complete"]();
  assert.equal(step.status, 204, JSON.stringify(step.body).slice(0, 300));
  assert.equal((await r["ef session outcome"]()).status, 201);
  const beats = await r["surface beats"]();
  assert.equal(beats.status, 200, JSON.stringify(beats.body).slice(0, 300));
  const replay = await r["surface submit"]();
  assert.equal(replay.status, 200, JSON.stringify(replay.body).slice(0, 300));
  assert.equal((await r["tutor plan"]()).status, 200);
  const start = await r["speech buddy start"]();
  assert.equal(start.status, 200, JSON.stringify(start.body).slice(0, 300));
  assert.ok(outbound.includes("/api/ai/speech-buddy/sessions"));
  // The stream passes the gate: ai-svc is asked about the session and the
  // stream is ready (what it does next is
  // tests/speech-buddy-stream-ws.test.ts's business).
  outbound = [];
  const reopened = await streamOpen(app, w);
  assert.notEqual(reopened.code, 4409);
  assert.deepEqual(reopened.first, { type: "ready", sessionId: "sb-session-1" });
  assert.ok(outbound.includes("/api/ai/speech-buddy/sessions/sb-session-1"), JSON.stringify(outbound));
  // The agent plan routes pass the gate (what they answer next is their own suites' business).
  for (const label of ["agent plan", "agent replan"] as const) {
    const res = await r[label]();
    assert.notDeepEqual(res.body, HELD, label);
    assert.notEqual(res.status, 503, `${label}: ${JSON.stringify(res.body).slice(0, 300)}`);
  }
});

test("a gate that cannot be read serves nothing: 503 discovery_release_unavailable, no model call, nothing written", { skip: SKIP }, async () => {
  const w = await family("broken-gate");
  const ids = await served(w);
  outbound = [];
  const before = await writes(w);
  for (const [label, run] of Object.entries(routes(w, ids, brokenGateApp))) {
    const res = await run();
    assert.equal(res.status, 503, `${label}: ${JSON.stringify(res.body).slice(0, 300)}`);
    assert.deepEqual(res.body, UNAVAILABLE, label);
  }
  const stream = await streamOpen(brokenGateApp, w);
  assert.deepEqual(stream.first, { type: "error", ...UNAVAILABLE });
  assert.equal(stream.code, 4503);
  assert.deepEqual(outbound, []);
  assert.deepEqual(await writes(w), before);
});
