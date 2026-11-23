/**
 * Consumer offer contract in billing-svc (canonical 2026-11-21.1 family offer).
 *
 * What these tests hold:
 *   - 2026-11-21.1 is the sole canonical consumer offer and sells directly on
 *     STRIPE_PRICE_PRO ($119/mo), STRIPE_PRICE_PREMIUM ($149.99/mo), and optional
 *     STRIPE_PRICE_PRO_ANNUAL / STRIPE_PRICE_PREMIUM_ANNUAL;
 *   - a missing Price fails loud (StripeNotConfiguredError);
 *   - a Price that would charge an amount other than the offer displays
 *     (including old $39.99 / $59.99 Prices) refuses the sale;
 *   - the served catalog emits 2026-11-21.1 prices, care-team seats, Homework
 *     Helper, and parent IEP report terms by default;
 *   - App Store and Google Play canonical products (aivo.pro.monthly,
 *     aivo.premium.monthly) map directly to 2026-11-21.1.
 *
 * No database: pure functions and a stand-in Stripe client.
 */
import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_CONSUMER_OFFER_VERSION as OFFER,
  FAMILY_OFFER_2026_11_VERSION as LEGACY_NOV,
  FAMILY_TRIAL_OFFER_VERSION as NEW,
  PLAN_CATALOG,
  getDisplayPrice,
} from "@aivo/billing-entitlements";
import { assignmentPlanVersion } from "../src/lib/learner-assignments.js";
import {
  STRIPE_METADATA_CONSENT_VERSION_KEY,
  STRIPE_METADATA_OFFER_VERSION_KEY,
  StripeNotConfiguredError,
  StripePriceMismatchError,
  acquisitionOfferVersion,
  annualPriceConfigured,
  assertStripePriceMatchesOffer,
  createPlanCheckoutSession,
  getPlanForPriceId,
  getPriceIdForPlan,
  getPriceIdForPlanInterval,
  offerPriceConfigProblems,
  resetVerifiedOfferPricesForTests,
  resolveStripePrice,
  setStripeClientForTests,
} from "../src/lib/stripe.js";
import {
  homeworkHelperFeatureLine,
  monthlyListCentsForSubscription,
  offerSaleReadiness,
  parentIepReportFeatureLine,
  seatsFeatureLine,
  servedPlanCatalog,
} from "../src/lib/offer-catalog.js";
import { resolveAppleProduct } from "../src/lib/apple.js";
import { resolveGoogleProduct } from "../src/lib/google.js";

const ENV_NAMES = [
  "AIVO_CONSUMER_OFFER_VERSION",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_PREMIUM",
  "STRIPE_PRICE_PRO_ANNUAL",
  "STRIPE_PRICE_PREMIUM_ANNUAL",
  "STRIPE_PRICE_PRO_TRIAL30",
  "STRIPE_PRICE_PREMIUM_TRIAL30",
  "STRIPE_PRICE_PRO_ANNUAL_TRIAL30",
  "STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30",
  "APPLE_PRODUCT_PRO",
  "APPLE_PRODUCT_PREMIUM",
  "GOOGLE_PRODUCT_PRO",
  "GOOGLE_PRODUCT_PREMIUM",
  "STRIPE_SECRET_KEY",
  "APP_BILLING_SUCCESS_URL",
  "APP_BILLING_CANCEL_URL",
] as const;
let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = Object.fromEntries(ENV_NAMES.map((n) => [n, process.env[n]]));
  for (const n of ENV_NAMES) delete process.env[n];
  process.env.STRIPE_PRICE_PRO = "price_pro_m";
  process.env.STRIPE_PRICE_PREMIUM = "price_premium_m";
  process.env.STRIPE_PRICE_PRO_ANNUAL = "price_pro_y";
  process.env.STRIPE_PRICE_PRO_TRIAL30 = "price_pro_t30_m";
  process.env.STRIPE_PRICE_PREMIUM_TRIAL30 = "price_premium_t30_m";
  process.env.STRIPE_PRICE_PRO_ANNUAL_TRIAL30 = "price_pro_t30_y";
  process.env.APP_BILLING_SUCCESS_URL = "https://app.test/billing/success";
  process.env.APP_BILLING_CANCEL_URL = "https://app.test/billing/cancel";
  resetVerifiedOfferPricesForTests();
});
afterEach(() => {
  for (const n of ENV_NAMES) {
    if (saved[n] === undefined) delete process.env[n];
    else process.env[n] = saved[n];
  }
  setStripeClientForTests(null);
});

// ── the stamp ───────────────────────────────────────────────────────────────

describe("assignmentPlanVersion", () => {
  const live = (planId: string, planVersion: string, item = "si_1") => ({
    planId,
    planVersion,
    status: "active",
    subscriptionItemId: item,
  });

  it("a renewal that names no offer keeps the stored stamp (including historical 2026-11-21.1)", () => {
    assert.equal(OFFER, NEW);
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_1",
        existing: live("pro", OFFER),
      }),
      OFFER,
    );
    assert.equal(
      assignmentPlanVersion({
        planId: "premium",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_1",
        existing: live("premium", LEGACY_NOV),
      }),
      LEGACY_NOV,
    );
  });

  it("a new purchase is stamped with the offer of its Price", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "premium",
        incomingOfferVersion: NEW,
        incomingSubscriptionItemId: "si_9",
        existing: null,
      }),
      NEW,
    );
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: LEGACY_NOV,
        incomingSubscriptionItemId: "si_8",
        existing: null,
      }),
      LEGACY_NOV,
    );
  });

  it("a new purchase whose record names no offer or an unknown version stamps the canonical offer", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_9",
        existing: null,
      }),
      OFFER,
    );
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: "not-a-version",
        incomingSubscriptionItemId: "si_9",
        existing: null,
      }),
      OFFER,
    );
  });

  it("a paused subscription that resumes keeps its stamp; a replaced canceled one starts fresh", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_1",
        existing: { planId: "pro", planVersion: LEGACY_NOV, status: "inactive", subscriptionItemId: "si_1" },
      }),
      LEGACY_NOV,
    );
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_2",
        existing: { planId: "pro", planVersion: LEGACY_NOV, status: "canceled", subscriptionItemId: "si_1" },
      }),
      OFFER,
    );
  });

  it("a renewal reconciles an older unregistered stamp from the purchase record", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: resolveStripePrice("price_pro_m")!.offerVersion,
        incomingSubscriptionItemId: "si_1",
        existing: live("pro", "2026-06-25.1"),
      }),
      LEGACY_NOV,
    );
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: resolveStripePrice("price_pro_t30_m")!.offerVersion,
        incomingSubscriptionItemId: "si_2",
        existing: live("pro", "2026-06-25.1", "si_2"),
      }),
      NEW,
    );
  });

  it("enterprise assignments keep the contract plane's stamp", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "enterprise",
        incomingOfferVersion: NEW,
        incomingSubscriptionItemId: null,
        existing: null,
      }),
      PLAN_CATALOG.enterprise.version,
    );
  });
});

// ── prices ──────────────────────────────────────────────────────────────────

describe("offer Stripe Prices", () => {
  it("an unconfigured deployment sells 2026-11-22.1 directly on STRIPE_PRICE_*_TRIAL30 while retaining 2026-11-21.1 Prices", () => {
    assert.equal(acquisitionOfferVersion(), NEW);
    assert.equal(getPriceIdForPlan("pro"), "price_pro_t30_m");
    assert.equal(getPriceIdForPlan("premium"), "price_premium_t30_m");
    assert.equal(getPriceIdForPlanInterval("pro", "annual"), "price_pro_t30_y");
    assert.equal(getPriceIdForPlan("pro", LEGACY_NOV), "price_pro_m");
    assert.equal(getPriceIdForPlan("premium", LEGACY_NOV), "price_premium_m");
  });

  it("a missing Price fails loud with the exact env var name", () => {
    delete process.env.STRIPE_PRICE_PRO_TRIAL30;
    assert.throws(
      () => getPriceIdForPlan("pro"),
      (e: unknown) => e instanceof StripeNotConfiguredError && /STRIPE_PRICE_PRO_TRIAL30/.test(String(e)),
    );
    assert.throws(
      () => getPriceIdForPlanInterval("premium", "annual"),
      (e: unknown) =>
        e instanceof StripeNotConfiguredError && /STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30/.test(String(e)),
    );
    assert.equal(annualPriceConfigured("premium"), false);
    assert.equal(annualPriceConfigured("pro"), true);
  });

  it("an unregistered offer version (including removed 2026-08-15.1) is a boot error", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = "2026-11";
    assert.throws(() => acquisitionOfferVersion(), /not a registered consumer offer version/);
    process.env.AIVO_CONSUMER_OFFER_VERSION = "2026-08-15.1";
    assert.throws(() => acquisitionOfferVersion(), /not a registered consumer offer version/);
  });

  it("a billed Price names its plan, offer and interval for both 2026-11-22.1 and historical 2026-11-21.1", () => {
    assert.deepEqual(resolveStripePrice("price_pro_t30_m"), { plan: "pro", offerVersion: NEW, interval: "monthly" });
    assert.deepEqual(resolveStripePrice("price_pro_t30_y"), { plan: "pro", offerVersion: NEW, interval: "annual" });
    assert.deepEqual(resolveStripePrice("price_premium_t30_m"), {
      plan: "premium",
      offerVersion: NEW,
      interval: "monthly",
    });
    assert.deepEqual(resolveStripePrice("price_pro_m"), { plan: "pro", offerVersion: LEGACY_NOV, interval: "monthly" });
    assert.deepEqual(resolveStripePrice("price_pro_y"), { plan: "pro", offerVersion: LEGACY_NOV, interval: "annual" });
    assert.deepEqual(resolveStripePrice("price_premium_m"), {
      plan: "premium",
      offerVersion: LEGACY_NOV,
      interval: "monthly",
    });
    assert.equal(resolveStripePrice("price_unknown"), null);
    assert.equal(getPlanForPriceId("price_pro_t30_m"), "pro");
    assert.equal(getPlanForPriceId("price_pro_m"), "pro");
  });

  it("a Price configured for two plan slots is reported and blocks readiness", () => {
    process.env.STRIPE_PRICE_PREMIUM_TRIAL30 = "price_pro_t30_m";
    assert.deepEqual(offerPriceConfigProblems(), [
      "STRIPE_PRICE_PREMIUM_TRIAL30 reuses the Stripe Price configured in STRIPE_PRICE_PRO_TRIAL30",
    ]);
    assert.equal(offerSaleReadiness(NEW).readyForMonthlyCheckout, false);
  });

  it("readiness reports configured and missing env vars for each rail", () => {
    const r = offerSaleReadiness(NEW);
    assert.equal(r.readyForMonthlyCheckout, true);
    assert.equal(r.onSale, true);
    assert.deepEqual(r.stripe.pro.annual, { env: "STRIPE_PRICE_PRO_ANNUAL_TRIAL30", configured: true });
    assert.deepEqual(r.stripe.premium.annual, { env: "STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30", configured: false });
    delete process.env.STRIPE_PRICE_PREMIUM_TRIAL30;
    assert.equal(offerSaleReadiness(NEW).readyForMonthlyCheckout, false);
  });
});

// ── the amount check ────────────────────────────────────────────────────────

function stripeWithPrices(prices: Record<string, { unit_amount: number; currency?: string; interval?: string; active?: boolean }>) {
  const created: any[] = [];
  const retrieved: string[] = [];
  const client = {
    prices: {
      retrieve: async (id: string) => {
        retrieved.push(id);
        const p = prices[id];
        if (!p) throw new Error(`no such price ${id}`);
        return {
          id,
          unit_amount: p.unit_amount,
          currency: p.currency ?? "usd",
          active: p.active ?? true,
          recurring: { interval: p.interval ?? "month" },
        };
      },
    },
    checkout: {
      sessions: {
        create: async (params: any, opts: any) => {
          created.push({ params, opts });
          return { id: "cs_test_1", url: "https://checkout.stripe.test/cs_test_1" };
        },
      },
    },
  };
  setStripeClientForTests(client);
  return { created, retrieved };
}

describe("assertStripePriceMatchesOffer", () => {
  it("passes a Price that charges what the offer displays, and remembers it", async () => {
    const { retrieved } = stripeWithPrices({ price_pro_t30_m: { unit_amount: 11900 } });
    const args = { priceId: "price_pro_t30_m", plan: "pro" as const, interval: "monthly" as const, offerVersion: NEW };
    await assertStripePriceMatchesOffer(args);
    await assertStripePriceMatchesOffer(args);
    assert.deepEqual(retrieved, ["price_pro_t30_m"]);
  });

  it("refuses a Price that charges the removed $39.99 or $59.99 amounts", async () => {
    stripeWithPrices({
      price_pro_t30_m: { unit_amount: 3999 },
      price_premium_t30_m: { unit_amount: 5999 },
    });
    await assert.rejects(
      assertStripePriceMatchesOffer({ priceId: "price_pro_t30_m", plan: "pro", interval: "monthly", offerVersion: NEW }),
      (e: unknown) => e instanceof StripePriceMismatchError && /unit_amount 3999 != 11900/.test(String(e)),
    );
    await assert.rejects(
      assertStripePriceMatchesOffer({ priceId: "price_premium_t30_m", plan: "premium", interval: "monthly", offerVersion: NEW }),
      (e: unknown) => e instanceof StripePriceMismatchError && /unit_amount 5999 != 14999/.test(String(e)),
    );
  });

  it("refuses the wrong currency, interval, or an archived Price", async () => {
    stripeWithPrices({
      p_cur: { unit_amount: 14999, currency: "cad" },
      p_int: { unit_amount: 14999, interval: "year" },
      p_arch: { unit_amount: 14999, active: false },
      p_annual: { unit_amount: 149990, interval: "year" },
    });
    for (const priceId of ["p_cur", "p_int", "p_arch"]) {
      await assert.rejects(
        assertStripePriceMatchesOffer({ priceId, plan: "premium", interval: "monthly", offerVersion: NEW }),
        StripePriceMismatchError,
      );
    }
    // Annual = monthly list x 10, billed yearly.
    await assertStripePriceMatchesOffer({ priceId: "p_annual", plan: "premium", interval: "annual", offerVersion: NEW });
  });
});

// ── checkout ────────────────────────────────────────────────────────────────

describe("createPlanCheckoutSession", () => {
  const args = {
    tenantId: "tenant-1",
    userId: "user-1",
    customerId: null,
    customerEmail: "parent@example.test",
    plan: "pro" as const,
    learnerId: "learner-1",
    termsAcceptedAt: new Date("2026-11-22T10:00:00Z"),
  };

  it("sells 2026-11-22.1 by default on STRIPE_PRICE_PRO_TRIAL30 with 0 provider trial days and its stamp", async () => {
    const { created } = stripeWithPrices({ price_pro_t30_m: { unit_amount: 11900 } });
    await createPlanCheckoutSession(args);
    assert.equal(created.length, 1);
    const { params, opts } = created[0];
    assert.equal(params.line_items[0].price, "price_pro_t30_m");
    assert.equal(params.line_items[0].quantity, 1);
    for (const md of [params.metadata, params.subscription_data.metadata]) {
      assert.equal(md[STRIPE_METADATA_OFFER_VERSION_KEY], NEW);
      assert.equal(md[STRIPE_METADATA_CONSENT_VERSION_KEY], NEW);
      assert.equal(md.aivo_learner_id, "learner-1");
    }
    assert.equal(params.subscription_data.trial_period_days, undefined);
    assert.equal(opts.idempotencyKey, "checkout:plan:tenant-1:pro:user-1:learner-1");
  });

  it("can still sell historical 2026-11-21.1 when configured via AIVO_CONSUMER_OFFER_VERSION", async () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = LEGACY_NOV;
    const { created } = stripeWithPrices({ price_pro_m: { unit_amount: 11900 } });
    await createPlanCheckoutSession(args);
    assert.equal(created.length, 1);
    assert.equal(created[0].params.line_items[0].price, "price_pro_m");
    assert.equal(created[0].params.subscription_data.trial_period_days, 14);
  });

  it("creates no session when STRIPE_PRICE_PRO_TRIAL30 would charge the wrong amount", async () => {
    const { created } = stripeWithPrices({ price_pro_t30_m: { unit_amount: 3999 } });
    await assert.rejects(createPlanCheckoutSession(args), StripePriceMismatchError);
    assert.equal(created.length, 0);
  });

  it("a repeat purchase carries no trial", async () => {
    const { created } = stripeWithPrices({ price_pro_t30_m: { unit_amount: 11900 } });
    await createPlanCheckoutSession({ ...args, skipTrial: true });
    assert.equal(created[0].params.subscription_data.trial_period_days, undefined);
    assert.equal(created[0].params.payment_method_collection, "always");
  });
});

// ── the served catalog ──────────────────────────────────────────────────────

describe("servedPlanCatalog", () => {
  it("serves 2026-11-22.1 prices, seats, Homework Helper, IEP terms, and non-renewing familyTrial by default", () => {
    const plans = servedPlanCatalog();
    assert.deepEqual(plans.map((p) => p.id), ["free", "pro", "premium", "enterprise"]);
    const [free, pro, premium, enterprise] = plans;
    for (const p of plans) {
      const def = PLAN_CATALOG[p.id];
      assert.equal(p.amountCents, def.amountCents);
      assert.equal(p.priceLabel, getDisplayPrice(p.id));
      assert.equal(p.version, NEW);
      assert.equal(p.offerVersion, NEW);
      assert.deepEqual(p.collaborationLimits, def.collaborationLimits);
      assert.equal(p.trialDays, def.trialDays);
    }
    assert.deepEqual([free.amountCents, pro.amountCents, premium.amountCents], [0, 11900, 14999]);
    assert.deepEqual([pro.priceLabel, premium.priceLabel], ["$119/learner/month", "$149.99/learner/month"]);
    assert.deepEqual([pro.annualAmountCents, premium.annualAmountCents], [119000, 149990]);
    assert.deepEqual(free.collaborationLimits, { parent: 2, caregiver: 0, therapist: 0, teacher: 0 });
    assert.deepEqual(free.homeworkHelper, {
      access: "unavailable",
      monthlyActiveSeconds: null,
      monthlyMinutes: null,
      drawsOnWeeklyLearningPool: false,
    });
    assert.deepEqual(pro.homeworkHelper, {
      access: "limited",
      monthlyActiveSeconds: 7200,
      monthlyMinutes: 120,
      drawsOnWeeklyLearningPool: false,
    });
    assert.deepEqual(premium.parentIepReport, { access: "included", cadence: "weekly" });
    assert.deepEqual(free.parentIepReport, { access: "unavailable", cadence: "none" });
    assert.equal(free.weeklyInstructionMinutes, 60);
    assert.equal(enterprise.amountCents, null);
    assert.equal(enterprise.homeworkHelper, null);
    assert.deepEqual(pro.familyTrial, {
      durationDays: 30,
      autoRenews: false,
      requiresPaymentMethod: false,
      nextPlan: "free",
    });
    assert.equal(free.familyTrial, null);
  });

  it("derives family-language feature lines from the terms", () => {
    const [free, pro, premium] = servedPlanCatalog(NEW);
    assert.ok(free.features.includes("2 parent accounts for one learner"));
    assert.ok(free.features.includes("Homework Helper is not included"));
    assert.ok(free.features.includes("No parent IEP viewing, reports or recommendations"));
    assert.ok(pro.features.includes("2 parents and 1 caregiver"));
    assert.ok(pro.features.includes("2 hours of Homework Helper each month"));
    assert.ok(pro.features.includes("1 parent IEP progress report with recommendations each month"));
    assert.ok(premium.features.includes("2 parents, up to 3 caregivers, 1 therapist and 1 optional teacher"));
    assert.ok(premium.features.includes("Unlimited Homework Helper"));
    assert.ok(premium.features.includes("Weekly parent IEP progress report with recommendations"));
  });

  it("does not advertise an unconfirmed provider trial on retained 2026-11-21.1", () => {
    const [, pro, premium] = servedPlanCatalog(LEGACY_NOV);
    for (const p of [pro, premium]) {
      assert.equal(p.trialDays, 14);
      assert.equal(p.trialTermsStatus, "pending_commercial_confirmation");
      assert.equal(p.trialPromotable, false);
      assert.ok(!p.features.some((f) => /free trial/i.test(f)));
    }
  });

  it("feature-line helpers cover the shapes a later offer could take", () => {
    assert.equal(seatsFeatureLine({ parent: 1, caregiver: 0, therapist: 0, teacher: 0 }), "1 parent account for one learner");
    assert.equal(seatsFeatureLine({ parent: 0, caregiver: 0, therapist: 0, teacher: 0 }), null);
    const terms = (hh: any, r: any) => ({ homeworkHelper: hh, parentIepReport: r }) as any;
    assert.equal(
      homeworkHelperFeatureLine(terms({ access: "limited", monthlyActiveSeconds: 5400 }, null)),
      "90 minutes of Homework Helper each month",
    );
    assert.equal(
      parentIepReportFeatureLine(terms(null, { access: "included", cadence: "on_demand" })),
      "Parent progress reports with recommendations",
    );
  });
});

// ── what an existing subscription pays ──────────────────────────────────────

describe("monthlyListCentsForSubscription", () => {
  it("prices rows from both 2026-11-22.1 and historical 2026-11-21.1 offers", () => {
    assert.equal(monthlyListCentsForSubscription({ plan: "pro", stripePriceId: "price_pro_t30_m" }), 11900);
    assert.equal(monthlyListCentsForSubscription({ plan: "premium", stripePriceId: "price_premium_t30_m" }), 14999);
    assert.equal(monthlyListCentsForSubscription({ plan: "pro", stripePriceId: "price_pro_m" }), 11900);
    assert.equal(monthlyListCentsForSubscription({ plan: "premium", stripePriceId: "price_premium_m" }), 14999);
    assert.equal(monthlyListCentsForSubscription({ plan: "pro", stripePriceId: null }), 11900);
    assert.equal(monthlyListCentsForSubscription({ plan: "premium", stripePriceId: "price_x" }), 14999);
    assert.equal(monthlyListCentsForSubscription({ plan: "family" }), 14999);
    assert.equal(monthlyListCentsForSubscription({ plan: "enterprise" }), null);
  });
});

// ── store rails ─────────────────────────────────────────────────────────────

describe("store products", () => {
  it("canonical store products resolve to the active offer version", () => {
    assert.deepEqual(resolveAppleProduct("aivo.pro.monthly"), { plan: "pro", offerVersion: NEW });
    assert.deepEqual(resolveGoogleProduct("aivo.premium.monthly"), { plan: "premium", offerVersion: NEW });
  });

  it("env overrides for store products also resolve to the active offer version", () => {
    process.env.APPLE_PRODUCT_PRO = "aivo.pro.monthly.custom";
    process.env.GOOGLE_PRODUCT_PREMIUM = "aivo.premium.monthly.custom";
    assert.deepEqual(resolveAppleProduct("aivo.pro.monthly.custom"), { plan: "pro", offerVersion: NEW });
    assert.deepEqual(resolveGoogleProduct("aivo.premium.monthly.custom"), { plan: "premium", offerVersion: NEW });
  });
});
