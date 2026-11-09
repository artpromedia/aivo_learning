import { test } from "node:test";
import assert from "node:assert/strict";
import { isTrustedReturnUrl, resolveReturnUrl, trustedReturnOrigins } from "../src/lib/return-urls.js";

/**
 * Caller-supplied Stripe return URLs must never become an open redirect:
 * only first-party origins the service already trusts are honored; every
 * other value falls back to the configured default.
 */

const PROD = {
  NODE_ENV: "production",
  CORS_ORIGINS: "https://app.aivolearning.com,https://parent.aivolearning.com",
  APP_URL: "https://app.aivolearning.com",
};

test("production: first-party https origins from the CORS allowlist are trusted", () => {
  assert.equal(isTrustedReturnUrl("https://app.aivolearning.com/onboarding/assessment?learnerId=l1", PROD), true);
  assert.equal(isTrustedReturnUrl("https://parent.aivolearning.com/parent/billing", PROD), true);
});

test("production: other origins, lookalikes, credentials, non-https and junk are refused", () => {
  for (const bad of [
    "https://evil.example/onboarding/assessment",
    "https://app.aivolearning.com.evil.example/x",
    "https://user:pw@app.aivolearning.com/x",
    "http://app.aivolearning.com/x",
    "javascript:alert(1)",
    "/onboarding/assessment",
    "",
    `https://app.aivolearning.com/${"a".repeat(2100)}`,
  ]) {
    assert.equal(isTrustedReturnUrl(bad, PROD), false, bad);
  }
});

test("configured defaults, WEB_APP_URL and BILLING_RETURN_URL_ORIGINS contribute origins", () => {
  const env = {
    NODE_ENV: "staging",
    CORS_ORIGINS: "https://app.staging.aivolearning.com",
    WEB_APP_URL: "https://web.staging.aivolearning.com",
    APP_BILLING_SUCCESS_URL: "https://pay.staging.aivolearning.com/billing/success",
    BILLING_RETURN_URL_ORIGINS: "https://extra.staging.aivolearning.com, https://other.staging.aivolearning.com",
  };
  const origins = trustedReturnOrigins(env);
  assert.notEqual(origins, "any");
  for (const o of [
    "https://app.staging.aivolearning.com",
    "https://web.staging.aivolearning.com",
    "https://pay.staging.aivolearning.com",
    "https://extra.staging.aivolearning.com",
    "https://other.staging.aivolearning.com",
  ]) {
    assert.ok((origins as Set<string>).has(o), o);
  }
});

test("staging/production with nothing configured trusts nothing (deny, never reflect)", () => {
  assert.deepEqual([...(trustedReturnOrigins({ NODE_ENV: "production" }) as Set<string>)], []);
  assert.equal(isTrustedReturnUrl("https://app.aivolearning.com/x", { NODE_ENV: "production" }), false);
});

test("development/test with nothing configured keeps local stacks working (http(s) only)", () => {
  assert.equal(trustedReturnOrigins({ NODE_ENV: "test" }), "any");
  assert.equal(isTrustedReturnUrl("http://localhost:3000/onboarding/assessment", { NODE_ENV: "test" }), true);
  assert.equal(isTrustedReturnUrl("javascript:alert(1)", { NODE_ENV: "test" }), false);
  // Once ANY origin is configured, dev is strict too.
  const env = { NODE_ENV: "test", APP_BILLING_SUCCESS_URL: "https://app.test/billing/success" };
  assert.equal(isTrustedReturnUrl("https://app.test/parent/billing", env), true);
  assert.equal(isTrustedReturnUrl("https://evil.example/x", env), false);
});

test("resolveReturnUrl keeps a trusted URL verbatim (Stripe placeholder intact) and falls back otherwise", () => {
  const rejected: Array<{ kind: string; origin: string | null }> = [];
  const fallback = () => "https://app.aivolearning.com/parent/billing/success";
  const trusted = "https://app.aivolearning.com/parent/billing/success?session_id={CHECKOUT_SESSION_ID}";
  assert.equal(resolveReturnUrl(trusted, "billing_success", fallback, { env: PROD }), trusted);
  assert.equal(
    resolveReturnUrl("https://evil.example/steal?learner=l1", "billing_success", fallback, { env: PROD, onReject: (r) => rejected.push(r) }),
    fallback(),
  );
  assert.equal(resolveReturnUrl(undefined, "billing_cancel", fallback, { env: PROD }), fallback());
  // Only the refused ORIGIN is reported — never the path/query (it can carry ids).
  assert.deepEqual(rejected, [{ kind: "billing_success", origin: "https://evil.example" }]);
});
