/**
 * G-074: every problem-session route body / querystring is schema-bounded.
 * G-016: a store (database) failure answers `{ error: "internal_error", ref }`
 * and never the driver's statement text.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";
import { InMemoryProblemSessionStore } from "../services/problem-session-store.js";

const TENANT_ID = "t1";
const PARENT_ID = "parent-1";

/** Learner directory stub: every learner belongs to the test parent. */
function makeDb() {
  return {
    select() {
      return {
        from() {
          return {
            where() {
              return {
                limit: async () => [{ id: "l1", userId: "l1", parentId: PARENT_ID, tenantId: TENANT_ID }],
              };
            },
          };
        },
      };
    },
  } as any;
}

let app: FastifyInstance | undefined;

async function boot(store = new InMemoryProblemSessionStore()) {
  app = await buildApp({ store, skipAuth: true, skipJobs: true, db: makeDb() });
  app.addHook("onRequest", async (req) => {
    (req as any).enterpriseContext = {
      actorId: PARENT_ID,
      actorRole: "parent",
      tenant: { tenantId: TENANT_ID, role: "parent" },
      sourceService: "test",
    };
  });
  await app.ready();
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function createSession(a: FastifyInstance) {
  const res = await a.inject({
    method: "POST",
    url: "/api/problem-sessions",
    payload: { learnerId: "l1", subject: "math", source: "lesson" },
  });
  expect(res.statusCode).toBe(201);
  return res.json().id as string;
}

describe("problem-session-svc schema bounds (G-074)", () => {
  it("limit must be an integer 1-100 (was NaN for limit=abc)", async () => {
    const a = await boot();
    for (const bad of ["abc", "0", "101", "-5"]) {
      const res = await a.inject({ method: "GET", url: `/api/problem-sessions/learner/l1/recent?limit=${bad}` });
      expect(res.statusCode, bad).toBe(400);
    }
    const ok = await a.inject({ method: "GET", url: "/api/problem-sessions/learner/l1/recent?limit=5" });
    expect(ok.statusCode).toBe(200);
    const dflt = await a.inject({ method: "GET", url: "/api/problem-sessions/learner/l1/recent" });
    expect(dflt.statusCode).toBe(200);
  });

  it("rejects unbounded strings, unknown sources and oversized free-form objects", async () => {
    const a = await boot();
    const longSubject = await a.inject({
      method: "POST",
      url: "/api/problem-sessions",
      payload: { learnerId: "l1", subject: "m".repeat(65), source: "lesson" },
    });
    expect(longSubject.statusCode).toBe(400);
    const badSource = await a.inject({
      method: "POST",
      url: "/api/problem-sessions",
      payload: { learnerId: "l1", subject: "math", source: "anything" },
    });
    expect(badSource.statusCode).toBe(400);

    const id = await createSession(a);
    const hugeResponse = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`k${i}`, i]));
    const attempt = await a.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/attempts`,
      payload: { response: hugeResponse, correct: true },
    });
    expect(attempt.statusCode).toBe(400);
    const okAttempt = await a.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/attempts`,
      payload: { response: { answer: "4" }, correct: true, hintCount: 1 },
    });
    expect(okAttempt.statusCode).toBe(201);

    const negativeCount = await a.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/attempts`,
      payload: { response: {}, correct: false, hintCount: -1 },
    });
    expect(negativeCount.statusCode).toBe(400);

    const badSnapshot = await a.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/snapshots`,
      payload: { surfaceId: "s".repeat(129), snapshotType: "ink", snapshot: {} },
    });
    expect(badSnapshot.statusCode).toBe(400);

    const longEventType = await a.inject({
      method: "POST",
      url: `/api/problem-sessions/${id}/events`,
      payload: { eventType: "e".repeat(129) },
    });
    expect(longEventType.statusCode).toBe(400);
  });
});

describe("problem-session-svc 5xx masking (G-016)", () => {
  it("a store failure answers internal_error + ref without the driver message", async () => {
    class FailingStore extends InMemoryProblemSessionStore {
      override async getSession(): Promise<never> {
        throw Object.assign(
          new Error(
            'Failed query: select * from "problem_sessions" where "id" = $1\nparams: learner-secret-id',
          ),
          { code: "57P01" },
        );
      }
    }
    const a = await boot(new FailingStore());
    const res = await a.inject({
      method: "GET",
      url: "/api/problem-sessions/abc",
      headers: { "x-request-id": "ps-ref-1" },
    });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: "internal_error", ref: "ps-ref-1" });
    expect(res.body).not.toMatch(/select|params|learner-secret-id/);
  });
});
