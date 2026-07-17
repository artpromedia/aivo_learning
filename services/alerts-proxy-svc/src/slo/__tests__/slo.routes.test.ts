import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildServer } from "../../index.js";
import { loadChannels } from "../../channels.js";
import { createTestDb, type TestDb } from "./pglite.js";

const DEV_TOKEN = "aivo-internal-dev-token";

let t: TestDb;

beforeEach(async () => {
  t = await createTestDb();
}, 30_000);

afterEach(async () => {
  await t.close();
});

async function server(db: unknown | null) {
  return buildServer({ channels: loadChannels({}), db });
}

describe("SLO routes over Postgres", () => {
  it("lists the dev-seeded SLOs", async () => {
    const app = await server(t.db);
    const res = await app.inject({ method: "GET", url: "/api/alerts/slos" });
    expect(res.statusCode).toBe(200);
    const ids = (res.json().slos as Array<{ id: string }>).map((s) => s.id);
    expect(ids).toContain("slo-api-availability");
    expect(ids).toContain("slo-tutor-latency");
    await app.close();
  });

  it("creates, lists, and updates an SLO", async () => {
    const app = await server(t.db);

    const createRes = await app.inject({
      method: "POST",
      url: "/api/alerts/slos",
      payload: { service: "billing-svc", name: "Billing availability", target: 0.995 },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().slo;
    expect(created.version).toBe(1);
    expect(created.windowDays).toBe(30);

    const listRes = await app.inject({ method: "GET", url: "/api/alerts/slos" });
    expect(
      (listRes.json().slos as Array<{ id: string }>).some((s) => s.id === created.id),
    ).toBe(true);

    const putRes = await app.inject({
      method: "PUT",
      url: `/api/alerts/slos/${created.id}`,
      payload: { name: "Billing availability v2", target: 0.999, version: created.version },
    });
    expect(putRes.statusCode).toBe(200);
    expect(putRes.json().slo).toMatchObject({
      name: "Billing availability v2",
      target: 0.999,
      version: 2,
    });
    await app.close();
  });

  it("validates create payloads", async () => {
    const app = await server(t.db);
    const missing = await app.inject({ method: "POST", url: "/api/alerts/slos", payload: {} });
    expect(missing.statusCode).toBe(400);
    const badTarget = await app.inject({
      method: "POST",
      url: "/api/alerts/slos",
      payload: { service: "x", name: "y", target: 2 },
    });
    expect(badTarget.statusCode).toBe(400);
    await app.close();
  });

  it("returns 404 for updates to unknown SLOs", async () => {
    const app = await server(t.db);
    const res = await app.inject({
      method: "PUT",
      url: "/api/alerts/slos/slo_missing",
      payload: { name: "nope" },
    });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it("returns 409 on a stale version (body.version and If-Match)", async () => {
    const app = await server(t.db);
    const created = (
      await app.inject({
        method: "POST",
        url: "/api/alerts/slos",
        payload: { service: "svc-409", name: "conflicted", target: 0.99 },
      })
    ).json().slo;

    const winner = await app.inject({
      method: "PUT",
      url: `/api/alerts/slos/${created.id}`,
      payload: { name: "winner", version: 1 },
    });
    expect(winner.statusCode).toBe(200);

    const staleBody = await app.inject({
      method: "PUT",
      url: `/api/alerts/slos/${created.id}`,
      payload: { name: "loser", version: 1 },
    });
    expect(staleBody.statusCode).toBe(409);
    expect(staleBody.json().error).toBe("CONFLICT");

    const staleHeader = await app.inject({
      method: "PUT",
      url: `/api/alerts/slos/${created.id}`,
      headers: { "if-match": '"1"' },
      payload: { name: "loser-2" },
    });
    expect(staleHeader.statusCode).toBe(409);

    const freshHeader = await app.inject({
      method: "PUT",
      url: `/api/alerts/slos/${created.id}`,
      headers: { "if-match": '"2"' },
      payload: { name: "second-winner" },
    });
    expect(freshHeader.statusCode).toBe(200);
    expect(freshHeader.json().slo.version).toBe(3);
    await app.close();
  });
});

describe("observation ingest + budget math", () => {
  it("rejects observations without the service token", async () => {
    const app = await server(t.db);
    const res = await app.inject({
      method: "POST",
      url: "/api/alerts/observations",
      payload: { service: "svc", goodDelta: 1, badDelta: 0 },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("rejects invalid observation payloads", async () => {
    const app = await server(t.db);
    const cases = [
      {},
      { service: "" },
      { service: "svc", goodDelta: -1 },
      { service: "svc", goodDelta: 1.5 },
      { service: "svc", goodDelta: 0, badDelta: 0 },
      { service: "svc", goodDelta: "10" },
      { service: "svc", goodDelta: 1, tenantId: 42 },
    ];
    for (const payload of cases) {
      const res = await app.inject({
        method: "POST",
        url: "/api/alerts/observations",
        headers: { "x-service-token": DEV_TOKEN },
        payload,
      });
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
    await app.close();
  });

  it("accumulates observations and exposes the budget math", async () => {
    const app = await server(t.db);
    const created = (
      await app.inject({
        method: "POST",
        url: "/api/alerts/slos",
        payload: { service: "checkout-svc", name: "Checkout availability", target: 0.99 },
      })
    ).json().slo;

    // 99,000 good / 1,000 bad → SLI 0.99; error budget = 100,000 * 0.01 = 1,000.
    const first = await app.inject({
      method: "POST",
      url: "/api/alerts/observations",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { service: "checkout-svc", goodDelta: 99_000, badDelta: 500 },
    });
    expect(first.statusCode).toBe(202);
    const second = await app.inject({
      method: "POST",
      url: "/api/alerts/observations",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { service: "checkout-svc", goodDelta: 0, badDelta: 500 },
    });
    expect(second.statusCode).toBe(202);
    expect(second.json().window).toEqual({
      service: "checkout-svc",
      tenantId: null,
      goodEvents: 99_000,
      badEvents: 1_000,
    });

    const budgetRes = await app.inject({
      method: "GET",
      url: `/api/alerts/budget?sloId=${created.id}`,
    });
    expect(budgetRes.statusCode).toBe(200);
    const [budget] = budgetRes.json().budgets;
    expect(budget).toMatchObject({
      sloId: created.id,
      service: "checkout-svc",
      target: 0.99,
      totalEvents: 100_000,
      errorBudget: 1_000,
      consumed: 1_000,
      remaining: 0,
      consumedFraction: 1,
      observedSli: 0.99,
      burnRate: 1,
    });

    const missing = await app.inject({
      method: "GET",
      url: "/api/alerts/budget?service=never-seen-svc",
    });
    expect(missing.statusCode).toBe(404);
    await app.close();
  });

  it("aggregates tenant health from the seeded windows", async () => {
    const app = await server(t.db);
    const res = await app.inject({ method: "GET", url: "/api/alerts/health-tenant" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    // Seeded: api-gateway healthy (0.9998 ≥ 0.999), tutor exactly at target.
    expect(["healthy", "at_risk", "breaching"]).toContain(body.overall);
    expect(body.signals.length).toBeGreaterThanOrEqual(2);
    const api = body.signals.find((s: { service: string }) => s.service === "api-gateway");
    expect(api.status).toBe("healthy");
    await app.close();
  });
});

describe("fail-closed behavior without a database", () => {
  it("SLO, budget, tenant-health, and observation routes return 503", async () => {
    const app = await server(null);
    const cases: Array<{ method: "GET" | "POST" | "PUT"; url: string; payload?: object; headers?: Record<string, string> }> = [
      { method: "GET", url: "/api/alerts/slos" },
      { method: "POST", url: "/api/alerts/slos", payload: { service: "x", name: "y", target: 0.9 } },
      { method: "PUT", url: "/api/alerts/slos/slo-x", payload: { name: "z" } },
      { method: "GET", url: "/api/alerts/budget?service=x" },
      { method: "GET", url: "/api/alerts/health-tenant" },
      {
        method: "POST",
        url: "/api/alerts/observations",
        payload: { service: "x", goodDelta: 1, badDelta: 0 },
        headers: { "x-service-token": DEV_TOKEN },
      },
    ];
    for (const c of cases) {
      const res = await app.inject({
        method: c.method,
        url: c.url,
        payload: c.payload,
        headers: c.headers,
      });
      expect(res.statusCode, `${c.method} ${c.url}`).toBe(503);
      expect(res.json()).toEqual({ error: "persistence unavailable" });
    }
    // token check still precedes the 503 for the internal ingest route
    const unauth = await app.inject({
      method: "POST",
      url: "/api/alerts/observations",
      payload: { service: "x", goodDelta: 1 },
    });
    expect(unauth.statusCode).toBe(401);
    // webhook intake stays available (no persistence dependency)
    const webhook = await app.inject({
      method: "POST",
      url: "/api/alerts/webhook",
      payload: { alerts: [] },
    });
    expect(webhook.statusCode).toBe(200);
    await app.close();
  });
});
