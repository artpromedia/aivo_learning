/**
 * Seat utilization (metric dictionary: "Seat utilization").
 *
 * Owner: the entitlement/capacity read in admin-svc (`/api/admin-svc/seats`).
 * Definition: seats in use by tenants with a FINITE, POSITIVE cap divided by
 * the sum of those same caps. Uncapped (unlimited / not configured) and
 * zero-cap tenants are excluded from both numerator and denominator and are
 * disclosed separately, so a 50-of-100 capped tenant plus a 100-seat uncapped
 * tenant reads 50%, never 150 / 100.
 */
export interface SeatUtilizationInputRow {
  seatLimit: number | null;
  used: number;
}

export interface SeatUtilizationSummary {
  /** Every tenant in the measured population (whole population, not a page). */
  tenants: number;
  /** Seats in use across every tenant (capped and uncapped). */
  usedAll: number;
  capped: { tenants: number; used: number; capacity: number };
  uncapped: { tenants: number; used: number };
  zeroCap: { tenants: number; used: number };
  /** capped.used ÷ capped.capacity, rounded; null when no finite capacity exists. */
  utilizationPct: number | null;
  overCap: number;
  nearCap: number;
}

export const SEAT_NEAR_CAP_RATIO = 0.9;

export function summarizeSeatUtilization(rows: readonly SeatUtilizationInputRow[]): SeatUtilizationSummary {
  const out: SeatUtilizationSummary = {
    tenants: rows.length,
    usedAll: 0,
    capped: { tenants: 0, used: 0, capacity: 0 },
    uncapped: { tenants: 0, used: 0 },
    zeroCap: { tenants: 0, used: 0 },
    utilizationPct: null,
    overCap: 0,
    nearCap: 0,
  };
  for (const row of rows) {
    const used = Number.isFinite(row.used) ? row.used : 0;
    out.usedAll += used;
    const cap = row.seatLimit;
    if (cap == null || !Number.isFinite(cap)) {
      out.uncapped.tenants += 1;
      out.uncapped.used += used;
      continue;
    }
    if (used > cap) out.overCap += 1;
    if (cap <= 0) {
      out.zeroCap.tenants += 1;
      out.zeroCap.used += used;
      continue;
    }
    out.capped.tenants += 1;
    out.capped.used += used;
    out.capped.capacity += cap;
    if (used <= cap && used >= Math.ceil(cap * SEAT_NEAR_CAP_RATIO)) out.nearCap += 1;
  }
  out.utilizationPct = seatUtilizationPct(out.capped.used, out.capped.capacity);
  return out;
}

export function seatUtilizationPct(used: number, capacity: number): number | null {
  return capacity > 0 ? Math.round((used / capacity) * 100) : null;
}

/** Strict reader for the wire `totals` admin-svc emits; null when absent or malformed. */
export function parseSeatUtilizationSummary(w: unknown): SeatUtilizationSummary | null {
  const o = w as Record<string, any> | null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  if (!o || typeof o !== "object") return null;
  const fields = [
    n(o.tenants), n(o.usedAll), n(o.capped?.tenants), n(o.capped?.used), n(o.capped?.capacity),
    n(o.uncapped?.tenants), n(o.uncapped?.used), n(o.zeroCap?.tenants), n(o.zeroCap?.used),
    n(o.overCap), n(o.nearCap),
  ];
  if (fields.some((f) => f == null)) return null;
  const [tenants, usedAll, ct, cu, cc, ut, uu, zt, zu, overCap, nearCap] = fields as number[];
  return {
    tenants, usedAll,
    capped: { tenants: ct, used: cu, capacity: cc },
    uncapped: { tenants: ut, used: uu },
    zeroCap: { tenants: zt, used: zu },
    utilizationPct: seatUtilizationPct(cu, cc),
    overCap, nearCap,
  };
}
