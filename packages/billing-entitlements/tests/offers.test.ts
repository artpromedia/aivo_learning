/**
 * Versioned consumer offers.
 *
 * These tests pin three things:
 *   1. the baseline offer is byte-for-byte what PLAN_CATALOG has always sold,
 *      so adding a registry changes nothing for an existing purchase;
 *   2. the November 2026 family offer carries exactly the approved terms;
 *   3. which version governs a learner's plan: the stamp for a paid plan, the
 *      offer on sale for Free, and never the offer on sale for an existing payer.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  CONSUMER_OFFERS,
  CONSUMER_OFFER_VERSION_ENV,
  FAMILY_OFFER_2026_11_VERSION,
  PLAN_CATALOG,
  PLAN_CATALOG_VERSION,
  PRO_HOMEWORK_HELPER_MONTHLY_SECONDS,
  collaborationLimitForOffer,
  diffConsumerOffers,
  displayPriceForOffer,
  getConsumerOffer,
  getDisplayPrice,
  listAmountCentsForOffer,
  offerTermsFor,
  offerTermsForLearnerPlan,
  planCatalogForOffer,
  planDefinitionForOffer,
  resolveAcquisitionOfferVersion,
  resolveOfferVersion,
} from "../src/index.js";

const BASE = BASELINE_CONSUMER_OFFER_VERSION;
const NEW = FAMILY_OFFER_2026_11_VERSION;

test("the sole canonical offer is 2026-11-21.1 and matches PLAN_CATALOG_VERSION", () => {
  assert.equal(BASE, PLAN_CATALOG_VERSION);
  assert.equal(BASE, "2026-11-21.1");
  assert.equal(NEW, "2026-11-21.1");
  assert.equal(CONSUMER_OFFERS.length, 1);
  assert.equal(CONSUMER_OFFERS[0].version, NEW);
});

test("the 2026-11-21.1 offer reproduces PLAN_CATALOG exactly", () => {
  for (const id of ["free", "pro", "premium", "enterprise"] as const) {
    assert.deepEqual(planDefinitionForOffer(id, NEW), PLAN_CATALOG[id]);
  }
  assert.deepEqual(planCatalogForOffer(NEW), PLAN_CATALOG);
  assert.equal(listAmountCentsForOffer("pro", NEW), 11900);
  assert.equal(listAmountCentsForOffer("premium", NEW), 14999);
  for (const id of ["free", "pro", "premium", "enterprise"] as const) {
    assert.equal(displayPriceForOffer(id, NEW), getDisplayPrice(id));
  }
});

test("the family offer carries the approved U.S. prices per learner", () => {
  assert.equal(NEW, "2026-11-21.1");
  assert.equal(listAmountCentsForOffer("free", NEW), 0);
  assert.equal(listAmountCentsForOffer("pro", NEW), 11900);
  assert.equal(listAmountCentsForOffer("premium", NEW), 14999);
  assert.equal(displayPriceForOffer("free", NEW), "$0");
  assert.equal(displayPriceForOffer("pro", NEW), "$119/learner/month");
  assert.equal(displayPriceForOffer("premium", NEW), "$149.99/learner/month");
  // The difference a parent weighs between the paid tiers.
  assert.equal(listAmountCentsForOffer("premium", NEW) - listAmountCentsForOffer("pro", NEW), 3099);
});

test("the family offer's seats: two parents everywhere, professionals on Premium only", () => {
  assert.deepEqual(offerTermsFor("free", NEW).collaborationLimits, {
    parent: 2,
    caregiver: 0,
    therapist: 0,
    teacher: 0,
  });
  assert.deepEqual(offerTermsFor("pro", NEW).collaborationLimits, {
    parent: 2,
    caregiver: 1,
    therapist: 0,
    teacher: 0,
  });
  assert.deepEqual(offerTermsFor("premium", NEW).collaborationLimits, {
    parent: 2,
    caregiver: 3,
    therapist: 1,
    teacher: 1,
  });
});

test("the family offer's Homework Helper and parent IEP terms", () => {
  assert.deepEqual(offerTermsFor("free", NEW).homeworkHelper, {
    access: "unavailable",
    monthlyActiveSeconds: null,
    drawsOnWeeklyLearningPool: false,
  });
  assert.equal(PRO_HOMEWORK_HELPER_MONTHLY_SECONDS, 7200);
  assert.deepEqual(offerTermsFor("pro", NEW).homeworkHelper, {
    access: "limited",
    monthlyActiveSeconds: 7200,
    drawsOnWeeklyLearningPool: false,
  });
  assert.equal(offerTermsFor("premium", NEW).homeworkHelper.access, "unlimited");
  assert.deepEqual(offerTermsFor("free", NEW).parentIepReport, { access: "unavailable", cadence: "none" });
  assert.deepEqual(offerTermsFor("pro", NEW).parentIepReport, { access: "included", cadence: "monthly" });
  assert.deepEqual(offerTermsFor("premium", NEW).parentIepReport, { access: "included", cadence: "weekly" });
});

test("regular learning: Free keeps 60 weekly minutes, paid plans stay unlimited", () => {
  assert.equal(offerTermsFor("free", NEW).weeklyInstructionMinutes, 60);
  assert.equal(offerTermsFor("pro", NEW).weeklyInstructionMinutes, null);
  assert.equal(offerTermsFor("premium", NEW).weeklyInstructionMinutes, null);
  assert.deepEqual(planDefinitionForOffer("pro", NEW).coreSubjects, PLAN_CATALOG.pro.coreSubjects);
  assert.equal(planDefinitionForOffer("pro", NEW).selectableSubjectLimit, 2);
});

test("a paid trial under the family offer is applied at checkout but not yet promisable", () => {
  for (const id of ["pro", "premium"] as const) {
    const t = offerTermsFor(id, NEW);
    assert.equal(t.trialDays, 14);
    assert.equal(t.trialTermsStatus, "pending_commercial_confirmation");
  }
  assert.equal(offerTermsFor("free", NEW).trialDays, 0);
});

test("registered versions contain only 2026-11-21.1 and reject removed or unknown versions", () => {
  assert.deepEqual(
    CONSUMER_OFFERS.map((o) => o.version),
    [NEW],
  );
  assert.equal(getConsumerOffer("2026-08-15.1"), null);
  assert.equal(getConsumerOffer("nope"), null);
  assert.equal(getConsumerOffer(""), null);
  assert.equal(getConsumerOffer(null), null);
  assert.equal(getConsumerOffer(` ${NEW} `)?.version, NEW);
});

// ── acquisition flag ────────────────────────────────────────────────────────

test("an unconfigured deployment sells 2026-11-21.1 by default", () => {
  assert.equal(resolveAcquisitionOfferVersion({}), NEW);
  assert.equal(resolveAcquisitionOfferVersion({ [CONSUMER_OFFER_VERSION_ENV]: "  " }), NEW);
});

test("the flag selects a registered offer and rejects removed or unknown versions", () => {
  assert.equal(resolveAcquisitionOfferVersion({ [CONSUMER_OFFER_VERSION_ENV]: NEW }), NEW);
  assert.throws(
    () => resolveAcquisitionOfferVersion({ [CONSUMER_OFFER_VERSION_ENV]: "2026-08-15.1" }),
    /not a registered consumer offer version/,
  );
  assert.throws(
    () => resolveAcquisitionOfferVersion({ [CONSUMER_OFFER_VERSION_ENV]: "2026-11-21" }),
    /not a registered consumer offer version/,
  );
});

// ── which version governs ───────────────────────────────────────────────────

test("a paid plan is governed by its stamp", () => {
  for (const planId of ["pro", "premium"] as const) {
    assert.deepEqual(
      resolveOfferVersion({ planId, storedVersion: NEW, acquisitionVersion: NEW }),
      { version: NEW, basis: "stamped", needsReconciliation: false, storedVersion: NEW },
    );
  }
});

test("an unregistered paid stamp falls back to the canonical offer and is flagged for reconciliation", () => {
  const r = resolveOfferVersion({ planId: "pro", storedVersion: "2026-06-25.1", acquisitionVersion: NEW });
  assert.equal(r.version, NEW);
  assert.equal(r.basis, "baseline_default");
  assert.equal(r.needsReconciliation, true);
  assert.equal(offerTermsForLearnerPlan({ planId: "pro", storedVersion: "2026-06-25.1", acquisitionVersion: NEW })!.amountCents, 11900);
});

test("a blank paid stamp resolves to baseline_default with nothing to reconcile", () => {
  const r = resolveOfferVersion({ planId: "premium", storedVersion: null, acquisitionVersion: NEW });
  assert.equal(r.version, NEW);
  assert.equal(r.basis, "baseline_default");
  assert.equal(r.needsReconciliation, false);
});

test("Free follows the offer on sale", () => {
  assert.equal(resolveOfferVersion({ planId: "free", storedVersion: null, acquisitionVersion: NEW }).version, NEW);
  assert.equal(resolveOfferVersion({ planId: "free", storedVersion: NEW }).version, NEW);
  assert.equal(resolveOfferVersion({ planId: "free", storedVersion: null, acquisitionVersion: NEW }).basis, "acquisition");
});

test("Enterprise is never given consumer terms", () => {
  assert.equal(offerTermsForLearnerPlan({ planId: "enterprise", storedVersion: NEW, acquisitionVersion: NEW }), null);
  assert.equal(collaborationLimitForOffer("enterprise", "parent", NEW), null);
  assert.deepEqual(planDefinitionForOffer("enterprise", NEW), PLAN_CATALOG.enterprise);
});

test("diffConsumerOffers returns empty diff when comparing an offer with itself", () => {
  assert.deepEqual(diffConsumerOffers(NEW, NEW), []);
});
