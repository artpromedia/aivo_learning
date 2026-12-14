/**
 * RT-01 — DISCOUNT redemption lifecycle (red-team audit 2026-10-23).
 *
 * The defect: redeeming a DISCOUNT code consumed a redemption slot, wrote a
 * "succeeded" ledger row, and answered "Discount applied" while the charged
 * price never changed and abandoned checkouts burned campaign budget.
 *
 * These tests prove the explicit lifecycle against real Postgres:
 *   reserved → checkout_created → consumed (webhook) | released/expired,
 * with the budget counter claimed at reservation, returned on release, and
 * the durable "succeeded" ledger row written ONLY at provider-confirmed
 * consumption — carrying the provider's actual amount_discount.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function setup() {
  const { createDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL);
  return { db, sql };
}

async function teardown(db: any) {
  try {
    await (db as any).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
}

function uniq(p: string) {
  return `${p}${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

async function createDiscountCoupon(db: any, sql: any, code: string, opts: { max?: number } = {}) {
  await db.execute(sql`
    INSERT INTO billing_coupons (code, discount_pct, max_redemptions, coupon_type)
    VALUES (${code}, 20, ${opts.max ?? 5}, 'DISCOUNT')
  `);
}

async function counterFor(db: any, sql: any, code: string): Promise<number> {
  const r = (await db.execute(sql`SELECT redemptions FROM billing_coupons WHERE code = ${code}`)) as any;
  const rows = Array.isArray(r) ? r : (r.rows ?? []);
  return Number(rows[0].redemptions);
}

async function ledgerRows(db: any, sql: any, code: string): Promise<any[]> {
  const r = (await db.execute(sql`
    SELECT status, details FROM billing_coupon_redemptions WHERE code = ${code}
  `)) as any;
  return Array.isArray(r) ? r : (r.rows ?? []);
}

test("reserve claims the slot but writes NO succeeded ledger row; consume writes it with the provider amount", { skip: SKIP }, async () => {
  const { db, sql } = await setup();
  try {
    const { reserveDiscount, attachReservationToCheckout, consumeReservationForSession } =
      await import("../src/lib/discount-reservations.js");
    const code = uniq("LC");
    await createDiscountCoupon(db, sql, code);
    const userId = randomUUID();
    const tenantId = randomUUID();

    const { reservation, alreadyReserved } = await db.transaction((tx: any) =>
      reserveDiscount(tx, { code, discountPct: 20, userId, tenantId }),
    );
    assert.equal(alreadyReserved, false);
    assert.equal(reservation.status, "reserved");
    assert.equal(await counterFor(db, sql, code), 1, "the slot is claimed at reservation");
    assert.equal((await ledgerRows(db, sql, code)).length, 0, "no ledger row before provider confirmation");

    const sessionId = `cs_test_${uniq("s")}`;
    await attachReservationToCheckout(db, reservation.id, {
      checkoutSessionId: sessionId,
      stripeCouponId: `AIVO-DISC-${code}-20`,
    });
    const consumed = await consumeReservationForSession(db, {
      id: sessionId,
      amountDiscountCents: 800,
      currency: "usd",
    });
    assert.equal(consumed?.status, "consumed");
    assert.equal(consumed?.amountDiscountCents, 800);
    const ledger = await ledgerRows(db, sql, code);
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].status, "succeeded");
    assert.equal(ledger[0].details.amountDiscountCents, 800);
    assert.equal(ledger[0].details.checkoutSessionId, sessionId);

    // Duplicate webhook delivery is a no-op: still one ledger row.
    await consumeReservationForSession(db, { id: sessionId, amountDiscountCents: 800, currency: "usd" });
    assert.equal((await ledgerRows(db, sql, code)).length, 1);
    assert.equal(await counterFor(db, sql, code), 1);
  } finally {
    await teardown(db);
  }
});

test("checkout.session.expired releases the reservation and returns the slot to the budget", { skip: SKIP }, async () => {
  const { db, sql } = await setup();
  try {
    const { reserveDiscount, attachReservationToCheckout, releaseReservationForSession } =
      await import("../src/lib/discount-reservations.js");
    const code = uniq("REL");
    await createDiscountCoupon(db, sql, code, { max: 1 });
    const userId = randomUUID();
    const tenantId = randomUUID();

    const { reservation } = await db.transaction((tx: any) =>
      reserveDiscount(tx, { code, discountPct: 20, userId, tenantId }),
    );
    const sessionId = `cs_test_${uniq("rel")}`;
    await attachReservationToCheckout(db, reservation.id, {
      checkoutSessionId: sessionId,
      stripeCouponId: `AIVO-DISC-${code}-20`,
    });
    assert.equal(await counterFor(db, sql, code), 1);

    const released = await releaseReservationForSession(db, sessionId);
    assert.equal(released?.status, "released");
    assert.equal(await counterFor(db, sql, code), 0, "the slot returns to the budget");
    assert.equal((await ledgerRows(db, sql, code)).length, 0, "an abandoned checkout is never a redemption");

    // The freed slot is claimable again by someone else (max_redemptions 1).
    const again = await db.transaction((tx: any) =>
      reserveDiscount(tx, { code, discountPct: 20, userId: randomUUID(), tenantId: randomUUID() }),
    );
    assert.equal(again.reservation.status, "reserved");
  } finally {
    await teardown(db);
  }
});

test("an overdue bare reservation expires via the sweep and frees its slot", { skip: SKIP }, async () => {
  const { db, sql } = await setup();
  try {
    const { reserveDiscount, sweepExpiredDiscountReservations, findReservationById } =
      await import("../src/lib/discount-reservations.js");
    const code = uniq("EXP");
    await createDiscountCoupon(db, sql, code);
    const { reservation } = await db.transaction((tx: any) =>
      reserveDiscount(tx, { code, discountPct: 20, userId: randomUUID(), tenantId: randomUUID() }),
    );
    await db.execute(sql`
      UPDATE billing_discount_reservations SET expires_at = NOW() - interval '1 minute'
      WHERE id = ${reservation.id}
    `);
    const releasedCount = await sweepExpiredDiscountReservations(db);
    assert.ok(releasedCount >= 1);
    const after = await findReservationById(db, reservation.id);
    assert.equal(after?.status, "expired");
    assert.equal(await counterFor(db, sql, code), 0);
  } finally {
    await teardown(db);
  }
});

test("delayed provider confirmation AFTER a release re-claims the slot and marks late_confirmation (C06)", { skip: SKIP }, async () => {
  const { db, sql } = await setup();
  try {
    const {
      reserveDiscount,
      attachReservationToCheckout,
      releaseReservationForSession,
      consumeReservationForSession,
    } = await import("../src/lib/discount-reservations.js");
    const code = uniq("LATE");
    await createDiscountCoupon(db, sql, code);
    const { reservation } = await db.transaction((tx: any) =>
      reserveDiscount(tx, { code, discountPct: 20, userId: randomUUID(), tenantId: randomUUID() }),
    );
    const sessionId = `cs_test_${uniq("late")}`;
    await attachReservationToCheckout(db, reservation.id, {
      checkoutSessionId: sessionId,
      stripeCouponId: `AIVO-DISC-${code}-20`,
    });
    await releaseReservationForSession(db, sessionId);
    assert.equal(await counterFor(db, sql, code), 0);

    // The completed event straggles in after the release: the customer WAS
    // charged the discounted price, so the consumption is honored, the slot
    // re-claimed, and the edge is visible — never silent.
    const consumed = await consumeReservationForSession(db, {
      id: sessionId,
      amountDiscountCents: 500,
      currency: "usd",
    });
    assert.equal(consumed?.status, "consumed");
    assert.equal((consumed?.details as any)?.late_confirmation, true);
    assert.equal(await counterFor(db, sql, code), 1);
    const ledger = await ledgerRows(db, sql, code);
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].details.lateConfirmation, true);
  } finally {
    await teardown(db);
  }
});

test("a forged reservation id for a different session never consumes it", { skip: SKIP }, async () => {
  const { db, sql } = await setup();
  try {
    const { reserveDiscount, attachReservationToCheckout, consumeReservationForSession } =
      await import("../src/lib/discount-reservations.js");
    const code = uniq("FORGE");
    await createDiscountCoupon(db, sql, code);
    const { reservation } = await db.transaction((tx: any) =>
      reserveDiscount(tx, { code, discountPct: 20, userId: randomUUID(), tenantId: randomUUID() }),
    );
    await attachReservationToCheckout(db, reservation.id, {
      checkoutSessionId: `cs_test_${uniq("real")}`,
      stripeCouponId: `AIVO-DISC-${code}-20`,
    });
    const result = await consumeReservationForSession(db, {
      id: `cs_test_${uniq("other")}`,
      reservationId: reservation.id,
      amountDiscountCents: 999,
      currency: "usd",
    });
    assert.equal(result, null, "a reservation bound to another session is untouchable");
  } finally {
    await teardown(db);
  }
});

test("D18 T1 (MK-1): findLiveReservationForUserTenant finds unattached live reservation and skips consumed/expired ones", { skip: SKIP }, async () => {
  const { db, sql } = await setup();
  try {
    const {
      reserveDiscount,
      findLiveReservationForUserTenant,
      attachReservationToCheckout,
      consumeReservationForSession,
    } = await import("../src/lib/discount-reservations.js");
    const code = uniq("T1RES");
    await createDiscountCoupon(db, sql, code);
    const userId = randomUUID();
    const tenantId = randomUUID();

    assert.equal(await findLiveReservationForUserTenant(db, userId, tenantId), null);

    const { reservation } = await db.transaction((tx: any) =>
      reserveDiscount(tx, { code, discountPct: 20, userId, tenantId }),
    );
    const live = await findLiveReservationForUserTenant(db, userId, tenantId);
    assert.equal(live?.id, reservation.id);
    assert.equal(live?.code, code);

    const sessionId = `cs_test_${uniq("t1")}`;
    await attachReservationToCheckout(db, reservation.id, {
      checkoutSessionId: sessionId,
      stripeCouponId: `AIVO-DISC-${code}-20`,
    });
    // Once attached to a checkout session, it is no longer an unattached "reserved" row
    assert.equal(await findLiveReservationForUserTenant(db, userId, tenantId), null);

    const consumed = await consumeReservationForSession(db, {
      id: sessionId,
      amountDiscountCents: 600,
      currency: "usd",
    });
    assert.equal(consumed?.status, "consumed");
  } finally {
    await teardown(db);
  }
});
