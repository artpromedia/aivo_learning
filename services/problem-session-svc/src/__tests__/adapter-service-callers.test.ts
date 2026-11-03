/**
 * Every adapter that writes to the problem-session ledger calls it as an
 * internal service through @aivo/security callInternalService, and the
 * REAL enterprise auth hook (no skipAuth) must accept each one:
 *
 *   - tutor-svc      homework create / lookup / complete
 *   - learning-svc   lesson create + surface-telemetry relay (lookup, events)
 *   - assessment-svc baseline create
 *
 * The hook keys on the verified token + audience, not on a caller-name
 * allowlist; the per-learner tenant scope check does the rest. This pins
 * that contract for each caller name, and that the hook stays closed to a
 * credential-less call, a wrong audience and a wrong token.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { internalServiceHeaders } from "@aivo/security";
import { buildApp } from "../server.js";
import { InMemoryProblemSessionStore } from "../services/problem-session-store.js";

const LEARNER = "learner-adapters";
const TENANT = "tenant-adapters";

function db() {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: LEARNER, userId: LEARNER, parentId: "parent-adapters", tenantId: TENANT }],
        }),
      }),
    }),
  } as any;
}

const callerHeaders = (serviceName: string, tenantId = TENANT) =>
  internalServiceHeaders({ serviceName, audience: "problem-session-svc", tenantId });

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

const CALLERS = [
  { serviceName: "tutor-svc", source: "homework" },
  { serviceName: "learning-svc", source: "lesson" },
  { serviceName: "assessment-svc", source: "baseline" },
] as const;

describe("problem-session ledger — adapter service callers", () => {
  for (const { serviceName, source } of CALLERS) {
    it(`accepts ${serviceName}'s internal-service envelope on create, lookup and event append`, async () => {
      const created = await app.inject({
        method: "POST",
        url: "/api/problem-sessions",
        headers: callerHeaders(serviceName),
        payload: { tenantId: TENANT, learnerId: LEARNER, subject: "math", source, sourceSessionId: `${source}-1` },
      });
      expect(created.statusCode).toBe(201);
      expect(created.json().tenantId).toBe(TENANT);

      const recent = await app.inject({
        method: "GET",
        url: `/api/problem-sessions/learner/${LEARNER}/recent?limit=5`,
        headers: callerHeaders(serviceName),
      });
      expect(recent.statusCode).toBe(200);
      expect(recent.json().sessions.map((s: { id: string }) => s.id)).toContain(created.json().id);

      const event = await app.inject({
        method: "POST",
        url: `/api/problem-sessions/${created.json().id}/events`,
        headers: callerHeaders(serviceName),
        payload: { eventType: "scratchpad_erased", payload: {} },
      });
      expect(event.statusCode).toBe(201);
    });
  }

  it("still refuses a credential-less create (the historic adapter call)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/problem-sessions",
      headers: { "content-type": "application/json" },
      payload: { tenantId: TENANT, learnerId: LEARNER, subject: "math", source: "lesson" },
    });
    expect(res.statusCode).toBe(401);
    expect(await store.listRecentForLearner(LEARNER)).toHaveLength(0);
  });

  it("refuses a token addressed to another audience", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/problem-sessions",
      headers: internalServiceHeaders({ serviceName: "learning-svc", audience: "recommendation-svc", tenantId: TENANT }),
      payload: { tenantId: TENANT, learnerId: LEARNER, subject: "math", source: "lesson" },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().reason).toBe("service_audience_mismatch");
  });

  it("refuses a wrong service token", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/problem-sessions",
      headers: { ...callerHeaders("assessment-svc"), "x-service-token": "not-the-secret" },
      payload: { tenantId: TENANT, learnerId: LEARNER, subject: "math", source: "baseline" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("refuses a service caller scoped to another tenant", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/problem-sessions",
      headers: callerHeaders("learning-svc", "another-tenant"),
      payload: { tenantId: "another-tenant", learnerId: LEARNER, subject: "math", source: "lesson" },
    });
    expect(res.statusCode).toBe(403);
  });
});
