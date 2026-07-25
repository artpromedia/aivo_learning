/**
 * Brain Clone — profile change records (S3 "Updated / new insights", design doc 03 §8.5).
 *
 * Mirrors the durable change contract (services/brain-svc contracts/change_contract.py +
 * packages/db brain-profile-changes): mastery vs structural, `requiresAck` iff structural,
 * 14-day non-blocking ack window with a 7-day reminder. `fieldDeltas` (plain-language
 * before→after labels) is the BC-05 wire — until it is served, the UI renders `summary` +
 * field names only and NEVER invents before/after values (doc 07).
 */

export const CHANGE_KINDS = ["structural", "mastery", "recommendation"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

export const CHANGE_SOURCES = [
  "baseline_reclone",
  "regenerate",
  "iep_update",
  "engagement_sync",
  "regression_detected",
  "amendment",
  "rollback",
] as const;
export type ChangeSource = (typeof CHANGE_SOURCES)[number];

/** Parent-facing chip label per change source (doc 11 — plain language, no internals). */
export const CHANGE_SOURCE_LABELS: Record<ChangeSource, string> = {
  baseline_reclone: "From a new baseline",
  regenerate: "From your adjustment request",
  iep_update: "From an IEP update",
  engagement_sync: "From observed learning",
  regression_detected: "AIVO noticed a change",
  amendment: "From a team amendment",
  rollback: "From a rollback you asked for",
};

/** A plain-language before→after delta (BC-05 wire; never raw sensitive values). */
export interface FieldDelta {
  path: string;
  beforeLabel: string;
  afterLabel: string;
}

export interface BrainProfileChangeRecord {
  id: string;
  learnerId: string;
  kind: ChangeKind;
  /** Field paths touched by this change (plain identifiers, not values). */
  fields: string[];
  /** Plain-language, strengths-first summary (guaranteed by the contract). */
  summary: string;
  source: ChangeSource;
  /** True iff the change is structural (contract rule). */
  requiresAck: boolean;
  ackedAt?: string;
  createdAt: string;
  revision: number;
  /** BC-05 — present only once the backend serves plain-language deltas. */
  fieldDeltas?: FieldDelta[];
}

export const ACK_WINDOW_DAYS = 14;
export const ACK_REMINDER_DAYS = 7;

/** The ack explainer — verbatim (doc 11). Acknowledging is never a gate on teaching. */
export const ACK_EXPLAINER =
  "Teaching never stops while you review — acknowledging keeps you in the loop, and you can " +
  "ask to roll back.";

/** Row label for non-structural rows (doc 03 §8.5). */
export function changeRowLabel(kind: ChangeKind): string | null {
  if (kind === "mastery") return "observed-only";
  if (kind === "recommendation") return "needs review — not active";
  return null;
}

/** Changes still waiting on an acknowledgement (structural + unacked). */
export function pendingAcks(changes: BrainProfileChangeRecord[]): BrainProfileChangeRecord[] {
  return changes.filter((c) => c.requiresAck && !c.ackedAt);
}

/** Days left in the (non-blocking) ack window; never negative. */
export function ackDaysLeft(change: BrainProfileChangeRecord, now: Date): number {
  const created = new Date(change.createdAt).getTime();
  const deadline = created + ACK_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((deadline - now.getTime()) / (24 * 60 * 60 * 1000)));
}
