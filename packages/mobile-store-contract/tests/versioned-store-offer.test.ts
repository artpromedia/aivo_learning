import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ACTIVE_STORE_OFFER_VERSION,
  expectedStoreUsdCents,
  storefrontPriceMatchesOffer,
} from "../src/index.js";

test("store offer USD price points match the sole 2026-11-21.1 family offer", () => {
  assert.equal(ACTIVE_STORE_OFFER_VERSION, "2026-11-21.1");
  assert.equal(expectedStoreUsdCents("pro", ACTIVE_STORE_OFFER_VERSION), 11900);
  assert.equal(expectedStoreUsdCents("premium", ACTIVE_STORE_OFFER_VERSION), 14999);
});

test("storefrontPriceMatchesOffer verifies exact USD cents and allows localized non-USD currencies", () => {
  assert.equal(
    storefrontPriceMatchesOffer({ plan: "pro", currencyCode: "USD", priceAmountCents: 11900 }),
    true,
  );
  assert.equal(
    storefrontPriceMatchesOffer({ plan: "premium", currencyCode: "USD", priceAmountCents: 14999 }),
    true,
  );
  // Old store price mismatches active offer -> fail closed
  assert.equal(
    storefrontPriceMatchesOffer({ plan: "pro", currencyCode: "USD", priceAmountCents: 3999 }),
    false,
  );
  // Silent rounding rejected
  assert.equal(
    storefrontPriceMatchesOffer({ plan: "premium", currencyCode: "USD", priceAmountCents: 15000 }),
    false,
  );
  // Non-USD localized storefront prices remain allowed when positive
  assert.equal(
    storefrontPriceMatchesOffer({ plan: "pro", currencyCode: "GBP", priceAmountCents: 9999 }),
    true,
  );
  assert.equal(
    storefrontPriceMatchesOffer({ plan: "pro", currencyCode: "EUR", priceAmountCents: 0 }),
    false,
  );
});
