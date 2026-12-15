import type { ChartFrameProps, ChartLabels, StateLabels, ValueFormatter } from "../types";

export const states: StateLabels = {
  empty: "No observations",
  small_group: "Too few observations to report",
  protects_other_group: "Withheld to protect another group",
  below_source_threshold: "Below the reporting threshold",
  unavailable: "Unavailable",
  permission_limited: "Access restricted",
  not_configured: "Not configured",
  partial: "Partial",
  estimated: "Estimated",
  stale: "Out of date",
};
export const labels: ChartLabels = {
  table: "Table",
  tableOnly: "See the table for the individual readings.",
  direction: {
    up_good: "Higher is better",
    down_good: "Lower is better",
    neutral: "No preferred direction",
  },
  tone: { ok: "On track", warn: "Check", danger: "Urgent", neutral: "Neutral" },
  chart: "Chart",
  date: "Date",
  value: "Value",
  total: "Total",
  category: "Category",
  empty: "No results",
};
export const frame: ChartFrameProps = {
  title: "Participation",
  source: "Roster",
  period: "Dec 4–10, 2026 (UTC)",
  asOf: { at: "2026-12-11T09:12:00Z", label: "As of Dec 11, 2026, 09:12 UTC" },
  states,
  labels,
};
export const format: ValueFormatter = String;
export const percent: ValueFormatter = (n) => `${n}%`;
