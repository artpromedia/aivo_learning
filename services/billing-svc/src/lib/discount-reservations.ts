/**
 * DISCOUNT-coupon redemption lifecycle (red-team audit 2026-10-23, RT-01).
 *
 * The old redeem path consumed a redemption slot, wrote a "succeeded" ledger
 * row and answered "Discount applied" — while the charged price never
 * changed and an abandoned checkout still burned campaign budget. This
 * module owns the explicit server-side lifecycle instead:
 *
 *   reserved          redeem/checkout evaluated the code for a buyer; ONE
 *                     redemption slot is claimed atomically and held for
 *                     RESERVATION_TTL_MINUTES (the redeem → checkout gap)
 *   checkout_created  a provider Checkout Session carries the discount as a
 *                     REAL Stripe coupon (visible in the session total and
 *                     the invoice); the hold extends to the session's
 *                     24-hour provider lifetime
 *   consumed          the signed provider webhook confirmed the completed
 *                     session; ONLY here is the durable ledger "succeeded"
 *                     row written, with the provider's amount_discount
 *   released/expired  the checkout expired or was abandoned: the slot goes
 *                     back to the campaign budget (counter decremented)
 *
 * Policy decisions encoded here (documented for the release matrix):
 *   - Non-stacking: a campaign discount on a checkout disables Stripe-native
 *     promotion-code entry for that session (one price offer per checkout).
 *   - Delayed provider confirmation AFTER a release honors the payment: the
 *     slot is re-claimed unconditionally (the customer was genuinely given
 *     the discount) and the consumption is marked `late_confirmation` so a
 *     budget overrun from this edge is visible, never silent (C06).
 *   - Re-redeeming while holding a live reservation returns the SAME
 *     reservation (double-click safe) instead of burning another slot.
 */
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { billingDiscountReservations } from "@aivo/db";
import {
  asRows,
  claimRedemptionSlot,
  lookupCoupon,
  releaseRedemptionSlots,
  validateCouponRow,
  type Rows,
} from "./coupon-store.js";

/** How long a bare reservation (no checkout yet) holds its slot. */
export const RESERVATION_TTL_MINUTES = 60;
/**
 * Hold once a checkout session exists: Stripe Checkout Sessions live at most
 * 24h; the extra hour covers webhook delivery straggle before the sweep
 * declares the slot abandoned.
 */
export const CHECKOUT_HOLD_HOURS = 25;

export type DiscountReservationRow = typeof billingDiscountReservations.$inferSelect;

/** Statuses that currently hold a redemption slot. */
export const LIVE_RESERVATION_STATUSES = ["reserved", "checkout_created"] as const;

/**
 * Lazily expire overdue reservations for a code (or all codes) and return
 * their slots to the budget. Runs inside the caller's transaction; also
 * exposed to the daily sweep so stale holds never depend on a next redeem.
 */
export async function releaseExpiredReservations(ex: any, code?: string): Promise<number> {
  const result = (await ex.execute(sql`
    UPDATE billing_discount_reservations
    SET status = 'expired', released_at = NOW()
    WHERE status IN ('reserved', 'checkout_created')
      AND expires_at < NOW()
      ${code ? sql`AND code = ${code}` : sql``}
    RETURNING code
  `)) as Rows;
  const released = asRows(result);
  const byCode = new Map<string, number>();
  for (const r of released) byCode.set(r.code, (byCode.get(r.code) ?? 0) + 1);
  for (const [c, n] of byCode) await releaseRedemptionSlots(ex, c, n);
  return released.length;
}

/** The caller's live unattached ('reserved') reservation for a code, when one exists.
 *  Locks the row (`FOR UPDATE`) when called inside a transaction that supports it (E5). */
export async function findLiveUnattachedReservation(
  tx: any,
  code: string,
  userId: string,
  tenantId: string,
): Promise<DiscountReservationRow | null> {
  const base = tx
    .select()
    .from(billingDiscountReservations)
    .where(
      and(
        eq(billingDiscountReservations.code, code),
        eq(billingDiscountReservations.userId, userId),
        eq(billingDiscountReservations.tenantId, tenantId),
        eq(billingDiscountReservations.status, "reserved"),
        gt(billingDiscountReservations.expiresAt, new Date()),
      ),
    )
    .limit(1);
  const [row] = typeof base.for === "function" ? await base.for("update") : await base;
  return row ?? null;
}

/** E5: the caller's live bound ('checkout_created') reservation for the SAME
 *  learner + code, locked `FOR UPDATE` so a parent retrying from Stripe reuses
 *  their own hold without double-counting attempts against the 1-per-user limit. */
export async function findLiveBoundReservationForLearner(
  tx: any,
  code: string,
  userId: string,
  tenantId: string,
  learnerId: string,
): Promise<DiscountReservationRow | null> {
  const base = tx
    .select()
    .from(billingDiscountReservations)
    .where(
      and(
        eq(billingDiscountReservations.code, code),
        eq(billingDiscountReservations.userId, userId),
        eq(billingDiscountReservations.tenantId, tenantId),
        eq(billingDiscountReservations.learnerId, learnerId),
        eq(billingDiscountReservations.status, "checkout_created"),
        gt(billingDiscountReservations.expiresAt, new Date()),
      ),
    )
    .limit(1);
  const [row] = typeof base.for === "function" ? await base.for("update") : await base;
  return row ?? null;
}

/** The caller's live reservation for a code, when one exists (reserved or checkout_created). */
export async function findLiveReservation(
  tx: any,
  code: string,
  userId: string,
  tenantId: string,
): Promise<DiscountReservationRow | null> {
  const [row] = await tx
    .select()
    .from(billingDiscountReservations)
    .where(
      and(
        eq(billingDiscountReservations.code, code),
        eq(billingDiscountReservations.userId, userId),
        eq(billingDiscountReservations.tenantId, tenantId),
        inArray(billingDiscountReservations.status, [...LIVE_RESERVATION_STATUSES]),
        gt(billingDiscountReservations.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** The caller's most recent live unattached discount reservation for a tenant (D18 T1 / MK-1). */
export async function findLiveReservationForUserTenant(
  ex: any,
  userId: string,
  tenantId: string,
): Promise<DiscountReservationRow | null> {
  const [row] = await ex
    .select()
    .from(billingDiscountReservations)
    .where(
      and(
        eq(billingDiscountReservations.userId, userId),
        eq(billingDiscountReservations.tenantId, tenantId),
        eq(billingDiscountReservations.status, "reserved"),
        gt(billingDiscountReservations.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(billingDiscountReservations.createdAt))
    .limit(1);
  return row ?? null;
}

/** The caller's most recent live bound ('checkout_created') reservation for a tenant (S5). */
export async function findLiveBoundReservationForUserTenant(
  ex: any,
  userId: string,
  tenantId: string,
): Promise<DiscountReservationRow | null> {
  const [row] = await ex
    .select()
    .from(billingDiscountReservations)
    .where(
      and(
        eq(billingDiscountReservations.userId, userId),
        eq(billingDiscountReservations.tenantId, tenantId),
        eq(billingDiscountReservations.status, "checkout_created"),
        gt(billingDiscountReservations.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(billingDiscountReservations.createdAt))
    .limit(1);
  return row ?? null;
}

/** How many redemptions this user has against a code: consumed reservations
 *  plus live holds (per-user caps must count a held slot). */
export async function countUserRedemptions(
  ex: any,
  code: string,
  userId: string,
): Promise<number> {
  const result = (await ex.execute(sql`
    SELECT COUNT(*)::int AS used
    FROM billing_discount_reservations
    WHERE code = ${code} AND user_id = ${userId}
      AND status IN ('reserved', 'checkout_created', 'consumed')
  `)) as Rows;
  return asRows(result)[0]?.used ?? 0;
}

export class DiscountReservationError extends Error {
  constructor(public readonly reason: string) {
    super(reason);
    this.name = "DiscountReservationError";
  }
}

export interface ReserveDiscountArgs {
  code: string;
  discountPct: number;
  userId: string;
  tenantId: string;
  learnerId?: string | null;
  maxRedemptionsPerUser?: number | null;
}

/**
 * Reserve one redemption slot for a buyer, inside the caller's transaction.
 * Idempotent per (code, user, tenant): a live reservation is returned as-is.
 * Throws DiscountReservationError("exhausted" | "per_user_limit_reached" |
 * "inactive" | "not_active_yet" | "expired").
 */
export async function reserveDiscount(
  tx: any,
  args: ReserveDiscountArgs,
): Promise<{
  reservation: DiscountReservationRow;
  alreadyReserved: boolean;
  reusingBoundHold?: boolean;
}> {
  await releaseExpiredReservations(tx, args.code);
  // 1. An unattached 'reserved' hold is reused idempotently (double-click safe),
  //    locked FOR UPDATE inside the transaction.
  const existing = await findLiveUnattachedReservation(tx, args.code, args.userId, args.tenantId);
  if (existing) {
    // A held slot is not a licence to apply a code that has since been
    // switched off (a revoked price campaign) or whose window closed. The
    // budget check is skipped: this reservation already holds its slot.
    const row = await lookupCoupon(tx, args.code);
    const check = row ? validateCouponRow({ ...row, max_redemptions: null }) : { valid: false as const, reason: "inactive" };
    if (!check.valid) throw new DiscountReservationError(check.reason);
    return { reservation: existing, alreadyReserved: true };
  }

  // 2. E5: a parent who comes back from Stripe and checks out again for the
  //    SAME learner with the SAME code reuses their own live 'checkout_created'
  //    hold (the limit of 1 counts subscriptions, not checkout attempts).
  //    A checkout for a DIFFERENT learner never re-binds this hold (S6 / D22 O6).
  if (args.learnerId) {
    const existingForSameLearner = await findLiveBoundReservationForLearner(
      tx,
      args.code,
      args.userId,
      args.tenantId,
      args.learnerId,
    );
    if (existingForSameLearner) {
      const row = await lookupCoupon(tx, args.code);
      const check = row ? validateCouponRow({ ...row, max_redemptions: null }) : { valid: false as const, reason: "inactive" };
      if (!check.valid) throw new DiscountReservationError(check.reason);
      return {
        reservation: existingForSameLearner,
        alreadyReserved: true,
        reusingBoundHold: true,
      };
    }
  }

  // A caller that does not pass the per-user cap (the household checkout,
  // which reserves from the signed snapshot) gets the coupon row's own cap,
  // so a campaign's per-customer limit holds on every checkout path.
  // Per D22 O6 (S6): one redemption discounts one subscription; when the
  // campaign does not explicitly allow >1 per user, default the cap to 1
  // whenever the user already has a bound/consumed reservation on this code.
  const perUserCap =
    args.maxRedemptionsPerUser !== undefined
      ? args.maxRedemptionsPerUser
      : ((await lookupCoupon(tx, args.code))?.max_redemptions_per_user ?? null);
  const effectivePerUserCap = perUserCap ?? 1;
  const used = await countUserRedemptions(tx, args.code, args.userId);
  if (used >= effectivePerUserCap) {
    throw new DiscountReservationError("per_user_limit_reached");
  }
  if (!(await claimRedemptionSlot(tx, args.code))) {
    // Name the real reason (a revoked campaign is `inactive`, a closed
    // window `expired`), not a blanket "exhausted".
    const row = await lookupCoupon(tx, args.code);
    const check = row ? validateCouponRow(row) : { valid: false as const, reason: "inactive" };
    throw new DiscountReservationError(check.valid ? "exhausted" : check.reason);
  }
  const [reservation] = await tx
    .insert(billingDiscountReservations)
    .values({
      code: args.code,
      userId: args.userId,
      tenantId: args.tenantId,
      learnerId: args.learnerId ?? null,
      status: "reserved",
      discountPct: args.discountPct,
      expiresAt: new Date(Date.now() + RESERVATION_TTL_MINUTES * 60_000),
    })
    .returning();
  return { reservation, alreadyReserved: false };
}

/**
 * Bind a reservation to the provider checkout session that now carries the
 * discount, extending the hold to the session's lifetime.
 *
 * E5: locks the hold row inside a transaction and checks that the guarded
 * UPDATE actually modified 1 row. Returns `true` when this checkout won the
 * hold, or `false` when a concurrent checkout already bound it.
 */
export async function attachReservationToCheckout(
  db: any,
  reservationId: string,
  args: {
    checkoutSessionId: string;
    stripeCouponId: string;
    learnerId?: string | null;
    /** Set when retrying checkout for the same learner: must still match the prior session id. */
    expectedCheckoutSessionId?: string | null;
  },
): Promise<boolean> {
  const runAttach = async (tx: any): Promise<boolean> => {
    const lockQuery = tx
      .select()
      .from(billingDiscountReservations)
      .where(eq(billingDiscountReservations.id, reservationId))
      .limit(1);
    const [locked] =
      typeof lockQuery.for === "function" ? await lockQuery.for("update") : await lockQuery;
    if (!locked) return false;

    const whereCond = args.expectedCheckoutSessionId
      ? and(
          eq(billingDiscountReservations.id, reservationId),
          eq(billingDiscountReservations.status, "checkout_created"),
          eq(billingDiscountReservations.checkoutSessionId, args.expectedCheckoutSessionId),
        )
      : and(
          eq(billingDiscountReservations.id, reservationId),
          eq(billingDiscountReservations.status, "reserved"),
        );

    const upd = tx
      .update(billingDiscountReservations)
      .set({
        status: "checkout_created",
        checkoutSessionId: args.checkoutSessionId,
        stripeCouponId: args.stripeCouponId,
        ...(args.learnerId && !locked.learnerId ? { learnerId: args.learnerId } : {}),
        expiresAt: new Date(Date.now() + CHECKOUT_HOLD_HOURS * 3600_000),
      })
      .where(whereCond);
    const updated =
      typeof upd.returning === "function"
        ? await upd.returning({ id: billingDiscountReservations.id })
        : await upd;
    return Array.isArray(updated) && updated.length > 0;
  };

  return typeof db.transaction === "function"
    ? db.transaction((tx: any) => runAttach(tx))
    : runAttach(db);
}

/**
 * Provider-confirmed completion (checkout.session.completed): mark the
 * reservation consumed and write the durable ledger "succeeded" row — the
 * ONLY place a DISCOUNT redemption is recorded as redeemed. Idempotent per
 * session (duplicate webhook deliveries no-op). A confirmation that arrives
 * after the reservation was released re-claims the slot (`late_confirmation`)
 * rather than double-counting or silently dropping the paid discount.
 */
export async function consumeReservationForSession(
  db: any,
  session: {
    id: string;
    amountDiscountCents?: number | null;
    /** Provider-confirmed amount the customer paid for the session
     *  (`amount_total`), recorded for the campaign console's outcome
     *  figures. Absent on rows written before round-2 S2. */
    amountTotalCents?: number | null;
    currency?: string | null;
    /** Fallback when the attach step crashed before stamping the session id
     *  onto the reservation — the session metadata still names it. */
    reservationId?: string | null;
  },
): Promise<DiscountReservationRow | null> {
  return db.transaction(async (tx: any) => {
    let [row] = await tx
      .select()
      .from(billingDiscountReservations)
      .where(eq(billingDiscountReservations.checkoutSessionId, session.id))
      .for("update");
    if (!row && session.reservationId) {
      [row] = await tx
        .select()
        .from(billingDiscountReservations)
        .where(eq(billingDiscountReservations.id, session.reservationId))
        .for("update");
      // Recover the missing binding so later duplicates resolve by session.
      if (row && !row.checkoutSessionId) {
        await tx
          .update(billingDiscountReservations)
          .set({ checkoutSessionId: session.id })
          .where(eq(billingDiscountReservations.id, row.id));
      } else if (row && row.checkoutSessionId !== session.id) {
        // The reservation belongs to a DIFFERENT session — never consume it
        // on the strength of forged/stale metadata.
        return null;
      }
    }
    if (!row) return null;
    if (row.status === "consumed") return row; // duplicate delivery
    const late = row.status === "released" || row.status === "expired";
    if (late) {
      // The slot was returned to the budget but the customer's payment DID
      // carry the discount: re-claim it unconditionally and mark the edge.
      await tx.execute(
        sql`UPDATE billing_coupons SET redemptions = redemptions + 1 WHERE code = ${row.code}`,
      );
    }
    const [updated] = await tx
      .update(billingDiscountReservations)
      .set({
        status: "consumed",
        consumedAt: new Date(),
        amountDiscountCents: session.amountDiscountCents ?? null,
        currency: session.currency ?? null,
        details: {
          ...(row.details ?? {}),
          ...(late ? { late_confirmation: true } : {}),
          ...(session.amountTotalCents != null ? { amountTotalCents: session.amountTotalCents } : {}),
        },
      })
      .where(eq(billingDiscountReservations.id, row.id))
      .returning();
    await tx.execute(sql`
      INSERT INTO billing_coupon_redemptions (
        code, campaign, coupon_type, user_id, email, tenant_id, status, details
      )
      SELECT c.code, c.campaign, 'DISCOUNT', ${row.userId}, NULL, ${row.tenantId}, 'succeeded',
        ${JSON.stringify({
          reservationId: row.id,
          checkoutSessionId: session.id,
          discountPct: row.discountPct,
          amountDiscountCents: session.amountDiscountCents ?? null,
          amountTotalCents: session.amountTotalCents ?? null,
          currency: session.currency ?? null,
          lateConfirmation: late,
        })}::jsonb
      FROM billing_coupons c WHERE c.code = ${row.code}
    `);
    return updated;
  });
}

/**
 * Provider-confirmed abandonment (checkout.session.expired): release the
 * reservation and return its slot to the budget. Idempotent — a session
 * already consumed or already released is untouched.
 */
export async function releaseReservationForSession(
  db: any,
  checkoutSessionId: string,
): Promise<DiscountReservationRow | null> {
  return db.transaction(async (tx: any) => {
    const [row] = await tx
      .select()
      .from(billingDiscountReservations)
      .where(eq(billingDiscountReservations.checkoutSessionId, checkoutSessionId))
      .for("update");
    if (!row) return null;
    if (row.status !== "reserved" && row.status !== "checkout_created") return row;
    const [updated] = await tx
      .update(billingDiscountReservations)
      .set({ status: "released", releasedAt: new Date() })
      .where(eq(billingDiscountReservations.id, row.id))
      .returning();
    await releaseRedemptionSlots(tx, row.code, 1);
    return updated;
  });
}

/** Daily-sweep entrypoint: expire every overdue hold across all codes. */
export async function sweepExpiredDiscountReservations(db: any): Promise<number> {
  return db.transaction((tx: any) => releaseExpiredReservations(tx));
}

/** Narrow helper for route-side cleanup/tests. */
export async function findReservationById(
  db: any,
  id: string,
): Promise<DiscountReservationRow | null> {
  const [row] = await db
    .select()
    .from(billingDiscountReservations)
    .where(eq(billingDiscountReservations.id, id))
    .limit(1);
  return row ?? null;
}
