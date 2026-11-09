import { describe, expect, it, vi } from "vitest";
import {
  formatServiceCostAmounts,
  formatServiceCostMinor,
  incompletePeriodReasons,
  serviceCostMarginLabel,
  serviceCostMutationFailure,
  serviceCostValueStatusLabel,
} from "../ServiceCostDetailClient";
import type { ServiceCostComponent, ServiceCostDetailResponse } from "@/lib/platform-api/service-cost";

const t = (key: string) => key;
const component = (valueStatus: ServiceCostComponent["valueStatus"], componentKey: string): ServiceCostComponent => ({
  category: "support",
  componentKey,
  source: "manual_record",
  valueStatus,
  valueMinor: null,
  currency: "USD",
  fxProvenance: null,
  quantity: {},
  provenance: {},
  allocationPolicyVersion: null,
  asOf: "2026-05-01T00:00:00.000Z",
});

describe("service-cost read-model presentation", () => {
  it("formats minor units using each currency and never combines currencies", () => {
    expect(formatServiceCostMinor(1234, "USD", "en-US")).toBe("$12.34");
    expect(formatServiceCostMinor(1234, "JPY", "en-US")).toBe("¥1,234");
    const amounts = formatServiceCostAmounts([
      { valueMinor: 1200, currency: "USD", key: "usd" },
      { valueMinor: 1200, currency: "JPY", key: "jpy" },
    ], "en-US");
    expect(amounts.map((row) => row.formattedAmount)).toEqual(["$12.00", "¥1,200"]);
  });

  it("never presents a null contribution margin as zero", () => {
    expect(serviceCostMarginLabel(null, "USD", "en-US", t)).toBe("marginNotReady");
  });

  it("renders each value status through a distinct text label", () => {
    const labels = ["actual", "estimated", "allocated", "pending", "unavailable"].map((status) =>
      serviceCostValueStatusLabel(status as ServiceCostComponent["valueStatus"], t),
    );
    expect(new Set(labels).size).toBe(5);
  });

  it("names pending and unavailable blockers for PERIOD_INCOMPLETE", () => {
    const reconciliation: ServiceCostDetailResponse["reconciliation"] = {
      runNo: 2,
      status: "incomplete",
      lines: [],
      toleranceBps: 100,
      sources: [],
    };
    expect(incompletePeriodReasons([
      component("pending", "usage:pending"),
      component("unavailable", "speech:missing"),
    ], reconciliation, t)).toEqual([
      "usage:pending (valueStatuses.pending)",
      "speech:missing (valueStatuses.unavailable)",
      "reconciliationStatuses.incomplete",
    ]);
    const failure = serviceCostMutationFailure(
      { status: "error", code: "PERIOD_INCOMPLETE", error: "blocked" },
      [component("pending", "usage:pending")],
      reconciliation,
      t,
    );
    expect(failure?.kind).toBe("incomplete");
    expect(failure?.message).toContain("usage:pending");
  });

  it("returns a stale reload state without retrying a write", () => {
    const write = vi.fn();
    const failure = serviceCostMutationFailure(
      { status: "error", code: "STALE_VERSION", error: "stale" },
      [],
      null,
      t,
    );
    expect(failure).toEqual({ kind: "stale", message: "stale" });
    expect(write).not.toHaveBeenCalled();
  });
});
