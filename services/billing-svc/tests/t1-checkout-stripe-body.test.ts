/**
 * D18 T1 (MK-1): parent coupon redemption -> checkout wire -> Stripe session body.
 *
 * Hermetic, DB-free (never skipped) test that exercises the real Fastify routes
 * (`registerCouponRoutes` + `registerPlanRoutes`), `reserveDiscount`,
 * `findLiveReservationForUserTenant`, `priceCampaignGate`,
 * `ensureStripeCouponForDiscount`, and `createPlanCheckoutSession` against an
 * injected Stripe test client (`setStripeClientForTests`).
 *
 * Proves:
 *   1. Redeeming a published DISCOUNT code and posting the exact checkout wire
 *      payload from `LearnerPlanManager` creates a Stripe Checkout Session whose
 *      body carries `discounts: [{ coupon: "AIVO-DISC-SAVE20-20" }]`, omits
 *      `allow_promotion_codes` (non-stacking), stamps discount metadata +
 *      reservation id on both session and subscription, keys idempotency on the
 *      reservation id, and binds the reservation (`checkout_created`).
 *   2. When the wire omits `couponCode` (e.g., after page reload), `plans.ts`
 *      auto-attaches the caller's live reservation for that tenant and sends the
 *      exact same Stripe `discounts` payload.
 *   3. When the caller holds a live reservation for a DIFFERENT plan than the
 *      one bought (e.g., `PROONLY20` scoped to `["pro"]` while buying
 *      `"premium"`), BOTH explicit `couponCode` and omitted `couponCode`
 *      (auto-attached live reservation) fail closed with HTTP 422
 *      `campaign.plan_not_eligible` and NEVER call `stripe.checkout.sessions.create`.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { billingDiscountReservations, subscriptions } from "@aivo/db";
import { listAmountCentsForOffer } from "@aivo/billing-entitlements";
import {
  acquisitionOfferVersion,
  priceEnvForOffer,
  resetVerifiedOfferPricesForTests,
  setStripeClientForTests,
} from "../src/lib/stripe.js";
import { registerCouponRoutes } from "../src/routes/coupons.js";
import { registerPlanRoutes } from "../src/routes/plans.js";

const TENANT_ID = "d1800000-0001-4000-8000-000000000001";
const USER_ID = "d1800000-0001-4000-8000-000000000002";
const LEARNER_ID = "d1800000-0001-4000-8000-000000000003";

interface CouponSeed {
  code: string;
  discount_pct: number;
  plan_ids: string[];
  channels: string[];
  lifecycle?: "draft" | "published" | "revoked";
  max_redemptions?: number | null;
  max_redemptions_per_user?: number | null;
}

interface ReservationRecord {
  id: string;
  code: string;
  userId: string;
  tenantId: string;
  learnerId: string | null;
  status: string;
  discountPct: number;
  checkoutSessionId: string | null;
  stripeCouponId: string | null;
  expiresAt: Date;
  createdAt: Date;
}

/** Extract SQL text + bound parameter values from a Drizzle `sql` object. */
function inspectSql(query: unknown): { text: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  const walk = (node: unknown) => {
    if (node === null || node === undefined) return;
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      if (Array.isArray(obj.value) && obj.value.every((v) => typeof v === "string")) {
        parts.push(obj.value.join(""));
        return;
      }
      if (Array.isArray(obj.queryChunks)) {
        for (const chunk of obj.queryChunks) walk(chunk);
        return;
      }
      params.push(node);
      return;
    }
    params.push(node);
  };
  walk(query);
  return { text: parts.join(" "), params };
}

function createInMemoryBillingDb(seeds: CouponSeed[]) {
  const coupons = new Map<string, Record<string, any>>();
  const campaigns = new Map<string, { lifecycle: string; plan_ids: string[]; channels: string[] }>();
  const reservations: ReservationRecord[] = [];
  let resSeq = 1;

  for (const s of seeds) {
    const code = s.code.toUpperCase();
    coupons.set(code, {
      code,
      description: `${code} test discount`,
      discount_pct: s.discount_pct,
      max_redemptions: s.max_redemptions ?? 100,
      redemptions: 0,
      active: true,
      created_at: new Date().toISOString(),
      expires_at: null,
      coupon_type: "DISCOUNT",
      grants_tier: null,
      grants_plan: null,
      grants_seat_limit: null,
      grants_duration_days: null,
      assigned_email: null,
      max_redemptions_per_user: s.max_redemptions_per_user ?? 1,
      starts_at: null,
      campaign: null,
    });
    campaigns.set(code, {
      lifecycle: s.lifecycle ?? "published",
      plan_ids: s.plan_ids,
      channels: s.channels,
    });
  }

  const db: any = {
    reservations,
    select: () => ({
      from: (table: unknown) => ({
        where: (_cond: unknown) => {
          const resolveRows = () => {
            if (table === subscriptions) return [];
            if (table === billingDiscountReservations) {
              const now = Date.now();
              return reservations
                .filter(
                  (r) =>
                    (r.status === "reserved" || r.status === "checkout_created") &&
                    r.expiresAt.getTime() > now,
                )
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
            }
            return [];
          };
          return {
            orderBy: () => ({
              limit: async (n: number) => resolveRows().slice(0, n),
            }),
            limit: async (n: number) => resolveRows().slice(0, n),
          };
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (vals: Record<string, any>) => ({
        returning: async () => {
          if (table === billingDiscountReservations) {
            const row: ReservationRecord = {
              id: `res-d18-t1-${resSeq++}`,
              code: vals.code,
              userId: vals.userId,
              tenantId: vals.tenantId,
              learnerId: vals.learnerId ?? null,
              status: vals.status ?? "reserved",
              discountPct: vals.discountPct ?? 0,
              checkoutSessionId: null,
              stripeCouponId: null,
              expiresAt: vals.expiresAt instanceof Date ? vals.expiresAt : new Date(Date.now() + 3600_000),
              createdAt: new Date(),
            };
            reservations.push(row);
            return [row];
          }
          return [];
        },
      }),
    }),
    update: (table: unknown) => ({
      set: (patch: Record<string, any>) => ({
        where: async () => {
          if (table === billingDiscountReservations && reservations.length > 0) {
            Object.assign(reservations[reservations.length - 1]!, patch);
          }
          return [];
        },
      }),
    }),
    execute: async (query: unknown) => {
      const { text, params } = inspectSql(query);
      const upper = text.toUpperCase();

      // Rate-limit table hit in POST /api/billing/coupons/redeem
      if (upper.includes("RATE_LIMIT") || upper.includes("COUPON_REDEEM")) {
        return { rows: [{ count: 1, reset_at: new Date(Date.now() + 60_000).toISOString() }] };
      }
      // priceCampaignGate
      if (upper.includes("FROM BILLING_PRICE_CAMPAIGNS")) {
        const code = String(params[0] ?? "").trim().toUpperCase();
        const row = campaigns.get(code);
        return { rows: row ? [row] : [] };
      }
      // lookupCoupon
      if (upper.includes("FROM BILLING_COUPONS")) {
        const code = String(params[0] ?? "").trim().toUpperCase();
        const row = coupons.get(code);
        return { rows: row ? [row] : [] };
      }
      // claimRedemptionSlot
      if (upper.includes("UPDATE BILLING_COUPONS") && upper.includes("REDEMPTIONS + 1")) {
        const code = String(params[0] ?? "").trim().toUpperCase();
        const row = coupons.get(code);
        if (!row || !row.active) return { rows: [] };
        row.redemptions += 1;
        return { rows: [{ redemptions: row.redemptions }] };
      }
      // releaseExpiredReservations
      if (upper.includes("UPDATE BILLING_DISCOUNT_RESERVATIONS")) {
        return { rows: [] };
      }
      // countUserRedemptions
      if (upper.includes("FROM BILLING_DISCOUNT_RESERVATIONS") && upper.includes("COUNT")) {
        const code = String(params[0] ?? "").trim().toUpperCase();
        const userId = String(params[1] ?? "");
        const used = reservations.filter(
          (r) =>
            r.code === code &&
            r.userId === userId &&
            (r.status === "reserved" || r.status === "checkout_created" || r.status === "consumed"),
        ).length;
        return { rows: [{ used }] };
      }
      return { rows: [] };
    },
    transaction: async (fn: (tx: any) => Promise<any>) => fn(db),
  };

  return db;
}

interface CapturedStripeSessionCall {
  body: Record<string, any>;
  options: Record<string, any> | undefined;
}

function installFakeStripe() {
  const createdCoupons: Array<{ body: Record<string, any>; options?: Record<string, any> }> = [];
  const createdSessions: CapturedStripeSessionCall[] = [];
  const storedCoupons = new Map<string, { id: string }>();

  const offerVersion = acquisitionOfferVersion();
  const proAmount = listAmountCentsForOffer("pro", offerVersion);
  const premiumAmount = listAmountCentsForOffer("premium", offerVersion);

  process.env[priceEnvForOffer("pro", "monthly", offerVersion)] = "price_t1_pro_monthly";
  process.env[priceEnvForOffer("premium", "monthly", offerVersion)] = "price_t1_premium_monthly";
  process.env.APP_BILLING_SUCCESS_URL = "https://app.aivolearning.com/parent/billing?checkout=success";
  process.env.APP_BILLING_CANCEL_URL = "https://app.aivolearning.com/parent/billing?checkout=cancel";
  resetVerifiedOfferPricesForTests();

  setStripeClientForTests({
    prices: {
      retrieve: async (priceId: string) => ({
        id: priceId,
        active: true,
        currency: "usd",
        unit_amount: priceId === "price_t1_premium_monthly" ? premiumAmount : proAmount,
        recurring: { interval: "month" },
      }),
    },
    coupons: {
      retrieve: async (id: string) => {
        const hit = storedCoupons.get(id);
        if (!hit) {
          const err: any = new Error("No such coupon");
          err.statusCode = 404;
          err.code = "resource_missing";
          throw err;
        }
        return hit;
      },
      create: async (body: Record<string, any>, options?: Record<string, any>) => {
        createdCoupons.push({ body, options });
        const rec = { id: String(body.id) };
        storedCoupons.set(rec.id, rec);
        return rec;
      },
    },
    checkout: {
      sessions: {
        create: async (body: Record<string, any>, options?: Record<string, any>) => {
          createdSessions.push({ body, options });
          const id = `cs_test_t1_${createdSessions.length}`;
          return { id, url: `https://checkout.stripe.test/${id}` };
        },
      },
    },
  } as any);

  return { createdCoupons, createdSessions };
}

afterEach(() => {
  setStripeClientForTests(null);
  resetVerifiedOfferPricesForTests();
});

async function parentJwt() {
  return signJWT({
    sub: USER_ID,
    tenantId: TENANT_ID,
    role: "PARENT",
    email: "parent@family.test",
  } as never);
}

test("D18 T1: redeem card -> checkout wire -> Stripe session body carries real Stripe coupon and non-stacking policy", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    { code: "SAVE20", discount_pct: 20, plan_ids: ["pro"], channels: ["web_checkout"] },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();

    // Step 1: Parent redeems SAVE20 on CouponRedemptionCard.
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "SAVE20", tenantId: TENANT_ID }),
    });
    assert.equal(redeemRes.statusCode, 200);
    assert.equal(db.reservations.length, 1);
    const reservation = db.reservations[0]!;
    assert.equal(reservation.status, "reserved");

    // Step 2: LearnerPlanManager sends the checkout wire payload carrying couponCode: "SAVE20".
    const checkoutRes = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        selectedSubjects: [],
        termsAccepted: true,
        couponCode: "SAVE20",
      }),
    });
    assert.equal(checkoutRes.statusCode, 200);
    assert.equal(checkoutRes.json().checkoutUrl, "https://checkout.stripe.test/cs_test_t1_1");

    // Step 3: Verify exact Stripe coupon + Checkout Session body.
    assert.equal(stripe.createdCoupons.length, 1);
    assert.equal(stripe.createdCoupons[0]!.body.id, "AIVO-DISC-SAVE20-20");
    assert.equal(stripe.createdCoupons[0]!.body.percent_off, 20);
    assert.equal(stripe.createdCoupons[0]!.body.duration, "once");

    assert.equal(stripe.createdSessions.length, 1);
    const { body, options } = stripe.createdSessions[0]!;
    assert.equal(body.mode, "subscription");
    assert.deepEqual(body.discounts, [{ coupon: "AIVO-DISC-SAVE20-20" }]);
    assert.equal(
      body.allow_promotion_codes,
      undefined,
      "non-stacking rule: allow_promotion_codes must be omitted when discounts is set",
    );
    assert.equal(body.metadata.aivo_plan_id, "pro");
    assert.equal(body.metadata.aivo_learner_id, LEARNER_ID);
    assert.equal(body.metadata.aivo_discount_code, "SAVE20");
    assert.equal(body.metadata.aivo_discount_reservation_id, reservation.id);
    assert.equal(body.subscription_data.metadata.aivo_discount_code, "SAVE20");
    assert.equal(body.subscription_data.metadata.aivo_discount_reservation_id, reservation.id);
    assert.match(String(options?.idempotencyKey ?? ""), new RegExp(`:disc:${reservation.id}`));

    // Reservation bound to session.
    assert.equal(reservation.status, "checkout_created");
    assert.equal(reservation.checkoutSessionId, "cs_test_t1_1");
    assert.equal(reservation.stripeCouponId, "AIVO-DISC-SAVE20-20");
  } finally {
    await app.close();
  }
});

test("D18 T1: live reservation auto-attaches to Stripe session body when checkout wire omits couponCode", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    { code: "SAVE20", discount_pct: 20, plan_ids: ["pro"], channels: ["web_checkout"] },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "SAVE20", tenantId: TENANT_ID }),
    });
    assert.equal(redeemRes.statusCode, 200);

    // Wire omits couponCode (e.g. parent reloaded page after redeeming).
    const checkoutRes = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "pro",
        learnerId: LEARNER_ID,
        termsAccepted: true,
      }),
    });
    assert.equal(checkoutRes.statusCode, 200);
    assert.equal(stripe.createdSessions.length, 1);
    const { body } = stripe.createdSessions[0]!;
    assert.deepEqual(body.discounts, [{ coupon: "AIVO-DISC-SAVE20-20" }]);
    assert.equal(body.allow_promotion_codes, undefined);
    assert.equal(body.metadata.aivo_discount_code, "SAVE20");
  } finally {
    await app.close();
  }
});

test("D18 T1: live reservation for a different plan (Pro-only vs Premium checkout) refuses with 422 and creates no Stripe session", async () => {
  const stripe = installFakeStripe();
  const db = createInMemoryBillingDb([
    { code: "PROONLY20", discount_pct: 20, plan_ids: ["pro"], channels: ["web_checkout"] },
  ]);
  const app = Fastify({ logger: false });
  registerCouponRoutes(app, db);
  registerPlanRoutes(app, db);
  await app.ready();

  try {
    const token = await parentJwt();

    // Parent reserves PROONLY20 (eligible for Pro only).
    const redeemRes = await app.inject({
      method: "POST",
      url: "/api/billing/coupons/redeem",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({ code: "PROONLY20", tenantId: TENANT_ID }),
    });
    assert.equal(redeemRes.statusCode, 200);
    assert.equal(db.reservations[0]!.status, "reserved");

    // Case A: checkout explicitly passes couponCode: "PROONLY20" for planId: "premium".
    const explicitMismatch = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "premium",
        learnerId: LEARNER_ID,
        termsAccepted: true,
        couponCode: "PROONLY20",
      }),
    });
    assert.equal(explicitMismatch.statusCode, 422);
    assert.deepEqual(explicitMismatch.json(), {
      error: "Campaign code cannot be applied",
      code: "campaign.plan_not_eligible",
      reason: "plan_not_eligible",
    });

    // Case B: checkout omits couponCode (e.g. after reload), so findLiveReservationForUserTenant
    // resolves the Pro-only reservation while buying Premium. Must still refuse with 422 rather
    // than silently charging full price or applying a Pro coupon to Premium.
    const implicitMismatch = await app.inject({
      method: "POST",
      url: "/api/billing/checkout/session",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: JSON.stringify({
        tenantId: TENANT_ID,
        planId: "premium",
        learnerId: LEARNER_ID,
        termsAccepted: true,
      }),
    });
    assert.equal(implicitMismatch.statusCode, 422);
    assert.deepEqual(implicitMismatch.json(), {
      error: "Campaign code cannot be applied",
      code: "campaign.plan_not_eligible",
      reason: "plan_not_eligible",
    });

    // Neither attempt may create a Stripe coupon or Checkout Session, and the live reservation stays intact.
    assert.equal(stripe.createdCoupons.length, 0);
    assert.equal(stripe.createdSessions.length, 0);
    assert.equal(db.reservations[0]!.status, "reserved");
  } finally {
    await app.close();
  }
});
