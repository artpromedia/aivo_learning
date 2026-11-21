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

test("the baseline offer is the catalog version every existing purchase is stamped with", () => {
  assert.equal(BASE, PLAN_CATALOG_VERSION);
  assert.equal(BASE, "2026-08-15.1");
  assert.equal(CONSUMER_OFFERS[0].version, BASE);
});

test("the baseline offer reproduces PLAN_CATALOG exactly", () => {
  for (const id of ["free", "pro", "premium", "enterprise"] as const) {
    assert.deepEqual(planDefinitionForOffer(id, BASE), PLAN_CATALOG[id]);
  }
  assert.deepEqual(planCatalogForOffer(BASE), PLAN_CATALOG);
  assert.equal(listAmountCentsForOffer("pro", BASE), 3999);
  assert.equal(listAmountCentsForOffer("premium", BASE), 5999);
  for (const id of ["free", "pro", "premium", "enterprise"] as const) {
    assert.equal(displayPriceForOffer(id, BASE), getDisplayPrice(id));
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

test("regular learning is unchanged: Free keeps 60 weekly minutes, paid plans stay unlimited", () => {
  for (const v of [BASE, NEW]) {
    assert.equal(offerTermsFor("free", v).weeklyInstructionMinutes, 60);
    assert.equal(offerTermsFor("pro", v).weeklyInstructionMinutes, null);
    assert.equal(offerTermsFor("premium", v).weeklyInstructionMinutes, null);
  }
  // Subject scope is plan data shared by every offer.
  assert.deepEqual(planDefinitionForOffer("pro", NEW).coreSubjects, PLAN_CATALOG.pro.coreSubjects);
  assert.equal(planDefinitionForOffer("pro", NEW).selectableSubjectLimit, 2);
});

test("a paid trial under the family offer is applied at checkout but not yet promisable", () => {
  for (const id of ["pro", "premium"] as const) {
    const t = offerTermsFor(id, NEW);
    assert.equal(t.trialDays, 14);
    assert.equal(t.trialTermsStatus, "pending_commercial_confirmation");
    assert.equal(offerTermsFor(id, BASE).trialTermsStatus, "confirmed");
  }
  assert.equal(offerTermsFor("free", NEW).trialDays, 0);
});

test("the baseline offer keeps homework and family reports as they were", () => {
  for (const id of ["free", "pro", "premium"] as const) {
    assert.deepEqual(offerTermsFor(id, BASE).homeworkHelper, {
      access: "unlimited",
      monthlyActiveSeconds: null,
      drawsOnWeeklyLearningPool: true,
    });
    assert.deepEqual(offerTermsFor(id, BASE).parentIepReport, {
      access: "included",
      cadence: "on_demand",
    });
  }
});

test("registered versions are immutable objects appended in order", () => {
  assert.deepEqual(
    CONSUMER_OFFERS.map((o) => o.version),
    [BASE, NEW],
  );
  assert.equal(getConsumerOffer("nope"), null);
  assert.equal(getConsumerOffer(""), null);
  assert.equal(getConsumerOffer(null), null);
  assert.equal(getConsumerOffer(` ${NEW} `)?.version, NEW);
});

// ── acquisition flag ────────────────────────────────────────────────────────

test("an unconfigured deployment keeps selling the baseline offer", () => {
  assert.equal(resolveAcquisitionOfferVersion({}), BASE);
  assert.equal(resolveAcquisitionOfferVersion({ [CONSUMER_OFFER_VERSION_ENV]: "  " }), BASE);
});

test("the flag selects a registered offer and rejects anything else", () => {
  assert.equal(resolveAcquisitionOfferVersion({ [CONSUMER_OFFER_VERSION_ENV]: NEW }), NEW);
  assert.equal(resolveAcquisitionOfferVersion({ [CONSUMER_OFFER_VERSION_ENV]: BASE }), BASE);
  assert.throws(
    () => resolveAcquisitionOfferVersion({ [CONSUMER_OFFER_VERSION_ENV]: "2026-11-21" }),
    /not a registered consumer offer version/,
  );
});

// ── which version governs ───────────────────────────────────────────────────

test("a paid plan is governed by its stamp, whatever is on sale", () => {
  for (const planId of ["pro", "premium"] as const) {
    assert.deepEqual(
      resolveOfferVersion({ planId, storedVersion: BASE, acquisitionVersion: NEW }),
      { version: BASE, basis: "stamped", needsReconciliation: false, storedVersion: BASE },
    );
    assert.deepEqual(
      resolveOfferVersion({ planId, storedVersion: NEW, acquisitionVersion: BASE }),
      { version: NEW, basis: "stamped", needsReconciliation: false, storedVersion: NEW },
    );
  }
});

test("an unregistered paid stamp reads as baseline and is flagged, never as the offer on sale", () => {
  const r = resolveOfferVersion({ planId: "pro", storedVersion: "2026-06-25.1", acquisitionVersion: NEW });
  assert.equal(r.version, BASE);
  assert.equal(r.basis, "baseline_default");
  assert.equal(r.needsReconciliation, true);
  assert.equal(offerTermsForLearnerPlan({ planId: "pro", storedVersion: "2026-06-25.1", acquisitionVersion: NEW })!.amountCents, 3999);
});

test("a blank paid stamp (tenant-level grandfathered row) is baseline with nothing to reconcile", () => {
  const r = resolveOfferVersion({ planId: "premium", storedVersion: null, acquisitionVersion: NEW });
  assert.equal(r.version, BASE);
  assert.equal(r.basis, "baseline_default");
  assert.equal(r.needsReconciliation, false);
});

test("Free follows the offer on sale, whatever stamp an explicit Free choice carries", () => {
  assert.equal(resolveOfferVersion({ planId: "free", storedVersion: BASE, acquisitionVersion: NEW }).version, NEW);
  assert.equal(resolveOfferVersion({ planId: "free", storedVersion: null, acquisitionVersion: NEW }).version, NEW);
  assert.equal(resolveOfferVersion({ planId: "free", storedVersion: NEW, acquisitionVersion: BASE }).version, BASE);
  assert.equal(resolveOfferVersion({ planId: "free", storedVersion: NEW }).version, BASE);
  assert.equal(resolveOfferVersion({ planId: "free", storedVersion: null, acquisitionVersion: NEW }).basis, "acquisition");
});

test("Enterprise is never given consumer terms", () => {
  assert.equal(offerTermsForLearnerPlan({ planId: "enterprise", storedVersion: NEW, acquisitionVersion: NEW }), null);
  assert.equal(collaborationLimitForOffer("enterprise", "parent", NEW), null);
  assert.deepEqual(planDefinitionForOffer("enterprise", NEW), PLAN_CATALOG.enterprise);
});

test("the published diff between the two offers is exactly the approved change", () => {
  const rows = diffConsumerOffers(BASE, NEW);
  const key = (r: { planId: string; field: string }) => `${r.planId}.${r.field}`;
  assert.deepEqual(rows.map(key).sort(), [
    "free.collaborationLimits.parent",
    "free.homeworkHelper.access",
    "free.parentIepReport.access",
    "free.parentIepReport.cadence",
    "premium.amountCents",
    "premium.collaborationLimits.caregiver",
    "premium.collaborationLimits.teacher",
    "premium.collaborationLimits.therapist",
    "premium.parentIepReport.cadence",
    "premium.trialTermsStatus",
    "pro.amountCents",
    "pro.collaborationLimits.parent",
    "pro.collaborationLimits.teacher",
    "pro.collaborationLimits.therapist",
    "pro.homeworkHelper.access",
    "pro.homeworkHelper.monthlyActiveSeconds",
    "pro.parentIepReport.cadence",
    "pro.trialTermsStatus",
  ]);
  const find = (k: string) => rows.find((r) => key(r) === k)!;
  assert.deepEqual([find("pro.amountCents").from, find("pro.amountCents").to], [3999, 11900]);
  assert.deepEqual([find("premium.amountCents").from, find("premium.amountCents").to], [5999, 14999]);
  assert.deepEqual(diffConsumerOffers(BASE, BASE), []);
});
