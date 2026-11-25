/**
 * ServiceDataSource — production wiring tests with an injected fetch.
 *
 * A canned "service mesh" answers the owning services' internal endpoints so
 * the fan-out, join, auth header, tenant scoping, validation, retry and
 * fail-closed behaviors are all exercised without live services.
 */
import { describe, expect, it } from "vitest";
import { executeRun, prepareRun } from "../src/runners/engine.js";
import { InMemoryReportsRepository } from "../src/repository.js";
import { tenantGrowth, incidentFrequency } from "../src/registry/platform.reports.js";
import { ServiceDataSource, ReportSourceUnavailableError } from "../src/registry/data-source.js";
import type { FetchLike } from "../src/registry/internal-client.js";

const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const S1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

interface SeenRequest {
  url: string;
  auth: string | undefined;
}

function meshFetch(seen: SeenRequest[] = []): FetchLike {
  return async (url, init) => {
    seen.push({ url, auth: init?.headers?.authorization });
    const u = new URL(url);
    const tenantId = u.searchParams.get("tenantId");
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

    switch (u.pathname) {
      case "/api/internal/reports/tenants":
        return json({
          rows: [
            { tenantId: T1, tenantName: "Northside District", tenantCreatedAt: "2025-01-05T00:00:00.000Z", districtId: T1, schoolId: S1, name: "Northside Elementary", createdAt: "2025-01-05T00:00:00.000Z" },
            { tenantId: T2, tenantName: "Harbor Family", tenantCreatedAt: "2026-03-01T00:00:00.000Z", districtId: T2, schoolId: T2, name: "Harbor Family", createdAt: "2026-03-01T00:00:00.000Z" },
          ],
        });
      case "/api/internal/reports/subscriptions":
        return json(
          tenantId === T1
            ? { tenantId, plan: "enterprise", mrrUsd: 2495, seatsLicensed: 500, seatsActive: 437 }
            : { tenantId, plan: "pro", mrrUsd: 39.99, seatsLicensed: 1, seatsActive: 1 },
        );
      case "/api/internal/reports/engagement":
        return json({ tenantId, dau: 10, wau: 40, mau: 90, learningMinutes: 1234, attendanceProxyPct: 78 });
      case "/api/internal/reports/enrollment":
        return json({ tenantId, enrollment: tenantId === T1 ? 437 : 1 });
      case "/api/internal/reports/sis-health":
        return json(
          tenantId === T1
            ? { tenantId, sisLastSyncAt: "2026-07-11T09:00:00.000Z", sisStatus: "healthy" }
            : { tenantId, sisLastSyncAt: null, sisStatus: "not_connected" },
        );
      case "/api/internal/reports/dsar":
        return json({ tenantId, dsarOpen: 1, dsarClosed: 12 });
      case "/api/internal/reports/interventions":
        return json({ tenantId, interventions: 3 });
      case "/api/internal/reports/incident-frequency":
        return json({ rows: [{ month: "2026-06", count: 2, sev1: 1, sev2: 1 }] });
      default:
        return new Response("not found", { status: 404 });
    }
  };
}

function source(fetchImpl: FetchLike): ServiceDataSource {
  return new ServiceDataSource({ fetchImpl, token: "test-token", retries: 0 });
}

describe("ServiceDataSource.tenants — real fan-out and join", () => {
  it("joins per-tenant facts onto every school row", async () => {
    const seen: SeenRequest[] = [];
    const rows = await source(meshFetch(seen)).tenants();
    expect(rows).toHaveLength(2);

    const north = rows.find((r) => r.schoolId === S1)!;
    expect(north.tenantId).toBe(T1);
    expect(north.plan).toBe("enterprise");
    expect(north.mrrUsd).toBe(2495);
    expect(north.seatsLicensed).toBe(500);
    expect(north.enrollment).toBe(437);
    expect(north.sisStatus).toBe("healthy");
    expect(north.dsarClosed).toBe(12);
    expect(north.interventions).toBe(3);
    expect(north.learningMinutes).toBe(1234);

    const family = rows.find((r) => r.tenantId === T2)!;
    expect(family.schoolId).toBe(T2); // school-less tenant appears once
    expect(family.sisLastSyncAt).toBeNull(); // real "never synced", not fabricated
    expect(family.sisStatus).toBe("not_connected");
  });

  it("sends the service token and tenant-scoped query strings", async () => {
    const seen: SeenRequest[] = [];
    await source(meshFetch(seen)).tenants();
    expect(seen.length).toBeGreaterThan(1);
    for (const req of seen) {
      expect(req.auth).toBe("Bearer test-token");
    }
    const scoped = seen.filter((r) => r.url.includes("tenantId="));
    // 6 per-tenant sources × 2 tenants.
    expect(scoped).toHaveLength(12);
    expect(scoped.every((r) => r.url.includes(`tenantId=${T1}`) || r.url.includes(`tenantId=${T2}`))).toBe(true);
  });

  it("fails loudly when one per-tenant source is down — no partial/zero rows", async () => {
    const mesh = meshFetch();
    const broken: FetchLike = async (url, init) => {
      if (new URL(url).pathname === "/api/internal/reports/dsar") {
        return new Response("boom", { status: 503 });
      }
      return mesh(url, init);
    };
    await expect(source(broken).tenants()).rejects.toBeInstanceOf(ReportSourceUnavailableError);
    await expect(source(broken).tenants()).rejects.toThrow(/data-governance-svc/);
  });

  it("rejects an invalid payload shape instead of coercing it", async () => {
    const mesh = meshFetch();
    const malformed: FetchLike = async (url, init) => {
      if (new URL(url).pathname === "/api/internal/reports/engagement") {
        return new Response(JSON.stringify({ tenantId: "x", dau: "lots" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return mesh(url, init);
    };
    await expect(source(malformed).tenants()).rejects.toThrow(/invalid response shape|expected finite number/);
  });

  it("retries a transient 5xx and succeeds", async () => {
    const mesh = meshFetch();
    let failures = 1;
    const flaky: FetchLike = async (url, init) => {
      if (new URL(url).pathname === "/api/internal/reports/enrollment" && failures-- > 0) {
        return new Response("blip", { status: 500 });
      }
      return mesh(url, init);
    };
    const src = new ServiceDataSource({ fetchImpl: flaky, token: "test-token", retries: 2 });
    const rows = await src.tenants();
    expect(rows).toHaveLength(2);
  });
});

describe("ServiceDataSource.incidents", () => {
  it("returns the validated incident-frequency series", async () => {
    const rows = await source(meshFetch()).incidents();
    expect(rows).toEqual([{ month: "2026-06", count: 2, sev1: 1, sev2: 1 }]);
  });

  it("fails loudly when status-page-svc is down", async () => {
    const down: FetchLike = async () => new Response("down", { status: 503 });
    await expect(source(down).incidents()).rejects.toThrow(/status-page-svc/);
  });
});

describe("engine end-to-end over the injected mesh", () => {
  it("runs a registered tenant report against ServiceDataSource", async () => {
    const repo = new InMemoryReportsRepository();
    const input = {
      def: tenantGrowth,
      rawParams: { sinceDays: 10_000 },
      tenantId: null,
      allowedTenantIds: [T1, T2],
      callerScope: "platform" as const,
      requestedBy: "p1",
      repo,
      dataSource: source(meshFetch()),
    };
    const prepared = prepareRun(input);
    if (!prepared.ok) throw new Error("prepare failed");
    const run = await executeRun(input, prepared);
    expect(run.status).toBe("succeeded");
    expect(run.rowCount).toBe(2);
  });

  it("runs the incident report against ServiceDataSource", async () => {
    const repo = new InMemoryReportsRepository();
    const input = {
      def: incidentFrequency,
      rawParams: {},
      tenantId: null,
      allowedTenantIds: [T1, T2],
      callerScope: "platform" as const,
      requestedBy: "p1",
      repo,
      dataSource: source(meshFetch()),
    };
    const prepared = prepareRun(input);
    if (!prepared.ok) throw new Error("prepare failed");
    const run = await executeRun(input, prepared);
    expect(run.status).toBe("succeeded");
    expect(run.rowCount).toBe(1);
  });
});
