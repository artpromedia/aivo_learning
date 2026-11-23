/**
 * Per-seat monthly list rates for seat-priced (B2B) plans, in minor units.
 *
 * Moved here unchanged from billing-svc `routes/seats.ts` (where it fed the
 * MRR/ARR rollups) so the ONE number is shared by every reader: billing-svc
 * rollups and the admin-svc sales workflow (RT-08), which prices enterprise
 * quote lines from it. A pool may still carry a negotiated override in
 * `seat_pools.metadata.perSeatCents`; the sales workflow writes the quoted
 * unit price there when it provisions a pool, so the rollup reports what
 * was actually sold.
 *
 * Never restate these numbers anywhere else.
 */
export const SEAT_LIST_RATE_CURRENCY = "USD" as const;

export const SEAT_LIST_RATE_CENTS: Readonly<Record<string, number>> = {
  // Family (Pro monthly list): $119.00/mo per child.
  family: 11900,
  // Enterprise contracts are negotiated; this is the list rate (per seat,
  // per month) that applies unless a pool carries an override.
  enterprise: 1000,
  // Legacy plan slugs kept so historical rows still roll up sensibly.
  single: 2499,
  district: 1000,
  school: 1000,
  free: 0,
};

/** The enterprise per-seat monthly list rate, in minor units of SEAT_LIST_RATE_CURRENCY. */
export function enterpriseSeatListRateCents(): number {
  return SEAT_LIST_RATE_CENTS.enterprise;
}
