/**
 * /api/internal/reports/incident-frequency — service-token auth and the
 * month/severity aggregation over the status-page repository (critical →
 * sev1, major → sev2).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import {
  InMemoryStatusPageRepository,
  setStatusRepo,
  spId,
} from "../statuspage/repository.js";
import type { StatusIncident } from "../statuspage/types.js";
import { registerInternalReportsRoutes } from "../routes/internal-reports.js";

let repo: InMemoryStatusPageRepository;

async function seedIncident(
  partial: Partial<StatusIncident> & Pick<StatusIncident, "impact" | "createdAt">,
): Promise<void> {
  const id = spId("inc");
  await repo.createIncident({
    id,
    title: `test-${id}`,
    lifecycle: "resolved",
    affectedComponentIds: [],
    affectedTenants: [],
    postmortemUrl: null,
    createdBy: "test",
    autoCreated: false,
    updatedAt: partial.createdAt,
    resolvedAt: partial.createdAt,
    ...partial,
  } as StatusIncident);
}

async function buildTestApp() {
  const app = Fastify({ logger: false });
  registerInternalReportsRoutes(app as any);
  await app.ready();
  return app;
}

const url = "/api/internal/reports/incident-frequency";
const authed = { authorization: "Bearer unit-test-token" };

describe("GET /api/internal/reports/incident-frequency", () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
    // Fresh, unseeded repository so the aggregation starts from zero.
    repo = new InMemoryStatusPageRepository();
    setStatusRepo(repo);
  });
  afterEach(() => {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("401s without the token; 503s fail-closed when unset", async () => {
    const app = await buildTestApp();
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(401);
    delete process.env.INTERNAL_SERVICE_TOKEN;
    expect((await app.inject({ method: "GET", url, headers: authed })).statusCode).toBe(503);
    await app.close();
  });

  it("aggregates incidents by month with the impact → sev mapping", async () => {
    await seedIncident({ impact: "critical", createdAt: "2026-06-02T10:00:00.000Z" });
    await seedIncident({ impact: "major", createdAt: "2026-06-20T10:00:00.000Z" });
    await seedIncident({ impact: "minor", createdAt: "2026-06-25T10:00:00.000Z" });
    await seedIncident({ impact: "major", createdAt: "2026-07-01T10:00:00.000Z" });
    const app = await buildTestApp();
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      rows: [
        { month: "2026-06", count: 3, sev1: 1, sev2: 1 },
        { month: "2026-07", count: 1, sev1: 0, sev2: 1 },
      ],
    });
    await app.close();
  });

  it("returns an empty series when there are no incidents (real zero)", async () => {
    const app = await buildTestApp();
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.json()).toEqual({ rows: [] });
    await app.close();
  });
});
