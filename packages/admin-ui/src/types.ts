import type { ReactNode } from "react";
import type {
  DashboardAsOf,
  DashboardValueState,
  DashboardPanelTone,
  KpiDirection,
  ValueWithheldReason,
} from "@aivo/admin-contracts/dashboard";

export type ValueFormatter = (value: number) => string;

/** Localized by the host. A small cell can be part of a larger group. */
export type StateLabels = Record<
  Exclude<DashboardValueState, "ok" | "withheld"> | ValueWithheldReason,
  string
>;

export interface ChartLabels {
  table: string;
  tableOnly: string;
  tone: Record<DashboardPanelTone, string>;
  direction: Record<KpiDirection, string>;
  chart: string;
  date: string;
  value: string;
  total: string;
  category: string;
  empty: string;
}

export interface SourceProps {
  source: string;
  asOf: DashboardAsOf;
  period: string;
}

export interface ChartFrameProps extends SourceProps {
  title: string;
  /** The host can retry a failed read in either chart view. */
  retry?: ReactNode;
  labels: ChartLabels;
  states: StateLabels;
}
