import type { DashboardValue } from "@aivo/admin-contracts/dashboard";
import type { StateLabels, ValueFormatter } from "./types";

type Readable = Extract<DashboardValue, { value: number }>;

/** Only explicit numeric states may contribute a label or a chart mark. */
export function readable(value: DashboardValue): value is Readable {
  return (
    (value.state === "ok" ||
      value.state === "partial" ||
      value.state === "estimated" ||
      value.state === "stale") &&
    Number.isFinite(value.value)
  );
}

export function valueText(value: DashboardValue, format: ValueFormatter, states: StateLabels): string {
  switch (value.state) {
    case "withheld":
      return states[value.reason];
    case "unavailable":
    case "permission_limited":
    case "not_configured":
    case "empty":
      return states[value.state];
    default:
      if (!readable(value)) return states.unavailable;
      return value.state === "ok"
        ? format(value.value)
        : `${format(value.value)} · ${states[value.state]}`;
  }
}
