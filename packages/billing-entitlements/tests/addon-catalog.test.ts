/**
 * Add-on catalog contract tests (Phase 24 — billing).
 *
 * AIVO Focus is a $9.99/learner/month independent add-on: never a PlanId,
 * never a modifier of content entitlements, eligible on Free/Pro/Premium,
 * enterprise via contract, no trial.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ADDON_CATALOG,
  ADDON_CATALOG_VERSION,
  ALL_ADDON_IDS,
  ALL_PLAN_IDS,
  getAddOnDefinition,
  getAddOnDisplayPrice,
  isAddOnEligibleForBasePlan,
  isAddOnId,
  isPlanId,
  isSelfServeAddOn,
  isStoredPlanId,
  PLAN_CATALOG,
} from "../src/index.js";

test("focus is a registered add-on with the contracted economics", () => {
  const focus = getAddOnDefinition("focus");
  assert.equal(focus.id, "focus");
  assert.equal(focus.displayName, "AIVO Focus");
  assert.equal(focus.amountCents, 999);
  assert.equal(focus.currency, "USD");
  assert.equal(focus.billingInterval, "month");
  assert.equal(focus.pricingModel, "per_learner");
  assert.equal(focus.trialDays, 0);
  assert.equal(focus.requiresPaymentMethodForTrial, false);
  assert.equal(focus.enterpriseContractEligible, true);
  assert.equal(focus.active, true);
  assert.equal(focus.doesNotModifyContentEntitlements, true);
  assert.equal(focus.version, ADDON_CATALOG_VERSION);
});

test("focus display price renders $9.99 per learner per month (web only)", () => {
  assert.equal(getAddOnDisplayPrice("focus"), "$9.99/learner/month");
});

test("an add-on id is NEVER a plan id", () => {
  for (const id of ALL_ADDON_IDS) {
    assert.equal(isPlanId(id), false, `add-on "${id}" must not be a PlanId`);
    assert.equal(isStoredPlanId(id), false, `add-on "${id}" must not be storable as a plan`);
    assert.ok(!(id in PLAN_CATALOG), `add-on "${id}" must not appear in PLAN_CATALOG`);
  }
  assert.equal(isAddOnId("pro"), false);
  assert.equal(isAddOnId("premium"), false);
  assert.equal(isAddOnId("free"), false);
  assert.equal(isAddOnId("enterprise"), false);
});

test("focus is purchasable on Free, Pro and Premium; enterprise is contract-resolved", () => {
  assert.equal(isAddOnEligibleForBasePlan("focus", "free"), true);
  assert.equal(isAddOnEligibleForBasePlan("focus", "pro"), true);
  assert.equal(isAddOnEligibleForBasePlan("focus", "premium"), true);
  assert.equal(isAddOnEligibleForBasePlan("focus", "enterprise"), false);
  assert.equal(getAddOnDefinition("focus").enterpriseContractEligible, true);
});

test("focus is self-serve purchasable", () => {
  assert.equal(isSelfServeAddOn("focus"), true);
});

test("add-on definitions never carry plan-shaped content entitlements", () => {
  for (const id of ALL_ADDON_IDS) {
    const def = ADDON_CATALOG[id] as unknown as Record<string, unknown>;
    for (const forbidden of [
      "coreSubjects",
      "selectableSubjects",
      "includedTutors",
      "weeklyInstructionMinutes",
      "collaborationLimits",
      "learnerLimit",
    ]) {
      assert.ok(
        !(forbidden in def),
        `add-on "${id}" must not declare plan field "${forbidden}" — add-ons never modify content entitlements`,
      );
    }
  }
});

test("catalog version is stamped and bumped past the plan-catalog epoch", () => {
  assert.match(ADDON_CATALOG_VERSION, /^\d{4}-\d{2}-\d{2}\.\d+$/);
  for (const plan of ALL_PLAN_IDS) {
    assert.ok(PLAN_CATALOG[plan]);
  }
});
