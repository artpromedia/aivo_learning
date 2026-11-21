import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLAN_CATALOG, PLAN_CATALOG_VERSION, PLAN_CATALOG_HISTORY,
  US_FAMILY_OFFER_2026_08, US_FAMILY_OFFER_2026_11,
  PLAN_COLLABORATION_LIMITS, getPlanDefinitionForVersion,
  getPlanCollaborationLimit, getActiveFamilyOffer, weeklyAllowanceSeconds,
  resolveLearnerTutorAccess, resolveLearnerCollaborationEntitlement,
  accessInputsForPlan, tenantRowGrant, type ServedPlanPrice,
} from "../src/index.js";

test("the U.S. one-learner monthly offer is canonical, without a flag", () => {
  assert.equal(PLAN_CATALOG_VERSION, US_FAMILY_OFFER_2026_11);
  assert.equal(PLAN_CATALOG_HISTORY[PLAN_CATALOG_VERSION], PLAN_CATALOG);
  assert.deepEqual(["free", "pro", "premium"].map((id) => {
    const p = PLAN_CATALOG[id as "free" | "pro" | "premium"];
    return [p.amountCents, p.currency, p.homeworkHelperMinutesPerMonth, p.iepProgressReportCadence, p.iepReportRecommendations];
  }), [[0, "USD", 0, "none", false], [11900, "USD", 120, "monthly", true], [14999, "USD", null, "weekly", true]]);
  assert.equal(PLAN_CATALOG.pro.billingInterval, "month");
  assert.equal(PLAN_CATALOG.premium.billingInterval, "month");
  assert.equal(PLAN_CATALOG.free.weeklyInstructionMinutes, 60);
  assert.equal(PLAN_CATALOG.free.regularInstructionAfterAssessment, true);
  assert.equal(PLAN_CATALOG.pro.weeklyInstructionMinutes, null);
  assert.equal(PLAN_CATALOG.pro.weeklyInstructionPendingConfirmation, true);
  const oldEnterprise = getPlanDefinitionForVersion("enterprise", US_FAMILY_OFFER_2026_08);
  assert.deepEqual(PLAN_CATALOG.enterprise, { ...oldEnterprise, version: PLAN_CATALOG_VERSION });
});

test("historical prices and limits remain resolvable, unknown versions fail closed", () => {
  assert.equal(US_FAMILY_OFFER_2026_08, "2026-08-15.1");
  assert.equal(getPlanDefinitionForVersion("pro", US_FAMILY_OFFER_2026_08).amountCents, 3999);
  assert.equal(getPlanDefinitionForVersion("premium", US_FAMILY_OFFER_2026_08).amountCents, 5999);
  assert.equal(getPlanDefinitionForVersion("pro", US_FAMILY_OFFER_2026_08).homeworkHelperMinutesPerMonth, undefined);
  assert.equal(getPlanDefinitionForVersion("premium", US_FAMILY_OFFER_2026_08).iepProgressReportCadence, undefined);
  assert.deepEqual(getPlanDefinitionForVersion("pro", US_FAMILY_OFFER_2026_08).collaborationLimits,
    { parent: 1, caregiver: 1, therapist: 1, teacher: 1 });
  assert.equal(getPlanCollaborationLimit("premium", "caregiver", US_FAMILY_OFFER_2026_08), 2);
  for (const version of ["", "unknown", "__proto__", "toString"]) {
    assert.throws(() => getPlanDefinitionForVersion("pro", version), /Unknown plan offer version/);
    assert.throws(() => weeklyAllowanceSeconds("free", version), /Unknown plan offer version/);
  }
  assert.equal(weeklyAllowanceSeconds("free", US_FAMILY_OFFER_2026_08), 3600);
});

test("canonical collaboration caps apply independently to every role and preserve stamped caps", () => {
  assert.deepEqual(PLAN_COLLABORATION_LIMITS, {
    free: { parent: 2, caregiver: 0, therapist: 0, teacher: 0 },
    pro: { parent: 2, caregiver: 1, therapist: 0, teacher: 0 },
    premium: { parent: 2, caregiver: 3, therapist: 1, teacher: 1 },
  });
  for (const version of [US_FAMILY_OFFER_2026_08, US_FAMILY_OFFER_2026_11]) {
    for (const planId of ["free", "pro", "premium"] as const) {
      for (const role of ["parent", "caregiver", "therapist", "teacher"] as const) {
        const limit = getPlanDefinitionForVersion(planId, version).collaborationLimits[role]!;
        const input = { learnerId: "learner", planId, role, planVersion: version,
          sponsorshipType: "consumer" as const, source: "family_invitation" as const,
          requestedAction: "invite" as const, pendingReservedCount: 0, suspendedCount: 0, subscriptionActive: true };
        assert.equal(resolveLearnerCollaborationEntitlement({ ...input, activeCount: 0 }).allowed, limit > 0);
        const full = resolveLearnerCollaborationEntitlement({ ...input, activeCount: limit });
        assert.equal(full.allowed, false);
        assert.equal(full.limit, limit);
        assert.equal(full.planVersion, version);
      }
    }
  }
});

const price = (overrides: Partial<ServedPlanPrice> = {}): ServedPlanPrice => ({
  planId: "pro", amountCents: 11900, priceId: "price_verified", currency: "USD",
  interval: "month", offerVersion: PLAN_CATALOG_VERSION, ...overrides,
});

test("public offer uses catalog allowances, signup and computed upgrade delta", () => {
  const offer = getActiveFamilyOffer();
  assert.equal(offer.offerVersion, PLAN_CATALOG_VERSION);
  assert.equal(offer.currency, "USD");
  assert.deepEqual(offer.tiers.map((t) => t.displayPrice), ["$0", "$119", "$149.99"]);
  assert.deepEqual(offer.upgradeDelta, { from: "pro", to: "premium", amountCents: 3099, displayPrice: "$30.99" });
  assert.deepEqual(offer.tiers.map((t) => t.action), ["signup", "unavailable", "unavailable"]);
  assert.equal(offer.tiers[0].allowances.assessment, "discovery");
  for (const tier of offer.tiers) {
    assert.deepEqual(tier.collaboration, PLAN_CATALOG[tier.planId].collaborationLimits);
    assert.equal(tier.allowances.homeworkHelperMinutesPerMonth, PLAN_CATALOG[tier.planId].homeworkHelperMinutesPerMonth);
  }
});

test("checkout requires backend evidence matching every field, independently for each paid tier", () => {
  for (const servedPrices of [undefined, [], [price({ amountCents: 3999 })], [price({ offerVersion: US_FAMILY_OFFER_2026_08 })],
    [price({ priceId: "" })], [price({ priceId: "  " })], [price({ currency: "EUR" })],
    [price({ interval: "year" })], [price({ planId: "premium" })]]) {
    assert.equal(getActiveFamilyOffer({ servedPrices }).tiers[1].checkoutAvailable, false);
  }
  for (const planId of ["pro", "premium"] as const) {
    const valid = price({ planId, amountCents: PLAN_CATALOG[planId].amountCents! });
    const tiers = getActiveFamilyOffer({ servedPrices: [valid] }).tiers;
    assert.equal(tiers.find((t) => t.planId === planId)!.checkoutAvailable, true);
    assert.equal(tiers.find((t) => t.planId === planId)!.action, "checkout");
    assert.equal(tiers.find((t) => t.planId !== planId && t.planId !== "free")!.checkoutAvailable, false);
    assert.equal(tiers[0].checkoutAvailable, false);
  }
});

test("stored version stamps survive tenant and assignment reading into tutor access", () => {
  const version = US_FAMILY_OFFER_2026_08;
  assert.equal(tenantRowGrant({ plan: "pro", status: "active", planVersion: version }, "B2C_FAMILY")!.planVersion, version);
  const input = { tutorKey: "nova" as const, subjectId: "math" as const, requestedAt: new Date(), selectedSubjects: [] };
  for (const source of ["assignment", "tenant"] as const) {
    const access = resolveLearnerTutorAccess({ ...input, ...accessInputsForPlan({
      source, storedPlan: "pro", planVersion: version, status: "active", sponsorshipType: "consumer",
    }) });
    assert.equal(access.allowed, true);
    assert.equal(access.planVersion, version);
  }
  assert.throws(() => resolveLearnerTutorAccess({ ...input, storedPlan: "pro", subscriptionStatus: "active", planVersion: "unknown" }),
    /Unknown plan offer version/);
  assert.throws(() => resolveLearnerCollaborationEntitlement({
    learnerId: "learner", planId: "pro", planVersion: "unknown", role: "caregiver",
    sponsorshipType: "consumer", source: "family_invitation", requestedAction: "invite",
    activeCount: 0, pendingReservedCount: 0, suspendedCount: 0,
  }), /Unknown plan offer version/);
});
