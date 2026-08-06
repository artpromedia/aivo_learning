/**
 * Explicit attention/KPI thresholds (command-center spec §8). Every semantic
 * (warn/danger) treatment on the dashboard traces to a value here — no
 * inline magic numbers, and the tests pin each one.
 */
export const THRESHOLDS = {
  /** Seat utilization ≥ this % renders the KPI in warning treatment. */
  seatUtilizationWarnPct: 90,
  /** Pilots expiring within this many days become a Watch attention item. */
  pilotExpiryWatchDays: 14,
  /** Sales works a longer horizon for expiring pilots. */
  pilotExpirySalesDays: 30,
  /** Failed transactional emails at/above this count escalate medium → high. */
  emailFailureHighCount: 5,
  /** Coupon redemption failures ≥ this share of attempts (with a minimum
   *  volume) become an attention item. */
  couponFailureRatioWarn: 0.25,
  couponFailureMinAttempts: 10,
} as const;

/** Days until an ISO date, floored; null for absent/invalid input. */
export function daysUntil(isoDate: string | null | undefined, now: Date): number | null {
  if (!isoDate) return null;
  const t = Date.parse(isoDate);
  if (Number.isNaN(t)) return null;
  return Math.floor((t - now.getTime()) / 86_400_000);
}
