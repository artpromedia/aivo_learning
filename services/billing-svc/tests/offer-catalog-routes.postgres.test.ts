/**
 * The public catalog and plan checkout, by offer on sale (real routes).
 *
 *   - GET /api/billing/plans serves the offer on sale and names it;
 *   - a checkout for an offer that is no longer on sale creates no session
 *     and returns the current terms (`offer.stale`);
 *   - a checkout confirms the terms it was created from: offer version,
 *     learner, amount, applied trial and first charge date;
 *   - a Price that would charge the wrong amount refuses the sale;
 *   - Free activation states the offer on sale's Free terms.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  FAMILY_OFFER_2026_11_VERSION as NEW,
} from "@aivo/billing-entitlements";

const SKIP = !process.env.DATABASE_URL;
const ENV_NAMES = [
  "AIVO_CONSUMER_OFFER_VERSION",
  "STRIPE_SECRET_KEY",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_PREMIUM",
  "STRIPE_PRICE_PRO_2026_11",
  "STRIPE_PRICE_PREMIUM_2026_11",
  "STRIPE_PRICE_PRO_ANNUAL_2026_11",
  "APP_BILLING_SUCCESS_URL",
  "APP_BILLING_CANCEL_URL",
] as const;
let saved: Record<string, string | undefined> = {};

let app: any;
let db: any;
let schema: any;
let stripeLib: any;
let tenantId: string;
let parentId: string;
let learnerId: string;
let created: any[] = [];
let prices: Record<string, number> = {};

async function parentToken() {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: parentId, role: "PARENT", email: "owner@catalog.test.local", tenantId, name: "Owner" } as any);
}

async function checkout(payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/billing/checkout/session",
    headers: { authorization: `Bearer ${await parentToken()}` },
    payload: { tenantId, learnerId, termsAccepted: true, ...payload },
  });
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  schema = await import("@aivo/db");
  stripeLib = await import("../src/lib/stripe.js");
  const { registerPlanRoutes } = await import("../src/routes/plans.js");
  db = schema.createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(schema.tenants).values({ name: `catalog-${stamp}`, type: "B2C_FAMILY" }).returning();
  tenantId = t.id as string;
  const [p] = await db
    .insert(schema.users)
    .values({ tenantId, name: "Owner", role: "PARENT", email: `owner-${stamp}@catalog.test.local`, emailVerified: true })
    .returning();
  parentId = p.id as string;
  const [kid] = await db
    .insert(schema.users)
    .values({ tenantId, name: "Catalog Kid", role: "LEARNER", email: `kid-${stamp}@catalog.test.local`, emailVerified: true })
    .returning();
  const [l] = await db
    .insert(schema.learners)
    .values({ tenantId, userId: kid.id, parentId, name: "Catalog Kid" })
    .returning();
  learnerId = l.id as string;
  app = Fastify();
  registerPlanRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  if (db) await schema.closeDb(db);
});

beforeEach(() => {
  saved = Object.fromEntries(ENV_NAMES.map((n) => [n, process.env[n]]));
  for (const n of ENV_NAMES) delete process.env[n];
  process.env.STRIPE_SECRET_KEY = "sk_test_catalog";
  process.env.STRIPE_PRICE_PRO = "price_cat_base_pro";
  process.env.STRIPE_PRICE_PREMIUM = "price_cat_base_premium";
  process.env.STRIPE_PRICE_PRO_2026_11 = "price_cat_new_pro";
  process.env.STRIPE_PRICE_PREMIUM_2026_11 = "price_cat_new_premium";
  process.env.APP_BILLING_SUCCESS_URL = "https://app.test/billing/success";
  process.env.APP_BILLING_CANCEL_URL = "https://app.test/billing/cancel";
  created = [];
  prices = {
    price_cat_base_pro: 3999,
    price_cat_base_premium: 5999,
    price_cat_new_pro: 11900,
    price_cat_new_premium: 14999,
  };
  if (SKIP) return;
  stripeLib.resetVerifiedOfferPricesForTests();
  stripeLib.setStripeClientForTests({
    prices: {
      retrieve: async (id: string) => ({
        id,
        unit_amount: prices[id],
        currency: "usd",
        active: true,
        recurring: { interval: "month" },
      }),
    },
    checkout: {
      sessions: {
        create: async (params: any, opts: any) => {
          created.push({ params, opts });
          return { id: `cs_${created.length}`, url: `https://checkout.stripe.test/cs_${created.length}` };
        },
      },
    },
  });
});
afterEach(() => {
  for (const n of ENV_NAMES) {
    if (saved[n] === undefined) delete process.env[n];
    else process.env[n] = saved[n];
  }
  if (!SKIP) stripeLib.setStripeClientForTests(null);
});

test("the public catalog serves the offer on sale and names it", { skip: SKIP }, async () => {
  const base = (await app.inject({ method: "GET", url: "/api/billing/plans" })).json();
  assert.equal(base.offerVersion, BASE);
  const basePro = base.plans.find((p: any) => p.id === "pro");
  assert.deepEqual([basePro.amountCents, basePro.priceLabel, basePro.offerVersion], [3999, "$39.99/learner/month", BASE]);
  assert.equal(basePro.checkoutAvailable, true);

  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const res = await app.inject({ method: "GET", url: "/api/billing/plans" });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.offerVersion, NEW);
  const byId = Object.fromEntries(body.plans.map((p: any) => [p.id, p]));
  assert.deepEqual([byId.free.amountCents, byId.pro.amountCents, byId.premium.amountCents], [0, 11900, 14999]);
  assert.equal(byId.premium.priceLabel, "$149.99/learner/month");
  assert.deepEqual(byId.pro.collaborationLimits, { parent: 2, caregiver: 1, therapist: 0, teacher: 0 });
  assert.equal(byId.pro.homeworkHelper.monthlyMinutes, 120);
  assert.equal(byId.premium.parentIepReport.cadence, "weekly");
  assert.equal(byId.free.homeworkHelper.access, "unavailable");
  assert.equal(byId.pro.trialPromotable, false);
  assert.equal(byId.pro.checkoutAvailable, true);
  // Annual is displayed as data but cannot be bought until its Price exists.
  assert.equal(byId.pro.annualAmountCents, 119000);
  assert.equal(byId.pro.annualCheckoutAvailable, false);
  assert.equal(byId.free.checkoutAvailable, false);
});

test("an offer whose monthly Price is missing is displayed but not purchasable", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  delete process.env.STRIPE_PRICE_PREMIUM_2026_11;
  const body = (await app.inject({ method: "GET", url: "/api/billing/plans" })).json();
  const premium = body.plans.find((p: any) => p.id === "premium");
  assert.equal(premium.amountCents, 14999);
  assert.equal(premium.checkoutAvailable, false);
  const res = await checkout({ planId: "premium", offerVersion: NEW });
  assert.equal(res.statusCode, 503);
  assert.match(res.json().error, /STRIPE_PRICE_PREMIUM_2026_11/);
  assert.equal(created.length, 0);
});

test("a stale offer creates no session and returns the current terms", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const res = await checkout({ planId: "pro", offerVersion: BASE });
  assert.equal(res.statusCode, 409);
  const body = res.json();
  assert.equal(body.code, "offer.stale");
  assert.equal(body.requestedOfferVersion, BASE);
  assert.equal(body.offerVersion, NEW);
  assert.equal(body.plan.amountCents, 11900);
  assert.equal(created.length, 0);
});

test("checkout confirms the terms it was created from", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const startedAt = Date.now();
  const res = await checkout({ planId: "premium", offerVersion: NEW });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.offerVersion, NEW);
  assert.equal(body.plan, "premium");
  assert.equal(body.learnerId, learnerId);
  assert.equal(body.amountCents, 14999);
  assert.equal(body.currency, "USD");
  assert.equal(body.interval, "month");
  assert.equal(body.trialDays, 14);
  const first = new Date(body.firstChargeAt).getTime();
  assert.ok(Math.abs(first - (startedAt + 14 * 86_400_000)) < 60_000);
  assert.equal(created.length, 1);
  assert.equal(created[0].params.line_items[0].price, "price_cat_new_premium");
  assert.equal(created[0].params.subscription_data.trial_period_days, 14);
  assert.equal(created[0].params.metadata.aivo_offer_version, NEW);
  assert.equal(created[0].params.metadata.aivo_learner_id, learnerId);
});

test("an older client that names no offer is sold the offer on sale", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const res = await checkout({ planId: "pro" });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().offerVersion, NEW);
  assert.equal(res.json().amountCents, 11900);
  assert.equal(created[0].params.line_items[0].price, "price_cat_new_pro");
});

test("a Price that would charge the wrong amount refuses the sale", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  prices.price_cat_new_pro = 3999;
  const res = await checkout({ planId: "pro", offerVersion: NEW });
  assert.equal(res.statusCode, 503);
  assert.equal(res.json().code, "offer.price_mismatch");
  assert.equal(created.length, 0);
});

test("the baseline checkout is unchanged", { skip: SKIP }, async () => {
  const res = await checkout({ planId: "pro" });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().offerVersion, BASE);
  assert.equal(res.json().amountCents, 3999);
  assert.equal(created[0].params.line_items[0].price, "price_cat_base_pro");
});

test("Free activation states the Free terms of the offer on sale", { skip: SKIP }, async () => {
  process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
  const res = await app.inject({
    method: "POST",
    url: "/api/billing/free/activate",
    headers: { authorization: `Bearer ${await parentToken()}` },
    payload: { tenantId, learnerId },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.plan, "free");
  assert.equal(body.amountCents, 0);
  assert.equal(body.requiresPaymentMethod, false);
  assert.equal(body.offerVersion, NEW);
  assert.equal(body.weeklyInstructionMinutes, 60);
  assert.deepEqual(body.collaborationLimits, { parent: 2, caregiver: 0, therapist: 0, teacher: 0 });
  assert.equal(body.homeworkHelper.access, "unavailable");
  assert.equal(body.parentIepReport.access, "unavailable");
});
