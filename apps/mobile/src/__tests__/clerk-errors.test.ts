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

import {
  clerkErrorCode,
  isCaptchaBlocked,
  mapPhoneSendError,
  mapSocialError,
  webSignupUrl,
  type PhoneSendErrorKind,
  type SocialErrorKind,
} from "../clerkErrors.ts";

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

// ---------------------------------------------------------------------------
// clerkErrorCode — both shapes Clerk's RN SDK produces.
// ---------------------------------------------------------------------------

test("clerkErrorCode reads the flat and the errors-array shapes, empty-safe", () => {
  assert.equal(clerkErrorCode({ code: "too_many_requests" }), "too_many_requests");
  assert.equal(clerkErrorCode({ errors: [{ code: "oauth_access_denied" }] }), "oauth_access_denied");
  assert.equal(clerkErrorCode({ errors: [{ code: "first" }, { code: "second" }] }), "first");
  assert.equal(clerkErrorCode({ errors: [] }), "");
  assert.equal(clerkErrorCode({}), "");
  assert.equal(clerkErrorCode(null), "");
  assert.equal(clerkErrorCode(undefined), "");
});

// ---------------------------------------------------------------------------
// mapSocialError — the 8-kind taxonomy (spec/06), table-identical to the web
// SOCIAL_CODE_MAP in apps/web/src/components/auth/clerk/clerk-errors.ts.
// ---------------------------------------------------------------------------

test("mapSocialError covers every kind from the shared machine-code table", () => {
  const cases: [string, SocialErrorKind][] = [
    // provider_disabled — instance/provider configuration refusals.
    ["oauth_provider_not_enabled", "provider_disabled"],
    ["strategy_not_allowed", "provider_disabled"],
    ["sign_in_strategy_not_allowed", "provider_disabled"],
    ["sign_up_strategy_not_allowed", "provider_disabled"],
    ["oauth_unsupported_provider", "provider_disabled"],
    // credentials_missing — the provider answered without usable material.
    ["oauth_missing_access_token", "credentials_missing"],
    ["oauth_missing_refresh_token", "credentials_missing"],
    ["oauth_token_exchange_error", "credentials_missing"],
    ["oauth_fetch_user_error", "credentials_missing"],
    ["external_account_missing_refresh_token", "credentials_missing"],
    // redirect_invalid — return-leg integrity failures.
    ["invalid_redirect_url", "redirect_invalid"],
    ["redirect_url_mismatch", "redirect_invalid"],
    ["oauth_redirect_uri_mismatch", "redirect_invalid"],
    ["authorization_invalid", "redirect_invalid"],
    ["oauth_state_mismatch", "redirect_invalid"],
    ["session_token_and_uat_claim_check_failed", "redirect_invalid"],
    // popup_blocked — unreachable on native (expo-web-browser) but the
    // taxonomy stays identical across clients.
    ["popup_blocked", "popup_blocked"],
    ["popup_closed", "popup_blocked"],
    // canceled — a user outcome, never an error state.
    ["oauth_access_denied", "canceled"],
    ["access_denied", "canceled"],
    ["cancelled", "canceled"],
    // rate_limited.
    ["too_many_requests", "rate_limited"],
    ["rate_limit_exceeded", "rate_limited"],
  ];
  for (const [code, expected] of cases) {
    assert.equal(mapSocialError({ code }), expected, code);
    // Same verdict through the thrown-API-error shape.
    assert.equal(mapSocialError({ errors: [{ code }] }), expected, `errors[]: ${code}`);
  }
});

test("mapSocialError: unmapped codes and shapeless errors collapse to service", () => {
  assert.equal(mapSocialError({ code: "oauth_something_new" }), "service");
  assert.equal(mapSocialError({ code: "" }), "service");
  assert.equal(mapSocialError({}), "service");
  assert.equal(mapSocialError(null), "service");
  assert.equal(mapSocialError(undefined), "service");
});

test("mapSocialError: the caller's offline verdict wins over any code (checked first)", () => {
  assert.equal(mapSocialError({ code: "oauth_provider_not_enabled" }, true), "offline");
  assert.equal(mapSocialError(null, true), "offline");
  assert.equal(mapSocialError({ code: "oauth_provider_not_enabled" }, false), "provider_disabled");
});

// ---------------------------------------------------------------------------
// mapPhoneSendError — entry-stage channel taxonomy (spec/07), mirroring the
// web's mapPhoneEntryError + mapIdentifierError composition (PhoneEntry.tsx).
// ---------------------------------------------------------------------------

test("mapPhoneSendError covers every kind, in both error shapes", () => {
  const cases: [string, PhoneSendErrorKind][] = [
    // The instance can't take the phone param at all: SMS unavailable.
    ["form_param_unknown", "unavailable"],
    // Region gate — decided at submit time, distinct from every other state.
    ["sms_not_supported_for_region", "unsupported_region"],
    ["phone_number_not_supported", "unsupported_region"],
    // Throttling.
    ["too_many_requests", "rate_limited"],
    ["rate_limit_exceeded", "rate_limited"],
    // Clerk paused delivery BEFORE any code went out — never a code error.
    ["sms_verification_paused", "abuse_paused"],
    ["blocked", "abuse_paused"],
  ];
  for (const [code, expected] of cases) {
    assert.equal(mapPhoneSendError({ code }, true), expected, code);
    assert.equal(mapPhoneSendError({ errors: [{ code }] }, true), expected, `errors[]: ${code}`);
  }
});

test("a param rejection of a locally-plausible number is the CHANNEL's fault, not a typo", () => {
  // Our own E.164 gate accepted it, so "that number doesn't look complete"
  // would gaslight the user — the instance can't take SMS.
  assert.equal(mapPhoneSendError({ code: "form_param_format_invalid" }, true), "unavailable");
  assert.equal(mapPhoneSendError({ code: "form_param_invalid" }, true), "unavailable");
  // A number we ALSO judged implausible really is invalid.
  assert.equal(mapPhoneSendError({ code: "form_param_format_invalid" }, false), "invalid");
  assert.equal(mapPhoneSendError({ code: "form_param_invalid" }, false), "invalid");
  // form_param_unknown is unavailable regardless — the param itself refused.
  assert.equal(mapPhoneSendError({ code: "form_param_unknown" }, false), "unavailable");
});

test("mapPhoneSendError: unknown codes and shapeless errors default to service", () => {
  assert.equal(mapPhoneSendError({ code: "something_else" }, true), "service");
  assert.equal(mapPhoneSendError({}, true), "service");
  assert.equal(mapPhoneSendError(null, true), "service");
  assert.equal(mapPhoneSendError(undefined, false), "service");
});
