/**
 * E3(b) — `/api/problem-sessions/:id/complete` as the homework owner
 * (tutor-svc) calls it: service-authenticated through the REAL enterprise
 * auth hook, and idempotent, so a replayed homework completion neither
 * re-stamps completedAt nor re-runs the signal emitter.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { internalServiceHeaders } from "@aivo/security";
import { buildApp } from "../server.js";
import { InMemoryProblemSessionStore } from "../services/problem-session-store.js";

const LEARNER = "learner-e3b";
const TENANT = "tenant-e3b";

function db() {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: LEARNER, userId: LEARNER, parentId: "parent-e3b", tenantId: TENANT }],
        }),
      }),
    }),
  } as any;
}

/** Exactly what tutor-svc sends (src/lib/problem-session-ledger.ts), with
 *  its `{}` JSON body — a JSON content-type with an EMPTY body is a Fastify
 *  400, so the caller must send `{}`. */
const tutorHeaders = (tenantId = TENANT) =>
  internalServiceHeaders({ serviceName: "tutor-svc", audience: "problem-session-svc", tenantId });

let app: FastifyInstance;
let store: InMemoryProblemSessionStore;

beforeEach(async () => {
  store = new InMemoryProblemSessionStore();
  // Auth hook ON: no skipAuth.
  app = await buildApp({ store, db: db(), skipJobs: true });
  await app.ready();
});

afterEach(async () => {
  await app.close();
});

describe("complete — service caller", () => {
  it("accepts tutor-svc's service headers and refuses an unauthenticated call", async () => {
    const session = await store.createSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      subject: "math",
      source: "homework",
      sourceSessionId: "hw-1",
    });
    const anon = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${session.id}/complete`,
    });
    expect(anon.statusCode).toBe(401);
    const res = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${session.id}/complete`,
      headers: tutorHeaders(),
      payload: {},
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe("completed");
  });

  it("refuses a service caller scoped to another tenant", async () => {
    const session = await store.createSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      subject: "math",
      source: "homework",
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${session.id}/complete`,
      headers: tutorHeaders("another-tenant"),
      payload: {},
    });
    expect(res.statusCode).toBe(403);
  });

  it("is idempotent: a replay keeps the first completedAt and does not re-complete", async () => {
    const session = await store.createSession({
      tenantId: TENANT,
      learnerId: LEARNER,
      subject: "math",
      source: "homework",
    });
    let completeCalls = 0;
    const original = store.completeSession.bind(store);
    store.completeSession = async (id: string) => {
      completeCalls += 1;
      return original(id);
    };
    const first = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${session.id}/complete`,
      headers: tutorHeaders(),
      payload: {},
    });
    await new Promise((r) => setTimeout(r, 15));
    const replay = await app.inject({
      method: "POST",
      url: `/api/problem-sessions/${session.id}/complete`,
      headers: tutorHeaders(),
      payload: {},
    });
    expect(first.statusCode).toBe(200);
    expect(replay.statusCode).toBe(200);
    expect(replay.json().completedAt).toBe(first.json().completedAt);
    expect(completeCalls).toBe(1);
  });
});
