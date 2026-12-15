/** D14 Phase B step 1: the shared view-model vocabulary is closed and complete. */
import { describe, expect, it } from "vitest";

import {
  DASHBOARD_VALUE_STATES,
  KPI_COMPARISON_NONE_REASONS,
  KPI_DIRECTIONS,
  VALUE_WITHHELD_REASONS,
  type DashboardValue,
  type DashboardValueState,
  type KpiComparisonNoneReason,
  type KpiDirection,
  type SharedKpiFields,
  type SharedPanelData,
  type ValueWithheldReason,
} from "./dashboard.js";

const directions = { up_good: 1, down_good: 1, neutral: 1 } satisfies Record<KpiDirection, 1>;
const withheld = {
  small_group: 1,
  protects_other_group: 1,
  below_source_threshold: 1,
} satisfies Record<ValueWithheldReason, 1>;
const valueStates = {
  ok: 1,
  partial: 1,
  estimated: 1,
  stale: 1,
  empty: 1,
  withheld: 1,
  unavailable: 1,
  permission_limited: 1,
  not_configured: 1,
} satisfies Record<DashboardValueState, 1>;
const noneReasons = {
  no_historical_snapshot: 1,
  earlier_window_not_read: 1,
  missing_earlier_window: 1,
  partial_earlier_window: 1,
  definition_changed: 1,
  stale_current_value: 1,
  window_withheld: 1,
  countdown_metric: 1,
  source_unreadable: 1,
} satisfies Record<KpiComparisonNoneReason, 1>;

describe("D14 shared view-model vocabulary", () => {
  it("lists every member of each union exactly once", () => {
    expect([...KPI_DIRECTIONS].sort()).toEqual(Object.keys(directions).sort());
    expect([...VALUE_WITHHELD_REASONS].sort()).toEqual(Object.keys(withheld).sort());
    expect([...DASHBOARD_VALUE_STATES].sort()).toEqual(Object.keys(valueStates).sort());
    expect([...KPI_COMPARISON_NONE_REASONS].sort()).toEqual(Object.keys(noneReasons).sort());
  });

  it("carries a number only in the states that have one", () => {
    const withheldValue: DashboardValue = { state: "withheld", reason: "protects_other_group" };
    const failed: DashboardValue = { state: "unavailable" };
    const empty: DashboardValue = { state: "empty" };
    for (const v of [withheldValue, failed, empty]) expect("value" in v).toBe(false);
    // @ts-expect-error a failed read cannot carry a number
    const bad: DashboardValue = { state: "unavailable", value: 0 };
    expect(bad.state).toBe("unavailable");
  });

  it("requires a direction and a comparison on every KPI", () => {
    const kpi: SharedKpiFields = {
      figure: { state: "ok", value: 42 },
      direction: "down_good",
      comparison: { kind: "none", reason: "earlier_window_not_read" },
      asOf: { at: "2026-12-13T14:00:00.000Z", label: "As of 13 Dec 2026, 14:00 UTC" },
    };
    // @ts-expect-error direction has no default
    const noDirection: SharedKpiFields = { figure: kpi.figure, comparison: kpi.comparison };
    expect(kpi.direction).toBe("down_good");
    expect(noDirection.figure).toEqual(kpi.figure);
  });

  it("says whether a stacked total is complete or a row limit", () => {
    const vouchers: SharedPanelData = {
      kind: "stacked_bar",
      total: { state: "ok", value: 200 },
      basis: { kind: "latest_rows", limit: 200 },
      segments: [{ id: "redeemed", label: "Redeemed", value: { state: "ok", value: 120 }, tone: "ok" }],
    };
    expect(vouchers.kind === "stacked_bar" && vouchers.basis.kind).toBe("latest_rows");
  });
});
