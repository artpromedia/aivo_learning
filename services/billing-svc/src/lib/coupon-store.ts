/**
 * Shared coupon-row helpers (raw SQL over `billing_coupons`), extracted from
 * routes/coupons.ts so the checkout path and the discount-reservation
 * lifecycle (lib/discount-reservations.ts) read and claim coupons through
 * the SAME validation and atomic-claim logic as the redeem endpoint.
 */
import { sql } from "drizzle-orm";

export type Rows = { rows?: Array<Record<string, any>> } | Array<Record<string, any>>;

export function asRows(result: Rows): Array<Record<string, any>> {
  return Array.isArray(result) ? result : (result.rows ?? []);
}

export const COUPON_COLUMNS = sql.raw(
  `code, description, discount_pct, max_redemptions, redemptions, active,
   created_at, expires_at, coupon_type, grants_tier, grants_plan,
   grants_seat_limit, grants_duration_days, assigned_email,
   max_redemptions_per_user, starts_at, campaign`,
);

export async function lookupCoupon(db: any, code: string): Promise<Record<string, any> | null> {
  const result = (await db.execute(sql`
    SELECT ${COUPON_COLUMNS}
    FROM billing_coupons
    WHERE UPPER(TRIM(code)) = UPPER(TRIM(${code}))
    LIMIT 1
  `)) as Rows;
  return asRows(result)[0] ?? null;
}

export function validateCouponRow(
  row: Record<string, any>,
): { valid: false; reason: string } | { valid: true } {
  if (!row.active) return { valid: false, reason: "inactive" };
  if (row.starts_at && new Date(row.starts_at) > new Date())
    return { valid: false, reason: "not_active_yet" };
  if (row.expires_at && new Date(row.expires_at) < new Date())
    return { valid: false, reason: "expired" };
  if (row.max_redemptions != null && row.redemptions >= row.max_redemptions)
    return { valid: false, reason: "exhausted" };
  return { valid: true };
}

/**
 * Atomically claim one redemption slot. The UPDATE row-locks the coupon row
 * and re-evaluates the guard against the committed state, so under concurrency
 * exactly `max_redemptions` claims can ever succeed. Returns false when the
 * coupon is exhausted / inactive / outside its window at claim time.
 */
export async function claimRedemptionSlot(
  ex: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> },
  code: string,
): Promise<boolean> {
  const result = (await ex.execute(sql`
    UPDATE billing_coupons
    SET redemptions = redemptions + 1
    WHERE code = ${code}
      AND active = true
      AND (starts_at IS NULL OR starts_at <= NOW())
      AND (expires_at IS NULL OR expires_at > NOW())
      AND (max_redemptions IS NULL OR redemptions < max_redemptions)
    RETURNING redemptions
  `)) as Rows;
  return asRows(result).length > 0;
}

/**
 * Return `count` previously-claimed redemption slots to the campaign budget
 * (abandoned/expired checkout, RT-01 C06). Floored at zero so a double
 * release can never drive the counter negative.
 */
export async function releaseRedemptionSlots(
  ex: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> },
  code: string,
  count: number,
): Promise<void> {
  if (count <= 0) return;
  await ex.execute(sql`
    UPDATE billing_coupons
    SET redemptions = GREATEST(0, redemptions - ${count})
    WHERE code = ${code}
  `);
}
