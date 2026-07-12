/**
 * /api/internal/reports/dsar — service-token auth, fail-closed behavior, and
 * the open/closed lifecycle counting (fulfilled | rejected are terminal).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { dsarRequests } from "@aivo/db";
import { registerInternalReportsRoutes } from "../routes/internal-reports.js";

const TENANT = "11111111-1111-4111-8111-111111111111";

function fakeDb(rows: unknown[]) {
  return {
    select() {
      const q: any = {
        _rows: [] as unknown[],
        from(table: unknown) {
          q._rows = table === dsarRequests ? rows : [];
          return q;
        },
        where() {
          return q;
        },
        then(resolve: any, reject: any) {
          return Promise.resolve(q._rows).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

async function appWith(db: unknown) {
  const app = Fastify({ logger: false });
  registerInternalReportsRoutes(app as any, db);
  await app.ready();
  return app;
}

const url = `/api/internal/reports/dsar?tenantId=${TENANT}`;
const authed = { authorization: "Bearer unit-test-token" };

describe("GET /api/internal/reports/dsar", () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
  });
  afterEach(() => {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("401s without the token; 400s without tenantId; 503s without a db", async () => {
    const app = await appWith(fakeDb([]));
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "GET", url: "/api/internal/reports/dsar", headers: authed })).statusCode,
    ).toBe(400);
    await app.close();
    const noDb = await appWith(null);
    expect((await noDb.inject({ method: "GET", url, headers: authed })).statusCode).toBe(503);
    await noDb.close();
  });

  it("counts terminal statuses as closed and every other stage as open", async () => {
    const app = await appWith(
      fakeDb([
        { status: "intake" },
        { status: "identity_verification" },
        { status: "fulfilling" },
        { status: "fulfilled" },
        { status: "fulfilled" },
        { status: "rejected" },
      ]),
    );
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.json()).toEqual({ tenantId: TENANT, dsarOpen: 3, dsarClosed: 3 });
    await app.close();
  });

  it("returns real zeros for a tenant with no requests", async () => {
    const app = await appWith(fakeDb([]));
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.json()).toEqual({ tenantId: TENANT, dsarOpen: 0, dsarClosed: 0 });
    await app.close();
  });
});
