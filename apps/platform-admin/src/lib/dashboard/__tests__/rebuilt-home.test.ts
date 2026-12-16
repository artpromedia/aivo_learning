import { describe, expect, it } from "vitest";
import {
  adaptPlatformSystemHealthResponse,
  adaptPlatformUsageTrendsResponse,
  buildRebuiltPlatformHomeViewModel,
} from "../rebuilt-home";

const READ_AT = "2026-12-16T00:00:00.000Z";

describe("D14 Step 3 rebuilt platform home builder", () => {
  it("computes real 24h and usage-trend comparisons and includes sponsor tenant mix", () => {
    const vm = buildRebuiltPlatformHomeViewModel({
      readAt: READ_AT,
      health: {
        state: "ok",
        // platform.ts:687 already sets tenantCounts.sponsor = nonprofit + foundation (3 + 2 = 5).
        // Total = district (10) + school (12) + sponsor (5) + family (15) = 42.
        tenantsTotal: 42,
        tenantCounts: {
          district: 10,
          school: 12,
          family: 15,
          nonprofit: 3,
          foundation: 2,
          sponsor: 5,
          unknown: 0,
        },
        aiRequests24h: 1200,
        aiEstimatedCostUsd24h: 45,
        aiAvgLatencyMs24h: 320,
        aiPrevious24h: {
          requestCount: 1000,
          estimatedCostUsd: 50,
          avgLatencyMs: 340,
          windowStart: "2026-12-14T00:00:00.000Z",
          windowEnd: "2026-12-15T00:00:00.000Z",
        },
        aiPrevious24hState: "ok",
      },
      trends: {
        state: "ok",
        days: 14,
        points: [
          { day: "2026-12-14", newUsers: 12, newLearners: 8 },
          { day: "2026-12-15", newUsers: 18, newLearners: 12 },
        ],
        previousTotals: {
          newUsers: 25,
          newLearners: 16,
          windowStart: "2026-11-18T00:00:00.000Z",
          windowEnd: "2026-12-02T00:00:00.000Z",
        },
        previousTotalsState: "ok",
      },
    });

    expect(vm.asOf.label).toContain("UTC");
    const aiCost = vm.kpis.find((k) => k.id === "platform_ai_cost_24h")!;
    expect(aiCost.direction).toBe("down_good");
    expect(aiCost.comparison.kind).toBe("real");
    if (aiCost.comparison.kind === "real") {
      expect(aiCost.comparison.deltaAbsolute).toBe(-5);
      expect(aiCost.comparison.deltaPct).toBe(-10);
    }
    // basis="complete" bar segments use tc.sponsor directly (nonprofit + foundation
    // are already summed into tc.sponsor by platform.ts:687) -> 10 + 12 + 5 + 15 = 42.
    const sponsorSeg = vm.tenantMix.segments.find((s) => s.id === "sponsor")!;
    expect(sponsorSeg.value).toEqual({ state: "ok", value: 5 });
    const barSum = vm.tenantMix.segments.reduce(
      (acc, s) => acc + (s.value.state === "ok" ? s.value.value : 0),
      0,
    );
    expect(barSum).toBe(42);
  });

  it("propagates unavailable and permission_limited without fabricating zero", () => {
    const vm = buildRebuiltPlatformHomeViewModel({
      readAt: READ_AT,
      health: { state: "unavailable" },
      trends: { state: "permission_limited", days: 14, points: [] },
    });

    expect(vm.kpis.find((k) => k.id === "platform_tenants")!.figure).toEqual({ state: "unavailable" });
    expect(vm.kpis.find((k) => k.id === "platform_new_users")!.figure).toEqual({ state: "permission_limited" });
    expect(vm.kpis.find((k) => k.id === "platform_ai_requests_24h")!.comparison).toEqual({
      kind: "none",
      reason: "source_unreadable",
    });
  });

  it("7.4: accepts raw service responses without top-level state, uses live links, labels 'Tenants', includes unknown > 0, and handles degraded sources", () => {
    // Raw GET /api/admin-svc/platform/system-health and /usage-trends shapes (no top-level `state`)
    const vm = buildRebuiltPlatformHomeViewModel({
      readAt: READ_AT,
      health: {
        tenantsTotal: 45,
        tenantCounts: {
          district: 10,
          school: 12,
          family: 15,
          nonprofit: 3,
          foundation: 2,
          sponsor: 5,
          unknown: 3,
        },
        aiRequests24h: 900,
        aiEstimatedCostUsd24h: 30,
        aiAvgLatencyMs24h: 210,
        aiPrevious24h: null,
        aiPrevious24hState: "unavailable",
        degraded: true,
      },
      trends: {
        days: 14,
        points: [{ day: "2026-12-15", newUsers: 5, newLearners: 4 }],
        previousTotals: null,
        previousTotalsState: "unavailable",
      },
    });

    expect(vm.kpis.find((k) => k.id === "platform_tenants")!.label).toBe("Tenants");
    expect(vm.kpis.find((k) => k.id === "platform_tenants")!.figure).toEqual({ state: "ok", value: 45 });
    expect(vm.kpis.find((k) => k.id === "platform_ai_requests_24h")!.figure).toEqual({ state: "ok", value: 900 });
    expect(vm.kpis.find((k) => k.id === "platform_ai_requests_24h")!.comparison).toEqual({
      kind: "none",
      reason: "source_unreadable",
    });
    expect(vm.tenantMix.segments.find((s) => s.id === "unknown")?.value).toEqual({ state: "ok", value: 3 });

    // Zero dead links: every href points to an existing /platform/* page
    const hrefs = vm.kpis.map((k) => k.href);
    expect(hrefs).not.toContain("/platform/ai-costs");
    expect(hrefs).not.toContain("/platform/users");
    expect(hrefs.every((h) => h === "/platform/tenants" || h === "/platform/ai-governance")).toBe(true);
  });

  it("7.5.3: raw adapters preserve nonprofit/foundation/sponsor/aiPrevious24h/string sources, handle degraded null figures, and never throw on error bodies without points", () => {
    const rawHealth = {
      degraded: true,
      sources: { tenants: "ok", aiUsage: "unavailable" },
      tenantsTotal: 25,
      tenantCounts: {
        district: 8,
        school: 7,
        family: 5,
        nonprofit: 3,
        foundation: 2,
        sponsor: 5,
        unknown: 0,
      },
      aiRequests24h: null,
      aiEstimatedCostUsd24h: null,
      aiAvgLatencyMs24h: null,
      aiPrevious24h: {
        requestCount: 100,
        estimatedCostUsd: 4.5,
        avgLatencyMs: 180,
        windowStart: "2026-12-14T12:00:00.000Z",
        windowEnd: "2026-12-15T12:00:00.000Z",
      },
      aiPrevious24hState: "ok",
    };
    const rawErrorTrends = { error: "usage_trends_unavailable" };

    const adaptedHealth = adaptPlatformSystemHealthResponse(rawHealth);
    const adaptedTrends = adaptPlatformUsageTrendsResponse(rawErrorTrends);

    expect(adaptedHealth.tenantCounts?.nonprofit).toBe(3);
    expect(adaptedHealth.tenantCounts?.foundation).toBe(2);
    expect(adaptedHealth.tenantCounts?.sponsor).toBe(5);
    expect(adaptedHealth.aiPrevious24h?.requestCount).toBe(100);
    expect(adaptedHealth.sources?.aiUsage).toBe("unavailable");
    expect(adaptedTrends.state).toBe("unavailable");

    // Must not throw when trends is an error body without `points`
    const vm = buildRebuiltPlatformHomeViewModel({
      readAt: READ_AT,
      health: adaptedHealth,
      trends: adaptedTrends,
    });
    expect(vm.kpis.find((k) => k.id === "platform_tenants")!.figure).toEqual({ state: "ok", value: 25 });
    expect(vm.kpis.find((k) => k.id === "platform_ai_requests_24h")!.figure).toEqual({ state: "unavailable" });
    expect(vm.kpis.find((k) => k.id === "platform_new_users")!.figure).toEqual({ state: "unavailable" });
    expect(vm.kpis.find((k) => k.id === "platform_new_learners")!.figure).toEqual({ state: "unavailable" });
  });
});
