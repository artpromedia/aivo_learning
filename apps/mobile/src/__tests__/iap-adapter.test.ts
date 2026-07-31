import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.resolve(HERE, "../lib");
const IOS = fs.readFileSync(path.join(LIB, "iap.ios.ts"), "utf8");
const FALLBACK = fs.readFileSync(path.join(LIB, "iap.ts"), "utf8");
const BILLING = fs.readFileSync(path.resolve(HERE, "../screens/Billing.tsx"), "utf8");
const NATIVE_CONFIG = fs.readFileSync(path.resolve(HERE, "../../react-native.config.js"), "utf8");

test("web and Android bundles never import the native StoreKit module", () => {
  assert.doesNotMatch(FALLBACK, /react-native-iap/);
  assert.match(FALLBACK, /code: "IAP_UNSUPPORTED"/);
  assert.match(FALLBACK, /iapSupported\(\): boolean \{\s*return false;/);
});

test("Android autolinking is ENABLED for the Play Billing native module", () => {
  // The SDK 52-era exclusions (platforms.android: null for react-native-iap /
  // react-native-nitro-modules) must stay gone: the Google Play Billing rail
  // needs the native module compiled into the Android binary.
  assert.doesNotMatch(NATIVE_CONFIG, /android:\s*null/);
  assert.doesNotMatch(NATIVE_CONFIG, /["']react-native-iap["']\s*:\s*\{/);
  assert.doesNotMatch(NATIVE_CONFIG, /["']react-native-nitro-modules["']\s*:\s*\{/);
});

test("iOS adapter uses the installed react-native-iap v15 contract", () => {
  assert.match(IOS, /fetchProducts\(\{ skus, type: "subs" \}\)/);
  assert.match(IOS, /purchaseUpdatedListener/);
  assert.match(IOS, /purchaseErrorListener/);
  assert.match(IOS, /request:\s*\{\s*apple:/);
  assert.match(IOS, /type: "subs"/);
  assert.match(IOS, /purchaseToken/);
  assert.doesNotMatch(IOS, /getSubscriptions\?\./);
  assert.doesNotMatch(IOS, /requestSubscription\?\./);
});

test("StoreKit transactions finish only after backend verification", () => {
  const verify = BILLING.indexOf("api.verifyApplePurchase");
  const finish = BILLING.indexOf("finishTransaction(purchase.value)");
  assert.ok(verify >= 0 && finish > verify);
  assert.match(BILLING, /verifiedTransactionIds/);
  assert.match(BILLING, /verifiedIds\.has\(purchase\.transactionId\)/);
});
