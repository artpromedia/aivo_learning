/**
 * /api/internal/reports/interventions — service-token auth, fail-closed
 * behavior, and the tenant-scoped interventions count (learners join).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { resolveServiceIdentity } from "@aivo/security";
import { registerInternalReportsRoutes } from "../routes/internal-reports.js";

const TENANT = "11111111-1111-4111-8111-111111111111";

function fakeDb(countValue: number) {
  return {
    select() {
      const q: any = {
        from() {
          return q;
        },
        innerJoin() {
          return q;
        },
        where() {
          return q;
        },
        then(resolve: any, reject: any) {
          return Promise.resolve([{ n: countValue }]).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

async function appWith(db: unknown) {
  const app = Fastify({ logger: false });
  // Mirror the production auth hook's service-identity resolution: a valid
  // x-service-token + x-internal-service yields actorRole "service".
  app.addHook("onRequest", async (req, reply) => {
    const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, {
      audience: "recommendation-svc",
    });
    if (resolved.kind === "invalid") {
      return reply.code(401).send({ error: "Invalid service credential" });
    }
    if (resolved.kind === "service") {
      req.enterpriseContext = {
        requestId: "test",
        actorId: resolved.identity.actorId,
        actorRole: "service",
        serviceName: resolved.identity.serviceName,
      } as never;
    }
  });
  registerInternalReportsRoutes(app as any, db);
  await app.ready();
  return app;
}

const SERVICE_HEADERS = {
  "x-service-token": "unit-test-token",
  "x-internal-service": "reports-svc",
};

const url = `/api/internal/reports/interventions?tenantId=${TENANT}`;

describe("GET /api/internal/reports/interventions", () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
  });
  afterEach(() => {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("401s without the service token", async () => {
    const app = await appWith(fakeDb(0));
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(401);
    await app.close();
  });

  it("503s fail-closed without a database", async () => {
    const app = await appWith(null);
    const res = await app.inject({
      method: "GET",
      url,
      headers: SERVICE_HEADERS,
    });
    expect(res.statusCode).toBe(503);
    await app.close();
  });

  it("returns the tenant's intervention count (x-service-token path)", async () => {
    const app = await appWith(fakeDb(7));
    const res = await app.inject({
      method: "GET",
      url,
      headers: SERVICE_HEADERS,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ tenantId: TENANT, interventions: 7 });
    await app.close();
  });

  it("400s without tenantId", async () => {
    const app = await appWith(fakeDb(0));
    const res = await app.inject({
      method: "GET",
      url: "/api/internal/reports/interventions",
      headers: SERVICE_HEADERS,
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});
