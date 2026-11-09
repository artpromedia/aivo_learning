import { beforeEach, describe, expect, it, vi } from "vitest";
import { bffGet, bffMutate } from "../client";
import {
  addServiceCostComponents,
  closeServiceCostPeriod,
  collectServiceCost,
  collectServiceCostRevenue,
  createServiceCostPeriod,
  declareServiceCostAllocationPolicy,
  importServiceCostProviderRecord,
  isValidServiceCostExportDigest,
  listServiceCostPeriods,
  reconcileServiceCost,
} from "../service-cost";

vi.mock("../client", () => ({
  bffGet: vi.fn(async () => ({ status: "empty" })),
  bffMutate: vi.fn(async () => ({ status: "empty" })),
}));

const base = "billing/api/billing/admin/service-cost";

describe("service-cost API contracts", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends exact period creation body and period filters", async () => {
    const body = { period: "2026-05", subjectKind: "tenant" as const, subjectKey: "tenant-1", currency: "USD" };
    await createServiceCostPeriod(body);
    expect(bffMutate).toHaveBeenCalledWith("POST", `${base}/periods`, body);
    await listServiceCostPeriods({ period: "2026-05", subjectKind: "tenant", subjectKey: "tenant-1" });
    expect(bffGet).toHaveBeenCalledWith(
      `${base}/periods?period=2026-05&subjectKind=tenant&subjectKey=tenant-1`,
      expect.any(Function),
    );
  });

  it("sends allocation-policy and provider-record bodies without reshaping", async () => {
    const policy = {
      policyKey: "shared-cost",
      version: 2,
      rule: { basis: "equal_share" as const },
      categories: ["shared_infrastructure" as const],
      effectiveFrom: "2026-05-01",
      effectiveUntil: null,
    };
    const provider = {
      provider: "inference-vendor",
      period: "2026-05",
      currency: "USD",
      totalMinor: 1800,
      lines: [{ category: "inference", amountMinor: 1800 }],
      exportDigest: "sha256:abcdef12",
    };
    await declareServiceCostAllocationPolicy(policy);
    expect(bffMutate).toHaveBeenCalledWith("POST", `${base}/allocation-policies`, policy);
    await importServiceCostProviderRecord(provider);
    expect(bffMutate).toHaveBeenCalledWith("POST", `${base}/provider-records`, provider);
  });

  it("sends expectedVersion for every period mutation and toleranceBps for reconciliation", async () => {
    await collectServiceCost("period-1", 3);
    expect(bffMutate).toHaveBeenLastCalledWith("POST", `${base}/periods/period-1/collect`, { expectedVersion: 3 });
    const components = [{ category: "support", componentKey: "support:manual:1", valueStatus: "actual", valueMinor: 100, currency: "USD", provenance: {} }];
    await addServiceCostComponents("period-1", { expectedVersion: 4, components });
    expect(bffMutate).toHaveBeenLastCalledWith("POST", `${base}/periods/period-1/components`, { expectedVersion: 4, components });
    await collectServiceCostRevenue("period-1", 5);
    expect(bffMutate).toHaveBeenLastCalledWith("POST", `${base}/periods/period-1/revenue`, { expectedVersion: 5 });
    await reconcileServiceCost("period-1", 6, 75);
    expect(bffMutate).toHaveBeenLastCalledWith("POST", `${base}/periods/period-1/reconcile`, { expectedVersion: 6, toleranceBps: 75 });
    await closeServiceCostPeriod("period-1", 7);
    expect(bffMutate).toHaveBeenLastCalledWith("POST", `${base}/periods/period-1/close`, { expectedVersion: 7 });
  });

  it("accepts pasted digests only in the backend's format", () => {
    expect(isValidServiceCostExportDigest("sha256:abcdef12")).toBe(true);
    expect(isValidServiceCostExportDigest("short")).toBe(false);
    expect(isValidServiceCostExportDigest("digest with spaces")).toBe(false);
    expect(isValidServiceCostExportDigest("x".repeat(81))).toBe(false);
  });
});
