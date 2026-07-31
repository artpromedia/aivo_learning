import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ANDROID_PACKAGE_NAME,
  APNS_TOPIC,
  APPLE_PRODUCT_IDS,
  DEFAULT_ANDROID_DISTRIBUTION,
  EAS_PROJECT_ID,
  GOOGLE_PRODUCT_IDS,
  IOS_BUNDLE_IDENTIFIER,
  STORE_ENV_VARS,
  appleProductIdFor,
  googleProductIdFor,
  validateStoreContract,
  validateStoreEnvOverrides,
} from "../src/index.js";

test("the contract constants validate cleanly", () => {
  assert.deepEqual(validateStoreContract(), []);
});

test("canonical identities are pinned (release-blocking values)", () => {
  assert.equal(IOS_BUNDLE_IDENTIFIER, "com.aivolearning.aivo");
  assert.equal(ANDROID_PACKAGE_NAME, "com.aivo.mobile");
  assert.equal(APNS_TOPIC, "com.aivolearning.aivo");
  assert.equal(EAS_PROJECT_ID, "fb7fb48b-4d54-42f5-af77-eeaff23cb2e1");
  assert.equal(APPLE_PRODUCT_IDS.pro, "aivo.pro.monthly");
  assert.equal(APPLE_PRODUCT_IDS.premium, "aivo.premium.monthly");
  assert.equal(GOOGLE_PRODUCT_IDS.pro, "aivo.pro.monthly");
  assert.equal(GOOGLE_PRODUCT_IDS.premium, "aivo.premium.monthly");
  assert.equal(DEFAULT_ANDROID_DISTRIBUTION, "play");
});

test("empty env has no override issues; product helpers fall back to registry", () => {
  assert.deepEqual(validateStoreEnvOverrides({}), []);
  assert.equal(appleProductIdFor("pro"), "aivo.pro.monthly");
  assert.equal(googleProductIdFor("premium"), "aivo.premium.monthly");
});

test("valid overrides pass and win over the registry", () => {
  const env = {
    [STORE_ENV_VARS.appleBundleId]: "com.aivolearning.aivo",
    [STORE_ENV_VARS.appleAppAppleId]: "1234567890",
    [STORE_ENV_VARS.appleProductPro]: "aivo.pro.annual",
    [STORE_ENV_VARS.googleProductPro]: "aivo.pro.annual",
    [STORE_ENV_VARS.apnsBundleId]: "com.aivolearning.aivo",
    [STORE_ENV_VARS.androidSigningFingerprints]:
      "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99",
    [STORE_ENV_VARS.distribution]: "direct",
  };
  assert.deepEqual(validateStoreEnvOverrides(env), []);
  assert.equal(appleProductIdFor("pro", env), "aivo.pro.annual");
  assert.equal(googleProductIdFor("pro", env), "aivo.pro.annual");
});

test("the Android package as an Apple identity is rejected (the historical drift)", () => {
  const issues = validateStoreEnvOverrides({
    [STORE_ENV_VARS.appleBundleId]: "com.aivo.mobile",
    [STORE_ENV_VARS.apnsBundleId]: "com.aivo.mobile",
  });
  const fields = issues.map((i) => i.field).sort();
  assert.deepEqual(fields, ["APNS_BUNDLE_ID", "APPLE_BUNDLE_ID"]);
});

test("malformed overrides fail closed", () => {
  const issues = validateStoreEnvOverrides({
    [STORE_ENV_VARS.appleAppAppleId]: "not-numeric",
    [STORE_ENV_VARS.googleProductPro]: "Has-Uppercase",
    [STORE_ENV_VARS.androidSigningFingerprints]: "zz:short",
    [STORE_ENV_VARS.distribution]: "sideload",
  });
  assert.equal(issues.length, 4, JSON.stringify(issues, null, 2));
});
