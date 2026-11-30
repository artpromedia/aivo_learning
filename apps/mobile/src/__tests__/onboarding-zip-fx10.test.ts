/**
 * FX10 mobile parity: native onboarding asks for the ZIP (or the country
 * outside the US) through the SAME helpers and catalog keys as the web page,
 * and shows the split-ZIP picker before the plan station.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..", "..", "..", "..");
const mobile = readFileSync(join(root, "apps/mobile/src/screens/Onboarding.tsx"), "utf8");
const web = readFileSync(join(root, "apps/web/src/app/onboarding/learner/new/page.tsx"), "utf8");
const operation = readFileSync(join(root, "apps/web/src/lib/api/learner-create-operation.ts"), "utf8");

test("both surfaces use the shared ZIP helpers", () => {
  const districtConfirm = readFileSync(join(root, "apps/web/src/lib/onboarding/district-confirm.ts"), "utf8");
  for (const src of [mobile, web]) {
    assert.match(src, /from "@\/lib\/onboarding\/zip"/);
    assert.match(src, /districtChoiceOf\(/);
    assert.match(src, /normalizeUsZip\(zip\)/);
    assert.match(src, /api\.resolveAffiliation\(\{ country: "US", postalCode: zip5/);
  }
  // Both clients use the same confirmation command and preserve the current schooling mode.
  assert.match(mobile, /confirmDistrictChoice\(learnerId/);
  assert.match(web, /confirmDistrictChoice\(learnerId/);
  assert.match(districtConfirm, /confirmAffiliation\(learnerId/);
});

test("mobile Continue is gated on a valid ZIP or country, and forwards it", () => {
  assert.match(mobile, /const canCreate = !!name\.trim\(\) && dobState\.kind === "ok" && !serverDobProblem && !!grade && placeOk;/);
  assert.match(mobile, /disabled=\{!canCreate \|\| busy\} onPress=\{createLearner\}/);
  assert.match(mobile, /submitLearnerCreate\(pendingLearnerCreateRef\.current,/);
  assert.match(mobile, /pendingLearnerCreateRef\.current = pending/);
  assert.match(operation, /create\(\{ \.\.\.pending\.body, idempotencyKey: pending\.key \}\)/);
  assert.match(operation, /create\(\{ \.\.\.next\.body, idempotencyKey: next\.key \}\)/);
  assert.match(mobile, /\{ zipCode: zip5, country: "US" \}/);
  assert.match(mobile, /\{ country: countryCode, \.\.\.\(region\.trim\(\) \? \{ region: region\.trim\(\) \}/);
  for (const id of ["onboarding-zip-input", "onboarding-country-input", "onboarding-region-input", "onboarding-curriculum-scope", "onboarding-outside-us", "onboarding-district", "district-not-sure"]) {
    assert.ok(mobile.includes(`testID="${id}"`), id);
  }
});

test("every key the native step reads exists in the shared catalog", () => {
  const en = JSON.parse(readFileSync(join(root, "apps/web/messages/en.json"), "utf8"));
  const keys = [...mobile.matchAll(/tz\("([a-zA-Z]+)"/g)].map((m) => m[1]!);
  assert.ok(keys.length >= 12);
  for (const k of keys) assert.equal(typeof en.onboarding.addLearner[k], "string", k);
  assert.match(en.onboarding.addLearner.zipWhy, /helps us find nearby school districts and state standards/);
  assert.match(en.onboarding.addLearner.countryOnlyNotice, /national standards/);
});
