import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { SubscriptionRecord, TutorSubscriptionRecord } from "@aivo/billing-entitlements";
import { projectLearnerEntitlements } from "../src/lib/learner-entitlements.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "22222222-2222-4222-8222-222222222222";

function withSub(overrides: Partial<SubscriptionRecord>): SubscriptionRecord {
  return {
    plan: "free",
    status: "active",
    cancelAtPeriodEnd: false,
    currentPeriodEnd: null,
    ...overrides,
  };
}

describe("projectLearnerEntitlements", () => {
  it("free plan unlocks the ELA + Math core (sage, nova)", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: withSub({ plan: "free" }),
      tutorSubscriptions: [],
    });
    assert.deepEqual(payload.includedTutors.sort(), ["nova", "sage"]);
    assert.deepEqual(payload.addonTutors, []);
    assert.deepEqual(payload.graceTutors, []);
    assert.deepEqual(payload.effectiveTutors.sort(), ["nova", "sage"]);
    assert.ok(payload.lockedTutors.includes("pixel"));
    assert.ok(payload.lockedTutors.includes("spark"));
    assert.equal(payload.subscriptionStatus, "active");
  });

  it("premium plan unlocks all 14 tutors", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: withSub({ plan: "premium" }),
      tutorSubscriptions: [],
    });
    assert.equal(payload.effectiveTutors.length, 14);
    assert.equal(payload.lockedTutors.length, 0);
  });

  it("active add-on unlocks the corresponding non-core tutor (pixel ← ADDON_TUTOR_CODING)", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: withSub({ plan: "free" }),
      tutorSubscriptions: [{ tutorSku: "ADDON_TUTOR_CODING", status: "active" }],
    });
    assert.ok(payload.effectiveTutors.includes("pixel"), "pixel should unlock from ADDON_TUTOR_CODING");
    assert.ok(payload.addonTutors.includes("pixel"));
    assert.equal(payload.lockedTutors.includes("pixel"), false);
  });

  it("grace-period add-on still unlocks the tutor and is flagged as grace", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: withSub({ plan: "free" }),
      tutorSubscriptions: [{ tutorSku: "ADDON_TUTOR_CODING", status: "grace_period" }],
    });
    assert.ok(payload.effectiveTutors.includes("pixel"));
    assert.ok(payload.graceTutors.includes("pixel"));
    assert.equal(payload.addonTutors.includes("pixel"), false);
  });

  it("inactive add-on stays locked", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: withSub({ plan: "free" }),
      tutorSubscriptions: [
        { tutorSku: "ADDON_TUTOR_CODING", status: "inactive" },
        { tutorSku: "ADDON_TUTOR_SCIENCE", status: "canceled" },
      ],
    });
    assert.equal(payload.effectiveTutors.includes("pixel"), false);
    assert.equal(payload.effectiveTutors.includes("spark"), false);
  });

  it("missing subscription = the Free plan (Sage + Nova unlocked)", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: null,
      tutorSubscriptions: [],
    });
    assert.equal(payload.subscriptionStatus, "missing");
    assert.equal(payload.plan, "free");
    assert.deepEqual([...payload.effectiveTutors].sort(), ["nova", "sage"]);
    assert.equal(payload.lockedTutors.length, 12);
    assert.equal(payload.lockedTutors.includes("sage"), false);
    assert.equal(payload.lockedTutors.includes("nova"), false);
  });

  it("canceled consumer subscription downgrades to the Free floor (core + paid add-ons)", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: withSub({ plan: "premium", status: "canceled" }),
      tutorSubscriptions: [{ tutorSku: "ADDON_TUTOR_SCIENCE", status: "active" }],
    });
    assert.equal(payload.plan, "free");
    assert.deepEqual([...payload.effectiveTutors].sort(), ["nova", "sage", "spark"]);
    assert.equal(payload.lockedTutors.includes("harmony"), true);
  });

  it("canceled ENTERPRISE contract locks everything", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: withSub({ plan: "enterprise", status: "canceled" }),
      tutorSubscriptions: [{ tutorSku: "ADDON_TUTOR_MATH", status: "active" }],
    });
    assert.equal(payload.effectiveTutors.length, 0);
    assert.equal(payload.lockedTutors.length, 14);
  });

  it("ignores tutor subscriptions with unknown SKUs", () => {
    const payload = projectLearnerEntitlements({
      learnerId: LEARNER,
      tenantId: TENANT,
      subscription: withSub({ plan: "free" }),
      // @ts-expect-error intentionally bad SKU
      tutorSubscriptions: [{ tutorSku: "NOT_A_REAL_SKU", status: "active" }],
    });
    assert.deepEqual(payload.effectiveTutors.sort(), ["nova", "sage"]);
  });
});
