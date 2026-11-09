import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPromotionPatch,
  decideLocaleSource,
  planPromotion,
  shouldApplyLocale,
} from "../localeReconciliation.ts";

/**
 * The anonymous↔account reconciliation contract (unified-i18n Waves 7+8).
 * These are the decisions `useAccountLocale` binds to React; proving them here
 * keeps the precedence rules ("stored:true wins", "promote once as
 * device_hint", "never another scope") testable without a renderer.
 */

test("account payload with a user preference decides as 'account'", () => {
  assert.equal(
    decideLocaleSource({ effective: { uiLocale: "es", sources: { ui: "userPreference" } } }),
    "account",
  );
});

test("org default / org fallback decide as 'organization-policy'", () => {
  assert.equal(
    decideLocaleSource({ effective: { uiLocale: "fr", sources: { ui: "orgDefault" } } }),
    "organization-policy",
  );
  assert.equal(
    decideLocaleSource({ effective: { uiLocale: "en", sources: { ui: "orgFallback" } } }),
    "organization-policy",
  );
});

test("a payload without resolution sources still decides deterministically (account)", () => {
  assert.equal(decideLocaleSource({ effective: { uiLocale: "de" } }), "account");
});

test("promotion happens ONLY when the account has no stored row", () => {
  // stored:true — the server value wins, whatever the cache says.
  assert.deepEqual(planPromotion({ stored: true }, "es"), { promote: false, locale: null });
  // stored:false + anonymous selection — promote it.
  assert.deepEqual(planPromotion({ stored: false }, "es"), { promote: true, locale: "es" });
});

test("promotion needs a usable cached value", () => {
  assert.deepEqual(planPromotion({ stored: false }, null), { promote: false, locale: null });
  assert.deepEqual(planPromotion({ stored: false }, undefined), { promote: false, locale: null });
  assert.deepEqual(planPromotion({ stored: false }, ""), { promote: false, locale: null });
  assert.deepEqual(planPromotion({ stored: false }, "klingon"), { promote: false, locale: null });
});

test("promotion normalizes regional tags to the supported base locale", () => {
  assert.deepEqual(planPromotion({ stored: false }, "es-MX"), { promote: true, locale: "es" });
  assert.deepEqual(planPromotion({ stored: false }, "zh_Hant"), { promote: true, locale: "zh" });
});

test("the promotion patch touches ONLY uiLocale, always as device_hint", () => {
  const patch = buildPromotionPatch("ar");
  assert.deepEqual(patch, { uiLocale: "ar", source: "device_hint" });
  // Scope isolation is structural: no other key can ever ride along.
  assert.deepEqual(Object.keys(patch).sort(), ["source", "uiLocale"]);
  assert.equal("notificationLocale" in patch, false);
  assert.equal("preferredContentLocale" in patch, false);
});

test("hydration applies only when the value actually differs (no startup flash)", () => {
  assert.equal(shouldApplyLocale("es", "es"), false);
  assert.equal(shouldApplyLocale("es", "fr"), true);
  assert.equal(shouldApplyLocale(null, "es"), true);
  // Region-equivalent values agree after normalization — no visible flip.
  assert.equal(shouldApplyLocale("es", "es-MX"), false);
  // An unusable next value never applies.
  assert.equal(shouldApplyLocale("es", null), false);
  assert.equal(shouldApplyLocale("es", "klingon"), false);
});
