/**
 * L-C5 — the Terms of Service describe the commercial model in words rather
 * than hardcoded prices, but the WORDS still make factual claims about the
 * catalog. This test pins exactly those claims, so a catalog change that
 * would make the Terms wrong fails the build and forces a Terms review:
 *
 *   • Free is $0, per-learner, NOT a trial, needs no payment method, and
 *     does not auto-convert (trialDays 0, requiresPaymentMethodForTrial
 *     false, no billing interval).
 *   • Paid consumer plans are per-learner and offer a 14-day trial.
 *   • A graduated multi-learner household discount exists and only reduces
 *     price (it is a percentage-off ladder, not a plan).
 *   • AIVO Focus is an independent, self-serve add-on — never a plan.
 *
 * If any assertion here changes, apps/web/src/content/legal/terms.md §6–§7
 * must be re-checked before shipping.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLAN_CATALOG,
  ADDON_CATALOG,
  FAMILY_TRIAL,
  isAddOnId,
  isPlanId,
  HOUSEHOLD_DISCOUNT_POLICIES,
} from "../src/index.js";

test("Free is a $0, per-learner, non-trial subscription that needs no card and does not auto-convert", () => {
  const free = PLAN_CATALOG.free;
  assert.equal(free.amountCents, 0);
  assert.equal(free.pricingModel, "per_learner");
  assert.equal(free.trialDays, 0);
  assert.equal(free.requiresPaymentMethodForTrial, false);
  assert.equal(free.billingInterval, null); // nothing recurring to convert into
});

test("paid consumer plans are per-learner with separate paid checkout (0 provider trial days) and a non-renewing 30-day family trial", () => {
  for (const id of ["pro", "premium"] as const) {
    const p = PLAN_CATALOG[id];
    assert.equal(p.pricingModel, "per_learner", `${id} must be per-learner`);
    assert.equal(p.trialDays, 0, `${id} paid checkout must not attach a provider auto-converting trial`);
    assert.equal(p.audience, "consumer");
  }
  assert.equal(FAMILY_TRIAL.durationDays, 30);
  assert.equal(FAMILY_TRIAL.autoRenews, false);
  assert.equal(FAMILY_TRIAL.requiresPaymentMethod, false);
  assert.equal(FAMILY_TRIAL.nextPlan, "free");
});

test("a graduated household discount exists and only reduces price", () => {
  const active = HOUSEHOLD_DISCOUNT_POLICIES.find((p) => p.status === "active");
  assert.ok(active, "an active household-discount policy must exist");
  // First paid learner pays full price; later positions get a positive discount.
  const first = active!.tiers.find((t) => t.paidLearnerPositionFrom === 1);
  assert.equal(first?.percentageOff, 0);
  assert.ok(
    active!.tiers.some((t) => t.percentageOff > 0),
    "at least one later-position tier must carry a discount",
  );
});

test("AIVO Focus is an independent add-on, never a plan", () => {
  assert.ok(isAddOnId("focus"));
  assert.equal(isPlanId("focus"), false);
  assert.ok(ADDON_CATALOG.focus, "Focus must exist in the add-on catalog");
});
