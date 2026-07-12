/**
 * /api/internal/reports/sis-health — service-token auth, fail-closed
 * behavior, and the SIS status mapping (not_connected / healthy / degraded /
 * failed, with sisLastSyncAt = latest succeeded import or real null).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { enterpriseSisConnections, enterpriseSisImportJobs } from "@aivo/db";
import { registerInternalReportsRoutes } from "../routes/internal-reports.js";

const TENANT = "11111111-1111-4111-8111-111111111111";

function fakeDb(rowsByTable: Map<unknown, unknown[]>) {
  return {
    select() {
      const q: any = {
        _rows: [] as unknown[],
        from(table: unknown) {
          q._rows = rowsByTable.get(table) ?? [];
          return q;
        },
        where() {
          return q;
        },
        orderBy() {
          return q;
        },
        limit(n: number) {
          q._rows = q._rows.slice(0, n);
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

const url = `/api/internal/reports/sis-health?tenantId=${TENANT}`;
const authed = { authorization: "Bearer unit-test-token" };

describe("GET /api/internal/reports/sis-health", () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
  });
  afterEach(() => {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("401s without the service token and 400s without tenantId", async () => {
    const app = await appWith(fakeDb(new Map()));
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "GET", url: "/api/internal/reports/sis-health", headers: authed })).statusCode,
    ).toBe(400);
    await app.close();
  });

  it("503s fail-closed without a database", async () => {
    const app = await appWith(null);
    expect((await app.inject({ method: "GET", url, headers: authed })).statusCode).toBe(503);
    await app.close();
  });

  it("not_connected with a real null sisLastSyncAt when no connection exists", async () => {
    const app = await appWith(fakeDb(new Map([[enterpriseSisConnections, []]])));
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.json()).toEqual({ tenantId: TENANT, sisLastSyncAt: null, sisStatus: "not_connected" });
    await app.close();
  });

  it("healthy with the latest succeeded completedAt when the last job succeeded", async () => {
    const older = new Date("2026-07-01T00:00:00.000Z");
    const latest = new Date("2026-07-11T09:00:00.000Z");
    const app = await appWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [enterpriseSisConnections, [{ status: "active" }]],
          [
            enterpriseSisImportJobs,
            [
              { status: "succeeded", completedAt: latest },
              { status: "succeeded", completedAt: older },
            ],
          ],
        ]),
      ),
    );
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.json()).toEqual({
      tenantId: TENANT,
      sisLastSyncAt: latest.toISOString(),
      sisStatus: "healthy",
    });
    await app.close();
  });

  it("failed when the most recent finished job failed", async () => {
    const app = await appWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [enterpriseSisConnections, [{ status: "active" }]],
          [
            enterpriseSisImportJobs,
            [
              { status: "failed", completedAt: new Date("2026-07-11T00:00:00.000Z") },
              { status: "succeeded", completedAt: new Date("2026-07-01T00:00:00.000Z") },
            ],
          ],
        ]),
      ),
    );
    const res = await app.inject({ method: "GET", url, headers: authed });
    const body = res.json() as { sisStatus: string; sisLastSyncAt: string };
    expect(body.sisStatus).toBe("failed");
    // Last *succeeded* sync is still reported truthfully.
    expect(body.sisLastSyncAt).toBe("2026-07-01T00:00:00.000Z");
    await app.close();
  });

  it("degraded when connected but never completed a sync", async () => {
    const app = await appWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [enterpriseSisConnections, [{ status: "active" }]],
          [enterpriseSisImportJobs, [{ status: "running", completedAt: null }]],
        ]),
      ),
    );
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.json()).toEqual({ tenantId: TENANT, sisLastSyncAt: null, sisStatus: "degraded" });
    await app.close();
  });
});
