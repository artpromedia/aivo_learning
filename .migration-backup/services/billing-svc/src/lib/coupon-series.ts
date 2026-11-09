/**
 * Daily coupon-redemption series for the admin analytics read.
 *
 * The redemption LEDGER is complete: a day with no ledger rows is a day with
 * zero redemptions — an observed zero, not a missing observation. The SQL
 * group-by only returns days that had rows, so this builder zero-fills the
 * fixed window and guarantees a dense, ordered, UTC-keyed series. Consumers
 * (the platform-admin finance dashboard) can then ENFORCE contiguity instead
 * of plotting a sparse list whose x-axis silently skips quiet days.
 */

export const COUPON_SERIES_DAYS = 30;

const DAY_MS = 86_400_000;

export interface CouponDayRow {
  day: string;
  succeeded: number | string | null;
  failed: number | string | null;
}

export interface CouponDayPoint {
  /** UTC day key, `YYYY-MM-DD`. */
  day: string;
  succeeded: number;
  failed: number;
}

/** Start (00:00 UTC) of the first day of a `days`-long window ending today. */
export function couponSeriesWindowStart(now: Date, days = COUPON_SERIES_DAYS): Date {
  const todayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(todayStart - (days - 1) * DAY_MS);
}

function count(v: number | string | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/**
 * Dense series: exactly `days` points, oldest first, ending on today's UTC
 * day. Rows outside the window are ignored; a day with no row is zero.
 */
export function buildCouponDailySeries(rows: readonly CouponDayRow[], now: Date, days = COUPON_SERIES_DAYS): CouponDayPoint[] {
  const byDay = new Map<string, CouponDayRow>();
  for (const row of rows) {
    if (typeof row.day === "string") byDay.set(row.day.slice(0, 10), row);
  }
  const start = couponSeriesWindowStart(now, days).getTime();
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(start + i * DAY_MS).toISOString().slice(0, 10);
    const row = byDay.get(day);
    return { day, succeeded: count(row?.succeeded), failed: count(row?.failed) };
  });
}
