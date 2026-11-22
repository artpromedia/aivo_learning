/**
 * getPlanForPriceId: the billed Stripe Price names the plan, monthly or
 * annual.
 *
 * The map used to hold the monthly prices only. An annual subscription then
 * resolved its plan from checkout metadata alone: a Customer Portal swap
 * between annual plans left the stored plan stale, household plan/interval
 * sync skipped annual prices, and a subscription without plan metadata fell
 * through to the unmapped-price rule (no paid plan, O40). No database.
 */
import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { getPlanForPriceId, getPriceIdForPlanInterval } from "../src/lib/stripe.js";

const NAMES = [
  "AIVO_CONSUMER_OFFER_VERSION",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_PREMIUM",
  "STRIPE_PRICE_PRO_ANNUAL",
  "STRIPE_PRICE_PREMIUM_ANNUAL",
  "STRIPE_PRICE_PRO_TRIAL30",
  "STRIPE_PRICE_PREMIUM_TRIAL30",
  "STRIPE_PRICE_PRO_ANNUAL_TRIAL30",
  "STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30",
] as const;
let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = Object.fromEntries(NAMES.map((n) => [n, process.env[n]]));
  delete process.env.AIVO_CONSUMER_OFFER_VERSION;
  process.env.STRIPE_PRICE_PRO = "price_test_pro_month";
  process.env.STRIPE_PRICE_PREMIUM = "price_test_premium_month";
  process.env.STRIPE_PRICE_PRO_ANNUAL = "price_test_pro_year";
  process.env.STRIPE_PRICE_PREMIUM_ANNUAL = "price_test_premium_year";
  process.env.STRIPE_PRICE_PRO_TRIAL30 = "price_test_pro_t30_month";
  process.env.STRIPE_PRICE_PREMIUM_TRIAL30 = "price_test_premium_t30_month";
  process.env.STRIPE_PRICE_PRO_ANNUAL_TRIAL30 = "price_test_pro_t30_year";
  process.env.STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30 = "price_test_premium_t30_year";
});
afterEach(() => {
  for (const n of NAMES) {
    if (saved[n] === undefined) delete process.env[n];
    else process.env[n] = saved[n];
  }
});

describe("getPlanForPriceId", () => {
  it("names the plan of each monthly price", () => {
    assert.equal(getPlanForPriceId("price_test_pro_month"), "pro");
    assert.equal(getPlanForPriceId("price_test_premium_month"), "premium");
  });

  it("names the plan of each annual price", () => {
    assert.equal(getPlanForPriceId("price_test_pro_year"), "pro");
    assert.equal(getPlanForPriceId("price_test_premium_year"), "premium");
  });

  it("round-trips with the price a checkout bills for a plan and interval", () => {
    for (const plan of ["pro", "premium"] as const) {
      for (const interval of ["monthly", "annual"] as const) {
        assert.equal(getPlanForPriceId(getPriceIdForPlanInterval(plan, interval)), plan, `${plan} ${interval}`);
      }
    }
  });

  it("names no plan for a price that is not configured", () => {
    assert.equal(getPlanForPriceId("price_someone_elses"), null);
    assert.equal(getPlanForPriceId(""), null);
    assert.equal(getPlanForPriceId(null), null);
    assert.equal(getPlanForPriceId(undefined), null);
  });

  it("an unset or blank annual setting matches nothing, not even a blank price id", () => {
    delete process.env.STRIPE_PRICE_PRO_ANNUAL;
    process.env.STRIPE_PRICE_PREMIUM_ANNUAL = "   ";
    assert.equal(getPlanForPriceId("price_test_pro_year"), null);
    assert.equal(getPlanForPriceId("   "), null);
    assert.equal(getPlanForPriceId("price_test_pro_month"), "pro");
  });
});
