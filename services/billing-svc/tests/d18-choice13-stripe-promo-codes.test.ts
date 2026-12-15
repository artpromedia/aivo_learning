/**
 * D18 Choice 13: Stripe dashboard promotion codes disabled at checkout.
 *
 * Verifies both `createPlanCheckoutSession` (without an Aivo campaign discount)
 * and `createAddOnCheckoutSession` send `allow_promotion_codes: false` in the
 * Stripe Checkout Session request body. Both tests fail on base (where
 * `allow_promotion_codes` was `true`) and pass after the fix.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  acquisitionOfferVersion,
  createAddOnCheckoutSession,
  createPlanCheckoutSession,
  priceEnvForOffer,
  resetVerifiedOfferPricesForTests,
  setStripeClientForTests,
} from "../src/lib/stripe.js";
import { listAmountCentsForOffer } from "@aivo/billing-entitlements";
import { STRIPE_PRICE_FOCUS_ENV } from "@aivo/mobile-store-contract";

const origEnv: Record<string, string | undefined> = {};

function setEnv(key: string, value: string): void {
  if (!(key in origEnv)) origEnv[key] = process.env[key];
  process.env[key] = value;
}

afterEach(() => {
  setStripeClientForTests(null);
  resetVerifiedOfferPricesForTests();
  for (const [k, v] of Object.entries(origEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
    delete origEnv[k];
  }
});

test("D18 Choice 13: createPlanCheckoutSession sends allow_promotion_codes: false when no Aivo discount is attached", async () => {
  const offer = acquisitionOfferVersion();
  const envName = priceEnvForOffer("pro", "monthly", offer);
  const priceId = "price_test_choice13_pro";
  setEnv(envName, priceId);
  setEnv("APP_BILLING_SUCCESS_URL", "https://app.aivolearning.com/billing/success");
  setEnv("APP_BILLING_CANCEL_URL", "https://app.aivolearning.com/billing/cancel");

  const captured: Array<Record<string, unknown>> = [];
  const fakeStripe = {
    prices: {
      retrieve: async (id: string) => ({
        id,
        unit_amount: listAmountCentsForOffer("pro", "monthly", offer),
        currency: "usd",
        recurring: { interval: "month" },
      }),
    },
    checkout: {
      sessions: {
        create: async (body: Record<string, unknown>) => {
          captured.push(body);
          return { id: "cs_test_choice13_plan", url: "https://checkout.stripe.com/c/pay/cs_test_choice13_plan" };
        },
      },
    },
  };
  setStripeClientForTests(fakeStripe as any);

  await createPlanCheckoutSession({
    tenantId: "d1800000-0013-4000-8000-000000000001",
    userId: "d1800000-0013-4000-8000-000000000002",
    learnerId: "d1800000-0013-4000-8000-000000000003",
    customerEmail: "parent@example.test",
    plan: "pro",
  });

  assert.equal(captured.length, 1);
  assert.equal(captured[0]!.allow_promotion_codes, false);
  assert.equal(captured[0]!.discounts, undefined);
});

test("D18 Choice 13: createAddOnCheckoutSession sends allow_promotion_codes: false", async () => {
  setEnv(STRIPE_PRICE_FOCUS_ENV, "price_test_choice13_focus");
  setEnv("APP_BILLING_SUCCESS_URL", "https://app.aivolearning.com/billing/success");
  setEnv("APP_BILLING_CANCEL_URL", "https://app.aivolearning.com/billing/cancel");

  const captured: Array<Record<string, unknown>> = [];
  const fakeStripe = {
    checkout: {
      sessions: {
        create: async (body: Record<string, unknown>) => {
          captured.push(body);
          return { id: "cs_test_choice13_addon", url: "https://checkout.stripe.com/c/pay/cs_test_choice13_addon" };
        },
      },
    },
  };
  setStripeClientForTests(fakeStripe as any);

  await createAddOnCheckoutSession({
    tenantId: "d1800000-0013-4000-8000-000000000001",
    userId: "d1800000-0013-4000-8000-000000000002",
    learnerId: "d1800000-0013-4000-8000-000000000003",
    customerEmail: "parent@example.test",
    addOnId: "focus",
  });

  assert.equal(captured.length, 1);
  assert.equal(captured[0]!.allow_promotion_codes, false);
});
