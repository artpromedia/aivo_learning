/**
 * Stripe key-mode guard: a LIVE key outside production and a TEST key inside
 * production are both refused before any Stripe call is made (BILL-005).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assertStripeKeyMode, StripeModeMismatchError } from "../src/lib/stripe.js";

test("live key in staging/dev is refused", () => {
  for (const env of ["staging", "development", "test", undefined]) {
    assert.throws(
      () => assertStripeKeyMode("sk_live_abc123", env),
      StripeModeMismatchError,
      `live key must be refused for env=${env}`
    );
    assert.throws(() => assertStripeKeyMode("rk_live_abc123", env), StripeModeMismatchError);
  }
});

test("test key in production is refused", () => {
  assert.throws(() => assertStripeKeyMode("sk_test_abc123", "production"), StripeModeMismatchError);
  assert.throws(() => assertStripeKeyMode("rk_test_abc123", "production"), StripeModeMismatchError);
});

test("matched modes pass", () => {
  assert.doesNotThrow(() => assertStripeKeyMode("sk_live_abc123", "production"));
  assert.doesNotThrow(() => assertStripeKeyMode("sk_test_abc123", "staging"));
  assert.doesNotThrow(() => assertStripeKeyMode("sk_test_abc123", "development"));
});

test("non-standard prefixes defer to Stripe's own validation", () => {
  assert.doesNotThrow(() => assertStripeKeyMode("whatever", "production"));
});
