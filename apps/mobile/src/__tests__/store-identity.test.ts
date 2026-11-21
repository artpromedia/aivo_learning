import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ANDROID_PACKAGE_NAME,
  APPLE_SKU,
  GOOGLE_SKU,
  GOOGLE_BASE_PLAN_ID,
  planForGoogleSku,
  FOCUS_ADDON_ID,
  APPLE_ADDON_SKU,
  GOOGLE_ADDON_SKU,
  addOnForSku,
} from "../lib/storeIdentity.ts";

/**
 * Drift-lock for the mobile-local store-identity mirror.
 *
 * apps/mobile cannot import @aivo/mobile-store-contract at runtime (no Metro
 * alias — babel.config.js is toolchain-owned), so lib/storeIdentity.ts
 * carries the ONE mobile-side literal copy. This test parses the canonical
 * package source and fails the build the moment any literal diverges — the
 * accepted RN pattern for un-aliased workspace constants.
 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONTRACT = fs.readFileSync(
  path.resolve(HERE, "../../../../packages/mobile-store-contract/src/index.ts"),
  "utf8",
);

function extract(re: RegExp, label: string): string {
  const m = re.exec(CONTRACT);
  assert.ok(m, `could not find ${label} in @aivo/mobile-store-contract source`);
  return m![1];
}

test("ANDROID_PACKAGE_NAME matches the canonical registry", () => {
  const canonical = extract(
    /ANDROID_PACKAGE_NAME = "([^"]+)" as const/,
    "ANDROID_PACKAGE_NAME",
  );
  assert.equal(ANDROID_PACKAGE_NAME, canonical);
});

test("APPLE_SKU literals match the canonical APPLE_PRODUCT_IDS registry", () => {
  const block = extract(
    /APPLE_PRODUCT_IDS[^=]*=\s*\{([^}]+)\}/,
    "APPLE_PRODUCT_IDS",
  );
  const pro = /pro:\s*"([^"]+)"/.exec(block)?.[1];
  const premium = /premium:\s*"([^"]+)"/.exec(block)?.[1];
  assert.equal(APPLE_SKU.pro, pro);
  assert.equal(APPLE_SKU.premium, premium);
});

test("GOOGLE_SKU literals match the canonical GOOGLE_PRODUCT_IDS registry", () => {
  const block = extract(
    /GOOGLE_PRODUCT_IDS[^=]*=\s*\{([^}]+)\}/,
    "GOOGLE_PRODUCT_IDS",
  );
  const pro = /pro:\s*"([^"]+)"/.exec(block)?.[1];
  const premium = /premium:\s*"([^"]+)"/.exec(block)?.[1];
  assert.equal(GOOGLE_SKU.pro, pro);
  assert.equal(GOOGLE_SKU.premium, premium);
});

test("GOOGLE_BASE_PLAN_ID matches the canonical registry", () => {
  const canonical = extract(
    /GOOGLE_BASE_PLAN_ID = "([^"]+)" as const/,
    "GOOGLE_BASE_PLAN_ID",
  );
  assert.equal(GOOGLE_BASE_PLAN_ID, canonical);
});

test("FOCUS add-on SKUs match the canonical add-on registries", () => {
  const focusId = extract(/FOCUS_ADDON_ID = "([^"]+)" as const/, "FOCUS_ADDON_ID");
  assert.equal(FOCUS_ADDON_ID, focusId);
  const appleBlock = extract(
    /APPLE_ADDON_PRODUCT_IDS[^=]*=\s*\{([^}]+)\}/,
    "APPLE_ADDON_PRODUCT_IDS",
  );
  const appleFocus = /focus:\s*"([^"]+)"/.exec(appleBlock)?.[1];
  assert.equal(APPLE_ADDON_SKU.focus, appleFocus);
  const googleBlock = extract(
    /GOOGLE_ADDON_PRODUCT_IDS[^=]*=\s*\{([^}]+)\}/,
    "GOOGLE_ADDON_PRODUCT_IDS",
  );
  const googleFocus = /focus:\s*"([^"]+)"/.exec(googleBlock)?.[1];
  assert.equal(GOOGLE_ADDON_SKU.focus, googleFocus);
});

test("addOnForSku maps the focus product and rejects plan/foreign ids", () => {
  assert.equal(addOnForSku(APPLE_ADDON_SKU.focus), "focus");
  assert.equal(addOnForSku(GOOGLE_ADDON_SKU.focus), "focus");
  assert.equal(addOnForSku(APPLE_SKU.pro), null);
  assert.equal(addOnForSku("com.other.app.sub"), null);
});

test("planForGoogleSku inverts GOOGLE_SKU and rejects foreign ids", () => {
  assert.equal(planForGoogleSku(GOOGLE_SKU.pro), "pro");
  assert.equal(planForGoogleSku(GOOGLE_SKU.premium), "premium");
  assert.equal(planForGoogleSku("com.other.app.sub"), null);
  assert.equal(planForGoogleSku(""), null);
});

test("versioned offer constants match @aivo/mobile-store-contract", async () => {
  const mod = await import("../lib/storeIdentity.ts");
  const active = extract(/ACTIVE_STORE_OFFER_VERSION = "([^"]+)" as const/, "ACTIVE_STORE_OFFER_VERSION");
  const legacy = extract(/LEGACY_STORE_OFFER_VERSION = "([^"]+)" as const/, "LEGACY_STORE_OFFER_VERSION");
  assert.equal(mod.ACTIVE_STORE_OFFER_VERSION, active);
  assert.equal(mod.LEGACY_STORE_OFFER_VERSION, legacy);
  assert.equal(mod.expectedStoreUsdCents("pro"), 11900);
  assert.equal(mod.expectedStoreUsdCents("premium"), 14999);
  assert.equal(mod.expectedStoreUsdCents("pro", "2026-08-15.1"), 3999);
  assert.equal(mod.expectedStoreUsdCents("premium", "2026-08-15.1"), 5999);
});

test("the screens consume storeIdentity — no per-screen SKU literal copies remain", () => {
  const billing = fs.readFileSync(path.resolve(HERE, "../screens/Billing.tsx"), "utf8");
  const planStep = fs.readFileSync(
    path.resolve(HERE, "../components/onboarding/PlanStep.tsx"),
    "utf8",
  );
  for (const src of [billing, planStep]) {
    assert.match(src, /from "@mobile\/lib\/storeIdentity"/);
    assert.doesNotMatch(src, /const APPLE_SKU[^=]*=\s*\{/);
    assert.doesNotMatch(src, /"aivo\.pro\.monthly"/);
  }
});
