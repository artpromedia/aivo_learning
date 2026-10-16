import type { CorrectionStatus } from "@/lib/platform-api/corrections";

export type IncidentAction =
  | "preview"
  | "quarantine"
  | "adjudicate"
  | "recompute"
  | "reconcile"
  | "close"
  | "cancel";

const ACTIONS: Record<CorrectionStatus, readonly IncidentAction[]> = {
  identified: ["preview", "quarantine", "cancel"],
  impact_previewed: ["preview", "quarantine", "adjudicate", "cancel"],
  quarantined: ["adjudicate", "cancel"],
  correcting: ["recompute", "cancel"],
  recomputing: ["adjudicate", "recompute", "reconcile"],
  reconciling: ["recompute", "reconcile", "close"],
  closed: [],
  cancelled: [],
};

export function availableIncidentActions(
  status: CorrectionStatus,
): IncidentAction[] {
  return [...ACTIONS[status]];
}
