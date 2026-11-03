/**
 * learning-svc → problem-session-svc ledger calls are SERVICE-authenticated.
 *
 * problem-session-svc runs the enterprise auth hook, which accepts an
 * internal caller only with the canonical envelope (x-service-token,
 * x-internal-service, x-aivo-audience: problem-session-svc, x-tenant-id).
 *
 * Before: the lesson-create record (POST /api/learning/sessions) and the
 * surface-telemetry relay (POST /api/learning/surface-telemetry) sent a
 * bare content-type with NO credentials, so problem-session-svc 401'd every
 * call: no lesson problem session was ever recorded and no telemetry event
 * ever reached the ledger.
 *
 * Hermetic but real on both ends: learning-svc's real session routes on a
 * bare Fastify app with a fake drizzle handle, and problem-session-svc's
 * REAL app (buildApp with its enterprise auth hook ON, imported by relative
 * path) behind a fetch bridge. So the test proves problem-session-svc
 * accepts EXACTLY the headers learning-svc sends.
 */

// ── Env wiring (must be set before importing the route module) ─────────
process.env.NODE_ENV = "test";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";
process.env.SUBJECT_BRAIN_SVC_URL = "http://subject-brain.test.invalid";
process.env.PROBLEM_SESSION_SVC_URL = "http://problem-session.test";
process.env.RESPONSIBLE_AI_SVC_URL = "http://responsible-ai.test.invalid";
process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "true";
process.env.AIVO_ALLOW_UNGATED_TUTORS = "true";
process.env.LEARNING_SVC_FAIL_OPEN = "true";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";

import { describe, it, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
// The receiving service's own app and store.
import { buildApp as buildProblemSessionApp } from "../../problem-session-svc/src/server.js";
import { InMemoryProblemSessionStore } from "../../problem-session-svc/src/services/problem-session-store.js";

const PS_URL = "http://problem-session.test";
const LEARNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PARENT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TENANT_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const LESSON_SESSION_ID = "test-session-1";
const TUTOR_SKU = "ADDON_TUTOR_MATH";

/** The inbound caller of learning-svc (an internal service, as in the
 *  existing sessions route tests). */
const INBOUND_HEADERS = {
  "x-internal-service": "learning-svc-test",
  "x-service-token": "test-internal-token",
  "content-type": "application/json",
} as const;

/** learning-svc side: every select resolves the learner's tenant row. */
function learningDb() {
  return {
    select() {
      return {
        from: () => ({
          where: async () => [
            { tenantId: TENANT_ID, gradeLevel: "3", learnerId: LEARNER_ID, sessionData: {} },
          ],
        }),
      };
    },
    insert() {
      return {
        values(v: any) {
          const row = { id: LESSON_SESSION_ID, ...v };
          return { returning: async () => [row] };
        },
      };
    },
    update() {
      return { set: () => ({ where: async () => undefined }) };
    },
  } as any;
}

/** problem-session-svc side: learner lookup for its scope check. */
function problemSessionDb() {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [
            { id: LEARNER_ID, userId: LEARNER_ID, parentId: PARENT_ID, tenantId: TENANT_ID },
          ],
        }),
      }),
    }),
  } as any;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const realFetch = globalThis.fetch;
let psApp: FastifyInstance | undefined;
let psStore: InMemoryProblemSessionStore;
let sent: Array<{ method: string; url: string; headers: Record<string, string>; status?: number }>;
let inflight: Promise<unknown>[];

async function bridgeToProblemSessionSvc(opts: { failAll?: boolean } = {}) {
  psStore = new InMemoryProblemSessionStore();
  // Auth hook ON (no skipAuth): the real enterprise service-identity check.
  psApp = await buildProblemSessionApp({ store: psStore, db: problemSessionDb(), skipJobs: true });
  await psApp.ready();
  sent = [];
  inflight = [];
  globalThis.fetch = (async (input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    if (url.includes("/api/brain/")) return jsonResponse({ state: {} });
    if (url.includes("/api/subject-brain/")) return jsonResponse({});
    if (url.includes("/api/responsible-ai/")) {
      return jsonResponse({ allowed: true, severity: "none", recommendedAction: "allow" });
    }
    if (!url.startsWith(PS_URL)) return jsonResponse({});
    const headers = Object.fromEntries(new Headers(init.headers as HeadersInit).entries());
    const method = (init.method ?? "GET").toUpperCase();
    const record: (typeof sent)[number] = { method, url, headers };
    sent.push(record);
    if (opts.failAll) throw new Error("ECONNREFUSED");
    const pending = psApp!.inject({
      method: method as any,
      url: url.slice(PS_URL.length),
      headers,
      payload: init.body ? String(init.body) : undefined,
    });
    inflight.push(pending);
    const res = await pending;
    record.status = res.statusCode;
    return new Response(res.body, {
      status: res.statusCode,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
}

/** Wait for fire-and-forget ledger calls to land in problem-session-svc. */
async function settleLedger(): Promise<void> {
  for (let i = 0; i < 50; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    const pending = inflight.splice(0);
    if (pending.length > 0) await Promise.allSettled(pending);
    else if (sent.length > 0) return;
  }
}

function assertServiceHeaders(h: Record<string, string>) {
  assert.equal(h["x-service-token"], "test-internal-token", "x-service-token present");
  assert.equal(h["x-internal-service"], "learning-svc");
  assert.equal(h["x-aivo-audience"], "problem-session-svc");
  assert.equal(h["x-tenant-id"], TENANT_ID);
}

let registerSessionRoutes: (app: FastifyInstance, db: any) => void;

before(async () => {
  ({ registerSessionRoutes } = await import("../src/routes/sessions.js"));
});

afterEach(async () => {
  globalThis.fetch = realFetch;
  process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "true";
  await psApp?.close();
  psApp = undefined;
});

after(() => {
  globalThis.fetch = realFetch;
});

async function learningApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerSessionRoutes(app, learningDb());
  await app.ready();
  return app;
}

function createLesson(app: FastifyInstance) {
  return app.inject({
    method: "POST",
    url: "/api/learning/sessions",
    headers: INBOUND_HEADERS,
    payload: { learnerId: LEARNER_ID, tutorSku: TUTOR_SKU, topic: "fractions" },
  });
}

function relayTelemetry(app: FastifyInstance, sessionId?: string) {
  return app.inject({
    method: "POST",
    url: "/api/learning/surface-telemetry",
    headers: INBOUND_HEADERS,
    payload: {
      learnerId: LEARNER_ID,
      ...(sessionId ? { sessionId } : {}),
      eventType: "scratchpad_erased",
      payload: { strokes: 3 },
    },
  });
}

describe("learning-svc problem-session ledger calls carry the internal-service envelope", () => {
  it("lesson create: the ledger CREATE is service-authenticated and accepted by problem-session-svc", async () => {
    await bridgeToProblemSessionSvc();
    const app = await learningApp();
    try {
      const res = await createLesson(app);
      assert.ok(res.statusCode < 500, `lesson create should not fail: ${res.statusCode} ${res.body}`);
      await settleLedger();
    } finally {
      await app.close();
    }
    const creates = sent.filter((s) => s.method === "POST" && s.url === `${PS_URL}/api/problem-sessions`);
    assert.equal(creates.length, 1, "one ledger create");
    assertServiceHeaders(creates[0].headers);
    assert.equal(creates[0].status, 201, "problem-session-svc accepted the create");

    const stored = await psStore.listRecentForLearner(LEARNER_ID, 10);
    assert.equal(stored.length, 1, "the lesson problem session was recorded");
    assert.equal(stored[0].source, "lesson");
    assert.equal(stored[0].sourceSessionId, LESSON_SESSION_ID);
    assert.equal(stored[0].tenantId, TENANT_ID);
  });

  it("surface-telemetry relay: lookup + event append are service-authenticated and land on the lesson's problem session", async () => {
    await bridgeToProblemSessionSvc();
    const lessonPs = await psStore.createSession({
      tenantId: TENANT_ID,
      learnerId: LEARNER_ID,
      subject: "math",
      source: "lesson",
      sourceSessionId: LESSON_SESSION_ID,
    });
    const app = await learningApp();
    try {
      const res = await relayTelemetry(app, LESSON_SESSION_ID);
      assert.equal(res.statusCode, 204, res.body);
    } finally {
      await app.close();
    }
    assert.equal(sent.length, 2, "recent lookup + event append");
    assert.equal(sent[0].method, "GET");
    assert.ok(sent[0].url.includes(`/api/problem-sessions/learner/${LEARNER_ID}/recent`));
    assert.equal(sent[0].status, 200, "problem-session-svc accepted the lookup");
    assert.equal(sent[1].method, "POST");
    assert.equal(sent[1].url, `${PS_URL}/api/problem-sessions/${lessonPs.id}/events`);
    assert.equal(sent[1].status, 201, "problem-session-svc accepted the event");
    for (const call of sent) assertServiceHeaders(call.headers);

    const events = await psStore.listEventsForSession(lessonPs.id);
    assert.equal(events.length, 1, "the telemetry event reached the ledger");
    assert.equal(events[0].eventType, "scratchpad_erased");
  });

  it("a ledger outage never fails the lesson or the telemetry request", async () => {
    await bridgeToProblemSessionSvc({ failAll: true });
    const app = await learningApp();
    try {
      const created = await createLesson(app);
      assert.ok(created.statusCode < 500, `lesson create should not fail: ${created.statusCode}`);
      await settleLedger();
      const relayed = await relayTelemetry(app);
      assert.equal(relayed.statusCode, 204);
    } finally {
      await app.close();
    }
    // Single attempt each (no retry storm on the learner's request path).
    assert.equal(sent.filter((s) => s.url === `${PS_URL}/api/problem-sessions`).length, 1);
    assert.equal(sent.filter((s) => s.method === "GET").length, 1);
  });

  it("flag off: no ledger traffic at all", async () => {
    await bridgeToProblemSessionSvc();
    process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "false";
    const app = await learningApp();
    try {
      await createLesson(app);
      const relayed = await relayTelemetry(app);
      assert.equal(relayed.statusCode, 204);
      await new Promise((r) => setTimeout(r, 50));
    } finally {
      await app.close();
    }
    assert.equal(sent.length, 0);
  });
});
