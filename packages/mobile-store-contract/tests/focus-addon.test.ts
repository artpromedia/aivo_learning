/**
 * Focus add-on store-identity contract tests. A drifted Focus product id,
 * wrong bundle id, wrong Android package, or missing product mapping must
 * fail the release gate (Phase 3).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANDROID_PACKAGE_NAME,
  APPLE_ADDON_PRODUCT_IDS,
  APPLE_PRODUCT_IDS,
  appleProductIdForAddOn,
  entitlementForStoreProductId,
  FOCUS_ADDON_ID,
  GOOGLE_ADDON_BASE_PLAN_ID,
  GOOGLE_ADDON_PRODUCT_IDS,
  GOOGLE_BASE_PLAN_ID,
  GOOGLE_PRODUCT_IDS,
  googleProductIdForAddOn,
  IOS_BUNDLE_IDENTIFIER,
  STORE_ADDON_IDS,
  STORE_ENV_VARS,
  STORE_PLAN_IDS,
  STRIPE_PRICE_FOCUS_ENV,
  validateStoreContract,
  validateStoreEnvOverrides,
} from "../src/index.js";

test("focus store identity is pinned to the contracted values", () => {
  assert.equal(FOCUS_ADDON_ID, "focus");
  assert.deepEqual([...STORE_ADDON_IDS], ["focus"]);
  assert.equal(APPLE_ADDON_PRODUCT_IDS.focus, "aivo.focus.monthly");
  assert.equal(GOOGLE_ADDON_PRODUCT_IDS.focus, "aivo.focus.monthly");
  assert.equal(GOOGLE_ADDON_BASE_PLAN_ID, "monthly");
  assert.equal(GOOGLE_ADDON_BASE_PLAN_ID, GOOGLE_BASE_PLAN_ID);
  assert.equal(STRIPE_PRICE_FOCUS_ENV, "STRIPE_PRICE_FOCUS");
  assert.equal(STORE_ENV_VARS.stripePriceFocus, "STRIPE_PRICE_FOCUS");
  assert.equal(STORE_ENV_VARS.appleProductFocus, "APPLE_PRODUCT_FOCUS");
  assert.equal(STORE_ENV_VARS.googleProductFocus, "GOOGLE_PRODUCT_FOCUS");
});

test("existing plan products and app identities are untouched", () => {
  assert.equal(IOS_BUNDLE_IDENTIFIER, "com.aivolearning.aivo");
  assert.equal(ANDROID_PACKAGE_NAME, "com.aivo.mobile");
  assert.deepEqual([...STORE_PLAN_IDS], ["pro", "premium"]);
  assert.equal(APPLE_PRODUCT_IDS.pro, "aivo.pro.monthly");
  assert.equal(APPLE_PRODUCT_IDS.premium, "aivo.premium.monthly");
  assert.equal(GOOGLE_PRODUCT_IDS.pro, "aivo.pro.monthly");
  assert.equal(GOOGLE_PRODUCT_IDS.premium, "aivo.premium.monthly");
  assert.equal(GOOGLE_BASE_PLAN_ID, "monthly");
});

test("focus is an add-on in the product→entitlement mapping, never a plan", () => {
  assert.deepEqual(entitlementForStoreProductId("aivo.focus.monthly"), {
    kind: "addon",
    addOnId: "focus",
  });
  assert.deepEqual(entitlementForStoreProductId("aivo.pro.monthly"), {
    kind: "plan",
    planId: "pro",
  });
  assert.equal(entitlementForStoreProductId("aivo.unknown.monthly"), null);
});

test("contract self-validation stays clean with the add-on registered", () => {
  assert.deepEqual(validateStoreContract(), []);
});

test("env overrides for focus products are validated fail-closed", () => {
  assert.deepEqual(
    validateStoreEnvOverrides({ APPLE_PRODUCT_FOCUS: "aivo.focus.monthly" }),
    [],
  );
  const bad = validateStoreEnvOverrides({
    APPLE_PRODUCT_FOCUS: "not valid!",
    GOOGLE_PRODUCT_FOCUS: "Not.Valid.Upper",
  });
  assert.equal(bad.length, 2);
});

test("effective add-on product ids honor env overrides and default to the contract", () => {
  assert.equal(appleProductIdForAddOn("focus"), "aivo.focus.monthly");
  assert.equal(googleProductIdForAddOn("focus"), "aivo.focus.monthly");
  assert.equal(
    appleProductIdForAddOn("focus", { APPLE_PRODUCT_FOCUS: "aivo.focus.monthly.v2" }),
    "aivo.focus.monthly.v2",
  );
  assert.equal(
    googleProductIdForAddOn("focus", { GOOGLE_PRODUCT_FOCUS: "aivo.focus.monthly.v2" }),
    "aivo.focus.monthly.v2",
  );
});
