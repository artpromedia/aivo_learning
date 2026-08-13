/**
 * HTTP source client for the Ed-Fi SEDM 6.1 adapter: reads iep-svc's REAL
 * routes only (never invents an endpoint), presents the audited
 * `x-support-reason` drilldown header iep-svc's own admin-drilldown gate
 * requires. `getIdeaEvents`/`getServiceDeliveries` now hit real
 * learner-scoped routes (`listIepLearnerIdeaEvents` /
 * `listIepLearnerServiceDeliveries`), exactly like every other method here.
 */
import { describe, expect, it } from "vitest";
import { createHttpEdFiSedmSourceClient } from "../connectors/edfi_sedm/source-client.js";

function fakeFetch(script: Record<string, { status: number; body: unknown }>) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const impl = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), headers: (init?.headers as Record<string, string>) ?? {} });
    const path = new URL(String(url)).pathname;
    const entry = script[path];
    if (!entry) throw new Error(`unscripted path: ${path}`);
    return new Response(JSON.stringify(entry.body), { status: entry.status });
  }) as typeof fetch;
  return { impl, calls };
}

describe("createHttpEdFiSedmSourceClient", () => {
  it("getPlan calls the real GET /api/iep/plans/:planId route with a Bearer token + support-reason header", async () => {
    const { impl, calls } = fakeFetch({
      "/api/iep/plans/plan-1": { status: 200, body: { id: "plan-1", learnerId: "lrn-1" } },
    });
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "https://iep.example",
      fetchImpl: impl,
      getAuthToken: async (tenantId) => `token-for-${tenantId}`,
    });

    const result = await client.getPlan("tnt-1", "plan-1");
    expect(result).toEqual({ ok: true, data: { id: "plan-1", learnerId: "lrn-1" } });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://iep.example/api/iep/plans/plan-1");
    expect(calls[0]!.headers.authorization).toBe("Bearer token-for-tnt-1");
    expect(calls[0]!.headers["x-support-reason"]).toBe("edfi_sedm_61_export");
  });

  it("getVersion calls GET /api/iep/versions/:versionId (the assembled-content route)", async () => {
    const { impl, calls } = fakeFetch({
      "/api/iep/versions/ver-1": {
        status: 200,
        body: { id: "ver-1", versionNumber: 3, content: { goals: [], servicePrescriptions: [] } },
      },
    });
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "https://iep.example",
      fetchImpl: impl,
      getAuthToken: async () => "t",
    });
    const result = await client.getVersion("tnt-1", "ver-1");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.versionNumber).toBe(3);
    expect(calls[0]!.url).toBe("https://iep.example/api/iep/versions/ver-1");
  });

  it("getVersionGoals calls GET /api/iep/versions/:versionId/goals", async () => {
    const { impl, calls } = fakeFetch({
      "/api/iep/versions/ver-1/goals": { status: 200, body: [{ id: "goal-1" }] },
    });
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "https://iep.example",
      fetchImpl: impl,
      getAuthToken: async () => "t",
    });
    const result = await client.getVersionGoals("tnt-1", "ver-1");
    expect(result).toEqual({ ok: true, data: [{ id: "goal-1" }] });
    expect(calls[0]!.url).toBe("https://iep.example/api/iep/versions/ver-1/goals");
  });

  it("surfaces a non-2xx response as a typed failure instead of throwing", async () => {
    const { impl } = fakeFetch({ "/api/iep/plans/missing": { status: 404, body: { error: "Not found" } } });
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "https://iep.example",
      fetchImpl: impl,
      getAuthToken: async () => "t",
    });
    const result = await client.getPlan("tnt-1", "missing");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(404);
  });

  it("getIdeaEvents calls the real GET /api/iep/learners/:learnerId/idea-events route with a Bearer token + support-reason header", async () => {
    const { impl, calls } = fakeFetch({
      "/api/iep/learners/lrn-1/idea-events": {
        status: 200,
        body: [{ id: "evt-1", learnerId: "lrn-1", eventType: "referral", occurredAt: "2025-09-02T13:00:00Z" }],
      },
    });
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "https://iep.example",
      fetchImpl: impl,
      getAuthToken: async (tenantId) => `token-for-${tenantId}`,
    });

    const result = await client.getIdeaEvents("tnt-1", "lrn-1");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toHaveLength(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://iep.example/api/iep/learners/lrn-1/idea-events");
    expect(calls[0]!.headers.authorization).toBe("Bearer token-for-tnt-1");
    expect(calls[0]!.headers["x-support-reason"]).toBe("edfi_sedm_61_export");
  });

  it("getIdeaEvents surfaces a non-2xx response as a typed failure instead of throwing", async () => {
    const { impl } = fakeFetch({
      "/api/iep/learners/lrn-forbidden/idea-events": { status: 403, body: { error: "Forbidden" } },
    });
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "https://iep.example",
      fetchImpl: impl,
      getAuthToken: async () => "t",
    });
    const result = await client.getIdeaEvents("tnt-1", "lrn-forbidden");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(403);
  });

  it("getServiceDeliveries calls the real GET /api/iep/learners/:learnerId/service-deliveries route with a Bearer token + support-reason header", async () => {
    const { impl, calls } = fakeFetch({
      "/api/iep/learners/lrn-1/service-deliveries": {
        status: 200,
        body: [{ id: "svc-1", learnerId: "lrn-1", servicePrescriptionId: "rx-1", outcome: "delivered" }],
      },
    });
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "https://iep.example",
      fetchImpl: impl,
      getAuthToken: async (tenantId) => `token-for-${tenantId}`,
    });

    const result = await client.getServiceDeliveries("tnt-1", "lrn-1");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toHaveLength(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://iep.example/api/iep/learners/lrn-1/service-deliveries");
    expect(calls[0]!.headers.authorization).toBe("Bearer token-for-tnt-1");
    expect(calls[0]!.headers["x-support-reason"]).toBe("edfi_sedm_61_export");
  });

  it("getServiceDeliveries surfaces a non-2xx response as a typed failure instead of throwing", async () => {
    const { impl } = fakeFetch({
      "/api/iep/learners/lrn-forbidden/service-deliveries": { status: 403, body: { error: "Forbidden" } },
    });
    const client = createHttpEdFiSedmSourceClient({
      baseUrl: "https://iep.example",
      fetchImpl: impl,
      getAuthToken: async () => "t",
    });
    const result = await client.getServiceDeliveries("tnt-1", "lrn-forbidden");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(403);
  });
});
