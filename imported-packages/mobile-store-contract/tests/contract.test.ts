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
  validateStoreListingUrl,
  APP_STORE_LISTING_HOST,
  PLAY_STORE_LISTING_HOST,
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

/* ----------------------------- store listing URLs ------------------------- */

const APPLE_LISTING = "https://apps.apple.com/us/app/aivo-learning/id6740000001";
const PLAY_LISTING = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_NAME}`;

test("listing hosts are the real store origins", () => {
  assert.equal(APP_STORE_LISTING_HOST, "apps.apple.com");
  assert.equal(PLAY_STORE_LISTING_HOST, "play.google.com");
});

test("validateStoreListingUrl accepts real-shaped listings and normalizes them", () => {
  assert.deepEqual(validateStoreListingUrl(APPLE_LISTING, "apple"), { url: APPLE_LISTING, rejection: null });
  assert.deepEqual(validateStoreListingUrl("https://apps.apple.com/app/id6740000001", "apple"), {
    url: "https://apps.apple.com/app/id6740000001",
    rejection: null,
  });
  assert.deepEqual(validateStoreListingUrl(`${PLAY_LISTING}#top`, "google"), { url: PLAY_LISTING, rejection: null });
  assert.equal(validateStoreListingUrl(`${PLAY_LISTING}&hl=en`, "google").rejection, null);
});

test("validateStoreListingUrl fails closed on every unsafe or guessed shape", () => {
  const cases: Array<[string, "apple" | "google", string]> = [
    ["", "apple", "absent"],
    ["apps.apple.com/us/app/aivo/id6740000001", "apple", "not_a_url"],
    ["//apps.apple.com/us/app/aivo/id6740000001", "apple", "not_a_url"],
    ["http://apps.apple.com/us/app/aivo/id6740000001", "apple", "not_https"],
    ["javascript:alert(1)", "apple", "not_https"],
    ["https://user:pw@apps.apple.com/us/app/aivo/id6740000001", "apple", "credentials"],
    ["https://apps.apple.com:8443/us/app/aivo/id6740000001", "apple", "wrong_host"],
    ["https://localhost/us/app/aivo/id6740000001", "apple", "wrong_host"],
    ["https://apps.apple.com.evil.example/us/app/aivo/id6740000001", "apple", "wrong_host"],
    ["https://apps.apple.com/us/app/aivo-learning", "apple", "wrong_path"],
    [PLAY_LISTING, "apple", "wrong_host"],
    [APPLE_LISTING, "google", "wrong_host"],
    ["https://play.google.com/store/search?q=aivo", "google", "wrong_path"],
    ["https://play.google.com/store/apps/details", "google", "wrong_app_id"],
    ["https://play.google.com/store/apps/details?id=com.example.other", "google", "wrong_app_id"],
    // The iOS bundle id is NOT the Play package — the historical drift, rejected here too.
    [`https://play.google.com/store/apps/details?id=${IOS_BUNDLE_IDENTIFIER}`, "google", "wrong_app_id"],
  ];
  for (const [raw, store, rejection] of cases) {
    const r = validateStoreListingUrl(raw, store);
    assert.equal(r.url, null, raw);
    assert.equal(r.rejection, rejection, raw);
  }
});

test("store listing URL overrides validate through the same rule (fail closed)", () => {
  assert.deepEqual(
    validateStoreEnvOverrides({
      [STORE_ENV_VARS.appStoreUrl]: APPLE_LISTING,
      [STORE_ENV_VARS.playStoreUrl]: PLAY_LISTING,
    }),
    [],
  );
  const issues = validateStoreEnvOverrides({
    [STORE_ENV_VARS.appStoreUrl]: "https://example.com/app",
    [STORE_ENV_VARS.playStoreUrl]: "https://play.google.com/store/apps/details?id=com.example.other",
  });
  assert.deepEqual(issues.map((i) => i.field).sort(), ["AIVO_APP_STORE_URL", "AIVO_PLAY_STORE_URL"]);
  assert.match(issues[0].problem, /wrong_host|wrong_app_id/);
});
