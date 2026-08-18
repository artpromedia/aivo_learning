/**
 * clerkErrors — the native CAPTCHA wall contract.
 *
 * isCaptchaBlocked decides when the app abandons the enumeration-safe
 * sign-up fallback and hands off to the web (bot protection cannot mount a
 * widget in a native app). It must fire for every captcha_* code and for
 * nothing else — a false positive would bounce a REAL error to the web
 * hand-off screen and hide an outage.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { isCaptchaBlocked, webSignupUrl } from "../clerkErrors.ts";

test("captcha_* codes are blocked, in every observed variant", () => {
  assert.equal(isCaptchaBlocked({ code: "captcha_invalid" }), true);
  assert.equal(isCaptchaBlocked({ code: "captcha_unavailable" }), true);
  assert.equal(isCaptchaBlocked({ code: "captcha_not_enabled" }), true);
});

test("non-captcha codes, empty and absent errors are NOT blocked", () => {
  assert.equal(isCaptchaBlocked({ code: "form_identifier_not_found" }), false);
  assert.equal(isCaptchaBlocked({ code: "too_many_requests" }), false);
  // "recaptcha" must not match — the prefix is exact.
  assert.equal(isCaptchaBlocked({ code: "recaptcha_legacy" }), false);
  assert.equal(isCaptchaBlocked({ code: "" }), false);
  assert.equal(isCaptchaBlocked({}), false);
  assert.equal(isCaptchaBlocked(null), false);
  assert.equal(isCaptchaBlocked(undefined), false);
});

test("webSignupUrl defaults to the production site", () => {
  const prev = process.env.EXPO_PUBLIC_WEB_ORIGIN;
  delete process.env.EXPO_PUBLIC_WEB_ORIGIN;
  try {
    assert.equal(webSignupUrl(), "https://aivolearning.com/signup");
  } finally {
    if (prev !== undefined) process.env.EXPO_PUBLIC_WEB_ORIGIN = prev;
  }
});

test("webSignupUrl honors EXPO_PUBLIC_WEB_ORIGIN and tolerates trailing slashes", () => {
  const prev = process.env.EXPO_PUBLIC_WEB_ORIGIN;
  process.env.EXPO_PUBLIC_WEB_ORIGIN = "https://staging.aivolearning.com///";
  try {
    assert.equal(webSignupUrl(), "https://staging.aivolearning.com/signup");
  } finally {
    if (prev !== undefined) process.env.EXPO_PUBLIC_WEB_ORIGIN = prev;
    else delete process.env.EXPO_PUBLIC_WEB_ORIGIN;
  }
});
