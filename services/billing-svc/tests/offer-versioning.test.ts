/**
 * Versioned consumer offers in billing-svc.
 *
 * What these tests hold:
 *   - an existing subscriber's stamp survives renewals, replays and a change
 *     of the offer on sale (it used to be rewritten on every provider event);
 *   - each offer is sold on its own Stripe Prices, a subscription's offer is
 *     read back from the Price it is billed on, and a missing Price fails
 *     loud instead of falling back to another offer's Price;
 *   - a Price that would charge an amount other than the offer displays
 *     refuses the sale;
 *   - the served catalog is the offer on sale, and the baseline offer serves
 *     exactly what it always has.
 *
 * No database: pure functions and a stand-in Stripe client.
 */
import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  FAMILY_OFFER_2026_11_VERSION as NEW,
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
  "STRIPE_PRICE_PRO_2026_11",
  "STRIPE_PRICE_PREMIUM_2026_11",
  "STRIPE_PRICE_PRO_ANNUAL_2026_11",
  "STRIPE_PRICE_PREMIUM_ANNUAL_2026_11",
  "APPLE_PRODUCT_PRO_2026_11",
  "APPLE_PRODUCT_PREMIUM_2026_11",
  "GOOGLE_PRODUCT_PRO_2026_11",
  "GOOGLE_PRODUCT_PREMIUM_2026_11",
  "STRIPE_SECRET_KEY",
  "APP_BILLING_SUCCESS_URL",
  "APP_BILLING_CANCEL_URL",
] as const;
let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = Object.fromEntries(ENV_NAMES.map((n) => [n, process.env[n]]));
  for (const n of ENV_NAMES) delete process.env[n];
  process.env.STRIPE_PRICE_PRO = "price_base_pro_m";
  process.env.STRIPE_PRICE_PREMIUM = "price_base_premium_m";
  process.env.STRIPE_PRICE_PRO_ANNUAL = "price_base_pro_y";
  process.env.STRIPE_PRICE_PRO_2026_11 = "price_new_pro_m";
  process.env.STRIPE_PRICE_PREMIUM_2026_11 = "price_new_premium_m";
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

  it("a renewal that names no offer keeps the stamp the family bought", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_1",
        existing: live("pro", BASE),
      }),
      BASE,
    );
    assert.equal(
      assignmentPlanVersion({
        planId: "premium",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_1",
        existing: live("premium", NEW),
      }),
      NEW,
    );
  });

  it("a renewal on the same baseline Price never moves a subscriber to the offer on sale", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    const incoming = resolveStripePrice("price_base_pro_m")!.offerVersion;
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: incoming,
        incomingSubscriptionItemId: "si_1",
        existing: live("pro", BASE),
      }),
      BASE,
    );
  });

  it("the purchase record wins: a subscription moved to another offer's Price moves with it", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: NEW,
        incomingSubscriptionItemId: "si_1",
        existing: live("pro", BASE),
      }),
      NEW,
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
  });

  it("a new purchase whose record names no offer is baseline, never the offer on sale", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_9",
        existing: null,
      }),
      BASE,
    );
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: "not-a-version",
        incomingSubscriptionItemId: "si_9",
        existing: null,
      }),
      BASE,
    );
  });

  it("a plan switch does not inherit the previous plan's stamp", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "premium",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_1",
        existing: live("pro", NEW),
      }),
      BASE,
    );
  });

  it("a paused subscription that resumes keeps its stamp", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_1",
        existing: { planId: "pro", planVersion: NEW, status: "inactive", subscriptionItemId: "si_1" },
      }),
      NEW,
    );
    // …but a canceled subscription replaced by a different one does not lend
    // its stamp to the new purchase.
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: null,
        incomingSubscriptionItemId: "si_2",
        existing: { planId: "pro", planVersion: NEW, status: "canceled", subscriptionItemId: "si_1" },
      }),
      BASE,
    );
  });

  it("a baseline renewal reconciles an older unregistered stamp from the purchase record", () => {
    assert.equal(
      assignmentPlanVersion({
        planId: "pro",
        incomingOfferVersion: resolveStripePrice("price_base_pro_m")!.offerVersion,
        incomingSubscriptionItemId: "si_1",
        existing: live("pro", "2026-06-25.1"),
      }),
      BASE,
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
  it("an unconfigured deployment sells the baseline offer on the Prices it always used", () => {
    assert.equal(acquisitionOfferVersion(), BASE);
    assert.equal(getPriceIdForPlan("pro"), "price_base_pro_m");
    assert.equal(getPriceIdForPlan("premium"), "price_base_premium_m");
    assert.equal(getPriceIdForPlanInterval("pro", "annual"), "price_base_pro_y");
  });

  it("the offer on sale selects its own Prices", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    assert.equal(acquisitionOfferVersion(), NEW);
    assert.equal(getPriceIdForPlan("pro"), "price_new_pro_m");
    assert.equal(getPriceIdForPlan("premium"), "price_new_premium_m");
    // The baseline Prices stay reachable for anything priced under baseline.
    assert.equal(getPriceIdForPlan("pro", BASE), "price_base_pro_m");
  });

  it("a missing Price fails loud and never falls back to another offer's Price", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    delete process.env.STRIPE_PRICE_PRO_2026_11;
    assert.throws(
      () => getPriceIdForPlan("pro"),
      (e: unknown) => e instanceof StripeNotConfiguredError && /STRIPE_PRICE_PRO_2026_11/.test(String(e)),
    );
    assert.throws(
      () => getPriceIdForPlanInterval("premium", "annual"),
      (e: unknown) =>
        e instanceof StripeNotConfiguredError && /STRIPE_PRICE_PREMIUM_ANNUAL_2026_11/.test(String(e)),
    );
    assert.equal(annualPriceConfigured("premium"), false);
  });

  it("an unregistered offer version is a boot error, not a silent baseline", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = "2026-11";
    assert.throws(() => acquisitionOfferVersion(), /not a registered consumer offer version/);
  });

  it("a billed Price names its plan, offer and interval", () => {
    assert.deepEqual(resolveStripePrice("price_base_pro_m"), { plan: "pro", offerVersion: BASE, interval: "monthly" });
    assert.deepEqual(resolveStripePrice("price_base_pro_y"), { plan: "pro", offerVersion: BASE, interval: "annual" });
    assert.deepEqual(resolveStripePrice("price_new_premium_m"), {
      plan: "premium",
      offerVersion: NEW,
      interval: "monthly",
    });
    assert.equal(resolveStripePrice("price_unknown"), null);
    assert.equal(getPlanForPriceId("price_new_pro_m"), "pro");
  });

  it("a Price configured for two offers resolves to the older one and is reported", () => {
    process.env.STRIPE_PRICE_PRO_2026_11 = "price_base_pro_m";
    assert.equal(resolveStripePrice("price_base_pro_m")!.offerVersion, BASE);
    assert.deepEqual(offerPriceConfigProblems(), [
      "STRIPE_PRICE_PRO_2026_11 reuses the Stripe Price configured in STRIPE_PRICE_PRO",
    ]);
    assert.equal(offerSaleReadiness(NEW).readyForMonthlyCheckout, false);
  });

  it("readiness names the env var each rail still needs", () => {
    const r = offerSaleReadiness(NEW);
    assert.equal(r.readyForMonthlyCheckout, true);
    assert.equal(r.onSale, false);
    assert.deepEqual(r.stripe.pro.annual, { env: "STRIPE_PRICE_PRO_ANNUAL_2026_11", configured: false });
    delete process.env.STRIPE_PRICE_PREMIUM_2026_11;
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
    const { retrieved } = stripeWithPrices({ price_new_pro_m: { unit_amount: 11900 } });
    const args = { priceId: "price_new_pro_m", plan: "pro" as const, interval: "monthly" as const, offerVersion: NEW };
    await assertStripePriceMatchesOffer(args);
    await assertStripePriceMatchesOffer(args);
    assert.deepEqual(retrieved, ["price_new_pro_m"]);
  });

  it("refuses a family-offer Price that charges the baseline amount", async () => {
    stripeWithPrices({ price_new_pro_m: { unit_amount: 3999 } });
    await assert.rejects(
      assertStripePriceMatchesOffer({ priceId: "price_new_pro_m", plan: "pro", interval: "monthly", offerVersion: NEW }),
      (e: unknown) => e instanceof StripePriceMismatchError && /unit_amount 3999 != 11900/.test(String(e)),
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

  it("does not interrupt a baseline checkout over a baseline Price discrepancy", async () => {
    stripeWithPrices({ price_base_pro_m: { unit_amount: 4999 } });
    await assertStripePriceMatchesOffer({
      priceId: "price_base_pro_m",
      plan: "pro",
      interval: "monthly",
      offerVersion: BASE,
    });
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
    termsAcceptedAt: new Date("2026-11-21T10:00:00Z"),
  };

  it("sells the offer on sale: its Price, its stamp, its consent version", async () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    const { created } = stripeWithPrices({ price_new_pro_m: { unit_amount: 11900 } });
    await createPlanCheckoutSession(args);
    assert.equal(created.length, 1);
    const { params, opts } = created[0];
    assert.equal(params.line_items[0].price, "price_new_pro_m");
    assert.equal(params.line_items[0].quantity, 1);
    for (const md of [params.metadata, params.subscription_data.metadata]) {
      assert.equal(md[STRIPE_METADATA_OFFER_VERSION_KEY], NEW);
      assert.equal(md[STRIPE_METADATA_CONSENT_VERSION_KEY], NEW);
      assert.equal(md.aivo_learner_id, "learner-1");
    }
    assert.equal(params.subscription_data.trial_period_days, 14);
    assert.match(opts.idempotencyKey, new RegExp(`:offer:${NEW.replace(/\./g, "\\.")}$`));
  });

  it("the baseline sale is unchanged apart from the added stamp", async () => {
    const { created } = stripeWithPrices({ price_base_pro_m: { unit_amount: 3999 } });
    await createPlanCheckoutSession(args);
    const { params, opts } = created[0];
    assert.equal(params.line_items[0].price, "price_base_pro_m");
    assert.equal(params.metadata[STRIPE_METADATA_OFFER_VERSION_KEY], BASE);
    assert.equal(params.metadata[STRIPE_METADATA_CONSENT_VERSION_KEY], BASE);
    assert.equal(opts.idempotencyKey, "checkout:plan:tenant-1:pro:user-1:learner-1");
  });

  it("creates no session when the Price would charge the wrong amount", async () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    const { created } = stripeWithPrices({ price_new_pro_m: { unit_amount: 3999 } });
    await assert.rejects(createPlanCheckoutSession(args), StripePriceMismatchError);
    assert.equal(created.length, 0);
  });

  it("a repeat purchase carries no trial", async () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    const { created } = stripeWithPrices({ price_new_pro_m: { unit_amount: 11900 } });
    await createPlanCheckoutSession({ ...args, skipTrial: true });
    assert.equal(created[0].params.subscription_data.trial_period_days, undefined);
    assert.equal(created[0].params.payment_method_collection, "always");
  });
});

// ── the served catalog ──────────────────────────────────────────────────────

describe("servedPlanCatalog", () => {
  it("serves the baseline offer exactly as before, plus additive fields", () => {
    const plans = servedPlanCatalog(BASE);
    assert.deepEqual(plans.map((p) => p.id), ["free", "pro", "premium", "enterprise"]);
    for (const p of plans) {
      const def = PLAN_CATALOG[p.id];
      assert.equal(p.amountCents, def.amountCents);
      assert.equal(p.priceLabel, getDisplayPrice(p.id));
      assert.equal(p.version, BASE);
      assert.equal(p.offerVersion, BASE);
      assert.deepEqual(p.collaborationLimits, def.collaborationLimits);
      assert.equal(p.trialDays, def.trialDays);
    }
    const pro = plans.find((p) => p.id === "pro")!;
    assert.deepEqual(pro.features, [
      "Unlimited English Language Arts and Mathematics",
      "Two additional subjects you choose per learner",
      "Every tutor serving your included subjects",
      "14-day free trial (no card required)",
    ]);
    assert.equal(pro.annualAmountCents, 39990);
    assert.equal(pro.trialPromotable, true);
    assert.equal(pro.homeworkHelper!.access, "unlimited");
    assert.equal(plans.find((p) => p.id === "enterprise")!.homeworkHelper, null);
  });

  it("serves the family offer's prices, seats, Homework Helper and IEP terms", () => {
    const plans = servedPlanCatalog(NEW);
    const [free, pro, premium, enterprise] = plans;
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
    for (const p of plans) assert.equal(p.offerVersion, NEW);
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

  it("does not advertise a trial whose commercial terms are unconfirmed", () => {
    const [, pro, premium] = servedPlanCatalog(NEW);
    for (const p of [pro, premium]) {
      assert.equal(p.trialDays, 14);
      assert.equal(p.trialTermsStatus, "pending_commercial_confirmation");
      assert.equal(p.trialPromotable, false);
      assert.ok(!p.features.some((f) => /free trial/i.test(f)));
    }
  });

  it("defaults to the offer on sale", () => {
    assert.equal(servedPlanCatalog()[1].amountCents, 3999);
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    assert.equal(servedPlanCatalog()[1].amountCents, 11900);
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
  it("prices a row from its billed Price, not from the offer on sale", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    assert.equal(monthlyListCentsForSubscription({ plan: "pro", stripePriceId: "price_base_pro_m" }), 3999);
    assert.equal(monthlyListCentsForSubscription({ plan: "pro", stripePriceId: "price_new_pro_m" }), 11900);
    assert.equal(monthlyListCentsForSubscription({ plan: "premium", stripePriceId: "price_new_premium_m" }), 14999);
  });

  it("an unmapped or missing Price reads as baseline; legacy family rows stay Premium-equivalent", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    assert.equal(monthlyListCentsForSubscription({ plan: "pro", stripePriceId: null }), 3999);
    assert.equal(monthlyListCentsForSubscription({ plan: "premium", stripePriceId: "price_x" }), 5999);
    assert.equal(monthlyListCentsForSubscription({ plan: "family" }), 5999);
    assert.equal(monthlyListCentsForSubscription({ plan: "enterprise" }), null);
  });
});

// ── store rails ─────────────────────────────────────────────────────────────

describe("store products", () => {
  it("the existing store products sell the baseline offer", () => {
    assert.deepEqual(resolveAppleProduct("aivo.pro.monthly"), { plan: "pro", offerVersion: BASE });
    assert.deepEqual(resolveGoogleProduct("aivo.premium.monthly"), { plan: "premium", offerVersion: BASE });
  });

  it("a family-offer store product is recognised only once it is configured", () => {
    assert.equal(resolveAppleProduct("aivo.pro.monthly.2026_11"), null);
    assert.equal(resolveGoogleProduct("aivo.premium.monthly.2026_11"), null);
    process.env.APPLE_PRODUCT_PRO_2026_11 = "aivo.pro.monthly.2026_11";
    process.env.GOOGLE_PRODUCT_PREMIUM_2026_11 = "aivo.premium.monthly.2026_11";
    assert.deepEqual(resolveAppleProduct("aivo.pro.monthly.2026_11"), { plan: "pro", offerVersion: NEW });
    assert.deepEqual(resolveGoogleProduct("aivo.premium.monthly.2026_11"), { plan: "premium", offerVersion: NEW });
  });

  it("an old client buying the old product is honoured at the offer it bought", () => {
    process.env.AIVO_CONSUMER_OFFER_VERSION = NEW;
    assert.equal(resolveAppleProduct("aivo.pro.monthly")!.offerVersion, BASE);
    assert.equal(resolveGoogleProduct("aivo.pro.monthly")!.offerVersion, BASE);
  });
});
