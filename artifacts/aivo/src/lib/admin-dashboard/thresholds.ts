/**
 * Documented thresholds for the customer-admin dashboards. Every semantic
 * (warn/danger) treatment traces to a value here — no inline magic numbers —
 * and the unit tests pin each one. KPI `status` is otherwise driven by facts
 * (an overdue legal deadline is danger because it is overdue, not because a
 * number crossed a line).
 */
export const CUSTOMER_THRESHOLDS = {
  /** Seat utilization at/above this % gets warn treatment + attention item. */
  seatUtilizationWarnPct: 90,
  /** IEP reviews due within this many days count as "due soon". */
  iepDueSoonDays: 7,
  /** Second IEP planning window (SPED "due ≤30d" KPI). */
  iepDueWindowDays: 30,
  /** Unassigned learners at/above this share of the roster escalates warning → critical. */
  unassignedLearnersCriticalShare: 0.25,
  /** A roster import with errors at/above this count is a warning attention item. */
  importErrorWarnCount: 1,
  /** Dormant SIS connection states that demand attention. */
  sisAttentionStatuses: ["error", "disconnected", "pending"] as readonly string[],
} as const;

/** Signed whole days between now and an ISO date; null for absent/invalid. */
export function daysUntil(isoDate: string | null | undefined, now: Date): number | null {
  if (!isoDate) return null;
  const t = Date.parse(isoDate);
  if (Number.isNaN(t)) return null;
  return Math.floor((t - now.getTime()) / 86_400_000);
}
