import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import { InMemoryProblemSessionStore } from "../services/problem-session-store.js";

let app: FastifyInstance;
let store: InMemoryProblemSessionStore;

const LEARNER_A = "lA";
const LEARNER_B = "lB";
const LEARNER_DEFAULT = "l1";
const TENANT_ID = "t1";
const PARENT_ID = "parent-1";

// Stub `db.select().from(learners).where(...).limit(1)` that resolves any
// requested learnerId to the same fixed tenantId+parentId. The scope-check
// helper reads (id, userId, parentId, tenantId) — we return a row whose id
// matches what was queried by walking the drizzle SQL chunks for a string
// Param value (drizzle's or(eq(...), eq(...)) wraps each bound id in a
// Param node, so we just take the first one).
function makeDb() {
  return {
    select() {
      return {
        from() {
          return {
            where(expr: any) {
              const matchedId = extractFirstStringParam(expr) ?? LEARNER_DEFAULT;
              return {
                limit: async () => [
                  {
                    id: matchedId,
                    userId: matchedId,
                    parentId: PARENT_ID,
                    tenantId: TENANT_ID,
                  },
                ],
              };
            },
          };
        },
      };
    },
  } as any;
}

function extractFirstStringParam(node: any, seen = new WeakSet<object>()): string | null {
  if (node == null) return null;
  if (typeof node === "string") return node;
  if (typeof node !== "object") return null;
  if (seen.has(node)) return null;
  seen.add(node);
  if (typeof node.value === "string") return node.value;
  const chunks = (node as { queryChunks?: unknown[] }).queryChunks;
  if (Array.isArray(chunks)) {
    for (const c of chunks) {
      const found = extractFirstStringParam(c, seen);
      if (found) return found;
    }
  }
  return null;
}

beforeEach(async () => {
  store = new InMemoryProblemSessionStore();
  app = await buildApp({ store, skipAuth: true, db: makeDb() });
  // skipAuth disables the enterprise auth hook; attach a parent identity so
  // requireLearnerAccess sees an authenticated caller that owns the learner.
  app.addHook("onRequest", async (req) => {
    (req as any).enterpriseContext = {
      actorId: PARENT_ID,
      actorRole: "parent",
      tenant: { tenantId: TENANT_ID, role: "parent" },
      sourceService: "test",
    };
  });
  await app.ready();
});

afterEach(async () => {
  await app.close();
});

async function createSession(overrides: Record<string, unknown> = {}) {
  return app.inject({
    method: "POST",
    url: "/api/problem-sessions",
    payload: {
      tenantId: TENANT_ID,
      learnerId: LEARNER_DEFAULT,
      subject: "math",
      source: "baseline",
      ...overrides,
    },
  });
}

describe("problem session routes", () => {
  it("creates a problem session", async () => {
    const response = await createSession();
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.tenantId).toBe(TENANT_ID);
    expect(body.status).toBe("active");
  });

  it("rejects creation without required fields", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/problem-sessions",
      payload: { tenantId: TENANT_ID },
    });
    expect(response.statusCode).toBe(400);
  });

  it("appends an event with known type", async () => {
    const created = await createSession();
    const id = created.json().id as string;
    const response = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/events`,
      payload: { eventType: "answer_attempted", payload: { correct: true } },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().eventType).toBe("answer_attempted");
  });

  it("rejects unknown event types", async () => {
    const created = await createSession();
    const id = created.json().id as string;
    const response = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/events`,
      payload: { eventType: "bogus_event" },
    });
    expect(response.statusCode).toBe(400);
  });

  it("appends an attempt and increments attempt number", async () => {
    const created = await createSession();
    const id = created.json().id as string;
    const r1 = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/attempts`,
      payload: { response: { answer: 1 }, correct: false, latencyMs: 100 },
    });
    const r2 = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/attempts`,
      payload: { response: { answer: 2 }, correct: true, latencyMs: 200 },
    });
    expect(r1.json().attemptNumber).toBe(1);
    expect(r2.json().attemptNumber).toBe(2);
  });

  it("appends a surface snapshot", async () => {
    const created = await createSession();
    const id = created.json().id as string;
    const response = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/snapshots`,
      payload: {
        surfaceId: "surf-1",
        snapshotType: "ink",
        snapshot: { strokes: [] },
        strokeCount: 5,
      },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().strokeCount).toBe(5);
  });

  it("completes a session", async () => {
    const created = await createSession();
    const id = created.json().id as string;
    const response = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/complete`,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().status).toBe("completed");
  });

  it("returns 404 for missing session", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/problem-sessions/missing-id",
    });
    expect(response.statusCode).toBe(404);
  });

  it("lists recent sessions for a learner", async () => {
    await createSession({ learnerId: LEARNER_A });
    await createSession({ learnerId: LEARNER_A });
    await createSession({ learnerId: LEARNER_B });
    const response = await app.inject({
      method: "GET",
      url: `/api/problem-sessions/learner/${LEARNER_A}/recent`,
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.sessions).toHaveLength(2);
  });

  it("returns full session detail with events, attempts, and summary", async () => {
    const created = await createSession();
    const id = created.json().id as string;
    await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/events`,
      payload: { eventType: "surface_rendered", payload: { surfaceId: "s1" } },
    });
    await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/attempts`,
      payload: { response: { answer: 1 }, correct: true },
    });
    const detail = await app.inject({ method: "GET", url: `/api/problem-sessions/${id}` });
    const body = detail.json();
    expect(body.session.id).toBe(id);
    expect(body.events).toHaveLength(1);
    expect(body.attempts).toHaveLength(1);
    expect(body.summary.attempts.successRate).toBe(1);
  });
});

describe("problem session routes — scope enforcement", () => {
  it("blocks POST /api/problem-sessions when caller is not in learner's tenant", async () => {
    const intruderApp = await buildApp({
      store: new InMemoryProblemSessionStore(),
      skipAuth: true,
      db: makeDb(),
    });
    intruderApp.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = {
        actorId: "stranger",
        actorRole: "parent",
        tenant: { tenantId: "other-tenant", role: "parent" },
        sourceService: "test",
      };
    });
    await intruderApp.ready();
    const res = await intruderApp.inject({
      method: "POST",
      url: "/api/problem-sessions",
      payload: {
        tenantId: "other-tenant", // body-spoofed tenant
        learnerId: LEARNER_DEFAULT,
        subject: "math",
        source: "baseline",
      },
    });
    expect(res.statusCode).toBe(403);
    await intruderApp.close();
  });

  it("blocks GET /api/problem-sessions/learner/:learnerId/recent for an unrelated caller", async () => {
    const intruderApp = await buildApp({
      store: new InMemoryProblemSessionStore(),
      skipAuth: true,
      db: makeDb(),
    });
    intruderApp.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = {
        actorId: "stranger",
        actorRole: "parent",
        tenant: { tenantId: "other-tenant", role: "parent" },
        sourceService: "test",
      };
    });
    await intruderApp.ready();
    const res = await intruderApp.inject({
      method: "GET",
      url: `/api/problem-sessions/learner/${LEARNER_A}/recent`,
    });
    expect(res.statusCode).toBe(403);
    await intruderApp.close();
  });

  it("overrides body.tenantId with the learner's actual tenantId", async () => {
    // Caller correctly owns the learner but tries to spoof a different tenantId
    // in the body. The fix replaces body.tenantId with the resolved learner's
    // tenantId — the persisted record should carry TENANT_ID, not "spoofed".
    const res = await createSession({ tenantId: "spoofed-tenant" });
    expect(res.statusCode).toBe(201);
    expect(res.json().tenantId).toBe(TENANT_ID);
  });
});
