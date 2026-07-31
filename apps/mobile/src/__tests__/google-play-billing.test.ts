import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  defaultOfferFor,
  isPendingPurchase,
  isPlayCancelled,
  isPurchasedPurchase,
  mapPlayPurchase,
  mapPlaySubscriptionProducts,
} from "../lib/googlePlayBilling.map.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.resolve(HERE, "../lib");
const ANDROID = fs.readFileSync(path.join(LIB, "googlePlayBilling.android.ts"), "utf8");
const FALLBACK = fs.readFileSync(path.join(LIB, "googlePlayBilling.ts"), "utf8");
const BILLING = fs.readFileSync(path.resolve(HERE, "../screens/Billing.tsx"), "utf8");
const PLAN_STEP = fs.readFileSync(
  path.resolve(HERE, "../components/onboarding/PlanStep.tsx"),
  "utf8",
);

/* -------------------- result mapping (pure, board 1g) -------------------- */

// The exact react-native-iap 15.6.2 ProductSubscriptionAndroid shape.
const RAW_PRODUCT = {
  id: "aivo.pro.monthly",
  title: "AIVO Pro",
  displayPrice: "$9.99",
  platform: "android",
  type: "subs",
  subscriptionOfferDetailsAndroid: [
    {
      basePlanId: "monthly",
      offerId: null,
      offerToken: "token-base",
      offerTags: [],
      pricingPhases: {
        pricingPhaseList: [
          { billingCycleCount: 0, billingPeriod: "P1M", formattedPrice: "$9.99", priceAmountMicros: "9990000", priceCurrencyCode: "USD", recurrenceMode: 1 },
        ],
      },
    },
    {
      basePlanId: "monthly",
      offerId: "intro-30",
      offerToken: "token-intro",
      offerTags: [],
      pricingPhases: {
        pricingPhaseList: [
          { billingCycleCount: 1, billingPeriod: "P1M", formattedPrice: "$4.99", priceAmountMicros: "4990000", priceCurrencyCode: "USD", recurrenceMode: 2 },
          { billingCycleCount: 0, billingPeriod: "P1M", formattedPrice: "$9.99", priceAmountMicros: "9990000", priceCurrencyCode: "USD", recurrenceMode: 1 },
        ],
      },
    },
  ],
};

test("products map to per-sku offers with offerToken + formattedPrice phases", () => {
  const [product] = mapPlaySubscriptionProducts([RAW_PRODUCT]);
  assert.equal(product.sku, "aivo.pro.monthly");
  assert.equal(product.title, "AIVO Pro");
  // The plain base-plan offer carries the recurring store price.
  assert.equal(product.localizedPrice, "$9.99");
  assert.equal(product.offers.length, 2);
  const base = product.offers.find((o) => o.offerId === null);
  const intro = product.offers.find((o) => o.offerId === "intro-30");
  assert.ok(base && intro);
  assert.equal(base!.offerToken, "token-base");
  assert.equal(base!.isIntroOffer, false);
  assert.equal(intro!.offerToken, "token-intro");
  assert.equal(intro!.isIntroOffer, true);
  // Intro offer: first phase = intro price, last phase = recurring price.
  assert.equal(intro!.localizedPrice, "$4.99");
  assert.equal(intro!.recurringPrice, "$9.99");
});

test("defaultOfferFor prefers the eligible intro offer on the base plan", () => {
  const [product] = mapPlaySubscriptionProducts([RAW_PRODUCT]);
  assert.equal(defaultOfferFor(product, "monthly")?.offerToken, "token-intro");
  // Without an intro offer, the plain base-plan offer is chosen.
  const plain = mapPlaySubscriptionProducts([
    { ...RAW_PRODUCT, subscriptionOfferDetailsAndroid: [RAW_PRODUCT.subscriptionOfferDetailsAndroid[0]] },
  ])[0];
  assert.equal(defaultOfferFor(plain, "monthly")?.offerToken, "token-base");
});

test("products without a sku or offers without a token are dropped, not invented", () => {
  const mapped = mapPlaySubscriptionProducts([
    { title: "no id" },
    { id: "x", title: "no offers", displayPrice: "$1.00" },
  ]);
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].sku, "x");
  assert.deepEqual(mapped[0].offers, []);
  assert.equal(mapped[0].localizedPrice, "$1.00");
});

test("purchase mapping keeps ONLY the server-verifiable handle", () => {
  const handle = mapPlayPurchase({
    productId: "aivo.pro.monthly",
    purchaseToken: "opaque-play-token",
    transactionId: "GPA.1234-5678",
    purchaseState: "purchased",
    dataAndroid: "{...}",
    signatureAndroid: "sig",
  });
  assert.deepEqual(handle, {
    productId: "aivo.pro.monthly",
    purchaseToken: "opaque-play-token",
    orderId: "GPA.1234-5678",
  });
  // No purchaseToken → nothing a server could verify → null, never a fake.
  assert.equal(mapPlayPurchase({ productId: "aivo.pro.monthly" }), null);
  assert.equal(mapPlayPurchase(null), null);
});

test("PENDING purchases are recognized from the 15.6.2 purchaseState literals", () => {
  assert.equal(isPendingPurchase({ purchaseState: "pending" }), true);
  assert.equal(isPendingPurchase({ purchaseState: "purchased" }), false);
  assert.equal(isPurchasedPurchase({ purchaseState: "purchased" }), true);
  assert.equal(isPurchasedPurchase({ purchaseState: "unknown" }), false);
});

test("user-cancelled detection matches the library's ErrorCode vocabulary", () => {
  assert.equal(isPlayCancelled({ code: "user-cancelled" }), true);
  assert.equal(isPlayCancelled({ code: "E_USER_CANCELLED" }), true);
  assert.equal(isPlayCancelled({ message: "Purchase cancelled by user" }), true);
  assert.equal(isPlayCancelled({ code: "service-error", message: "billing unavailable" }), false);
});

/* ------------------ adapter contract (source-pinned) --------------------- */

test("web and iOS bundles never import the native Play module", () => {
  assert.doesNotMatch(FALLBACK, /react-native-iap/);
  assert.match(FALLBACK, /code: "IAP_UNSUPPORTED"/);
  assert.match(FALLBACK, /playBillingSupported\(\): boolean \{\s*return false;/);
});

test("Android adapter uses the installed react-native-iap 15.6.2 contract", () => {
  assert.match(ANDROID, /fetchProducts\(\{ skus, type: "subs" \}\)/);
  assert.match(ANDROID, /purchaseUpdatedListener/);
  assert.match(ANDROID, /purchaseErrorListener/);
  assert.match(ANDROID, /google:\s*\{/);
  assert.match(ANDROID, /skus: \[sku\]/);
  assert.match(ANDROID, /subscriptionOffers/);
  assert.match(ANDROID, /type: "subs"/);
  // Listeners are registered BEFORE the requestPurchase call fires.
  const listenerIdx = ANDROID.indexOf("purchaseUpdatedListener");
  const startIdx = ANDROID.indexOf("void start()");
  assert.ok(listenerIdx > -1 && startIdx > listenerIdx);
});

test("plan changes use the 15.6.2 replacement params with the design's proration modes", () => {
  assert.match(ANDROID, /purchaseToken: update\.oldPurchaseToken/);
  assert.match(ANDROID, /subscriptionProductReplacementParams/);
  assert.match(ANDROID, /oldProductId: update\.oldSku/);
  // The two modes the design allows (F6): upgrade charges prorated, downgrade defers.
  assert.match(BILLING, /"charge-prorated-price" : "deferred"/);
});

test("the client NEVER acknowledges a Play purchase — the server acks itself", () => {
  for (const [name, src] of [
    ["googlePlayBilling.android.ts", ANDROID],
    ["googlePlayBilling.ts", FALLBACK],
    ["Billing.tsx", BILLING],
    ["PlanStep.tsx", PLAN_STEP],
  ] as const) {
    assert.doesNotMatch(src, /acknowledgePurchase/, `${name} must not acknowledge`);
    assert.doesNotMatch(
      src,
      /finishTransaction\([^)]*purchaseToken/,
      `${name} must not finish Play purchases`,
    );
  }
});

test("Play purchases verify server-side BEFORE any entitlement claim", () => {
  // Billing: the store purchase result feeds the shared server-verify runner.
  const billingLaunch = BILLING.indexOf("await launchPurchase(");
  assert.ok(billingLaunch > -1);
  assert.ok(
    BILLING.indexOf("await verifyPlayPurchase(plan, purchase.value", billingLaunch) > billingLaunch,
    "Billing must verify the purchase server-side after the store returns it",
  );
  // PlanStep: verify follows launch, and the step's completion flag flips
  // ONLY after the server's success envelope.
  const stepLaunch = PLAN_STEP.indexOf("await launchPurchase(");
  const stepVerify = PLAN_STEP.indexOf("api.verifyGooglePurchase(", stepLaunch);
  assert.ok(stepLaunch > -1 && stepVerify > stepLaunch);
  assert.ok(
    PLAN_STEP.indexOf("setVerifiedPlan(plan)", stepVerify) > stepVerify,
    "PlanStep may only complete on the server's verified envelope",
  );
  // Billing re-reads the subscription after the success envelope and honors
  // the server-reported pending state.
  assert.match(BILLING, /verify\.data\.pending/);
  assert.match(BILLING, /subR\.reload\(\)/);
});

test("Play subscription center deep link carries sku + package from storeIdentity", () => {
  assert.match(ANDROID, /play\.google\.com\/store\/account\/subscriptions/);
  assert.match(ANDROID, /ANDROID_PACKAGE_NAME/);
  assert.match(ANDROID, /from "\.\/storeIdentity"/);
});
