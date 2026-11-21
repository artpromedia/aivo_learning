/**
 * Canonical per-learner collaboration entitlement resolver tests.
 *
 * Mirrors the access-matrix spec §1/§2 and the required-tests matrix §24:
 * Free / Pro / Premium / Enterprise limits, seat-consuming statuses, source
 * distinction, deterministic recommendations (lowest plan that satisfies),
 * and the Enterprise fail-safe.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLAN_COLLABORATION_LIMITS,
  getPlanCollaborationLimit,
  COLLABORATION_ROLES,
  resolveLearnerCollaborationEntitlement,
  lowestConsumerPlanSatisfying,
  normalizeRelationshipStatus,
  statusConsumesSeat,
  seatBucketFor,
  SEAT_CONSUMING_STATUSES,
  SEAT_RELEASING_STATUSES,
  normalizeRelationshipSource,
  isFamilyManagedSource,
  toCollaborationLimitError,
  relationshipUpgradeReason,
  type CollaborationRole,
  type EnterpriseCollaborationLimits,
  type ResolveCollaborationEntitlementInput,
} from "../src/index.js";

const L = "learner-1";

function call(
  partial: Partial<ResolveCollaborationEntitlementInput> & {
    planId: ResolveCollaborationEntitlementInput["planId"];
    role: CollaborationRole;
  },
) {
  return resolveLearnerCollaborationEntitlement({
    learnerId: L,
    sponsorshipType:
      partial.planId === "free"
        ? "free"
        : partial.planId === "enterprise"
          ? "enterprise"
          : "consumer",
    source: "family_invitation",
    requestedAction: "invite",
    activeCount: 0,
    pendingReservedCount: 0,
    suspendedCount: 0,
    subscriptionActive: true,
    ...partial,
  });
}

// ── canonical matrix sanity ──────────────────────────────────────────────────

test("PLAN_COLLABORATION_LIMITS matches the canonical access matrix", () => {
  assert.deepEqual(PLAN_COLLABORATION_LIMITS.free, {
    parent: 1,
    caregiver: 0,
    therapist: 0,
    teacher: 0,
  });
  assert.deepEqual(PLAN_COLLABORATION_LIMITS.pro, {
    parent: 1,
    caregiver: 1,
    therapist: 1,
    teacher: 1,
  });
  assert.deepEqual(PLAN_COLLABORATION_LIMITS.premium, {
    parent: 2,
    caregiver: 2,
    therapist: 2,
    teacher: 2,
  });
  // Enterprise is contract-resolved: every catalog value is null (NOT unlimited).
  for (const role of COLLABORATION_ROLES) {
    assert.equal(getPlanCollaborationLimit("enterprise", role), null);
  }
});

// ── Free ─────────────────────────────────────────────────────────────────────

test("Free: primary parent consumes the single parent seat; second parent denied → Premium", () => {
  // Primary already present.
  const r = call({ planId: "free", role: "parent", activeCount: 1 });
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "relationship_limit_reached");
  assert.equal(r.limit, 1);
  assert.equal(r.availableCount, 0);
  // Pro still allows only one parent, so a second parent recommends Premium.
  assert.equal(r.recommendedPlanId, "premium");
  assert.ok(r.availableActions.includes("replace_existing_member"));
});

test("Free: caregiver / therapist / teacher denied → recommend Pro", () => {
  for (const role of ["caregiver", "therapist", "teacher"] as const) {
    const r = call({ planId: "free", role });
    assert.equal(r.allowed, false, `${role} should be denied on Free`);
    assert.equal(r.denialReason, "role_not_included");
    assert.equal(r.limit, 0);
    assert.equal(r.recommendedPlanId, "pro", `${role} should recommend Pro`);
    // Nothing to replace (limit 0) — upgrade is the path.
    assert.ok(r.availableActions.includes("upgrade_plan"));
  }
});

// ── Pro ──────────────────────────────────────────────────────────────────────

test("Pro: one caregiver/therapist/teacher allowed; the second denied → Premium", () => {
  for (const role of ["caregiver", "therapist", "teacher"] as const) {
    const first = call({ planId: "pro", role, activeCount: 0 });
    assert.equal(first.allowed, true, `first ${role} allowed`);
    assert.deepEqual(first.availableActions, ["invite"]);

    const second = call({ planId: "pro", role, activeCount: 1 });
    assert.equal(second.allowed, false, `second ${role} denied`);
    assert.equal(second.denialReason, "relationship_limit_reached");
    assert.equal(second.recommendedPlanId, "premium");
    assert.ok(second.availableActions.includes("replace_existing_member"));
    assert.ok(second.availableActions.includes("upgrade_plan"));
  }
});

test("Pro: no second parent (primary occupies the only seat) → Premium", () => {
  const r = call({ planId: "pro", role: "parent", activeCount: 1 });
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "relationship_limit_reached");
  assert.equal(r.recommendedPlanId, "premium");
});

test("Pro: subscription inactive blocks the invite and routes to billing, not a higher plan", () => {
  const r = call({ planId: "pro", role: "caregiver", subscriptionActive: false });
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "subscription_inactive");
  assert.equal(r.recommendedPlanId, "pro");
  assert.deepEqual(r.availableActions, ["upgrade_plan"]);
});

// ── Premium ──────────────────────────────────────────────────────────────────

test("Premium: primary + one additional parent allowed; a third parent denied with no consumer upsell", () => {
  const second = call({ planId: "premium", role: "parent", activeCount: 1 });
  assert.equal(second.allowed, true);

  const third = call({ planId: "premium", role: "parent", activeCount: 2 });
  assert.equal(third.allowed, false);
  assert.equal(third.denialReason, "relationship_limit_reached");
  // Do not promise a consumer Enterprise plan.
  assert.equal(third.recommendedPlanId, null);
  assert.ok(third.availableActions.includes("replace_existing_member"));
  assert.ok(third.availableActions.includes("contact_support"));
  assert.ok(!third.availableActions.includes("upgrade_plan"));
});

test("Premium: two caregivers/therapists/teachers allowed; the third denied", () => {
  for (const role of ["caregiver", "therapist", "teacher"] as const) {
    assert.equal(call({ planId: "premium", role, activeCount: 1 }).allowed, true);
    const third = call({ planId: "premium", role, activeCount: 2 });
    assert.equal(third.allowed, false, `third ${role} denied`);
    assert.equal(third.recommendedPlanId, null);
  }
});

// ── seat occupancy across states (§6) ────────────────────────────────────────

test("Pending and suspended occupy a seat; active+pending counts together", () => {
  // Pro caregiver limit 1; one PENDING invite reserves the only seat.
  const reservedByPending = call({ planId: "pro", role: "caregiver", pendingReservedCount: 1 });
  assert.equal(reservedByPending.allowed, false);
  assert.equal(reservedByPending.denialReason, "relationship_limit_reached");

  // Premium caregiver limit 2; one active + one suspended fills both seats.
  const filledByActivePlusSuspended = call({
    planId: "premium",
    role: "caregiver",
    activeCount: 1,
    suspendedCount: 1,
  });
  assert.equal(filledByActivePlusSuspended.allowed, false);
  assert.equal(filledByActivePlusSuspended.availableCount, 0);
});

test("Status normalization: which states consume a seat", () => {
  for (const s of ["PENDING", "ACCEPTED", "ACTIVE", "SUSPENDED", "invited", "paused"]) {
    assert.equal(statusConsumesSeat(s), true, `${s} should consume a seat`);
  }
  for (const s of ["DECLINED", "EXPIRED", "CANCELLED", "REVOKED", "REMOVED", "rejected", "draft"]) {
    assert.equal(statusConsumesSeat(s), false, `${s} should release the seat`);
  }
  // Every canonical state is classified exactly once.
  assert.equal(SEAT_CONSUMING_STATUSES.size + SEAT_RELEASING_STATUSES.size, 9);
  // Unknown values fail safe to released (never silently hold a seat).
  assert.equal(statusConsumesSeat("wat"), false);
  assert.equal(normalizeRelationshipStatus("SUSPENDED_PLAN_LIMIT"), "SUSPENDED");
});

test("seatBucketFor buckets statuses for counting", () => {
  assert.equal(seatBucketFor("ACTIVE"), "active");
  assert.equal(seatBucketFor("ACCEPTED"), "active");
  assert.equal(seatBucketFor("PENDING"), "pending");
  assert.equal(seatBucketFor("SUSPENDED"), "suspended");
  assert.equal(seatBucketFor("REVOKED"), "released");
});

// ── relationship source distinction (§3) ─────────────────────────────────────

test("Organization-assigned relationships never consume a consumer seat", () => {
  for (const source of ["district_roster", "school_assignment", "enterprise_contract"] as const) {
    // Even a Free learner already 'at limit' for teachers: an org assignment passes.
    const r = call({ planId: "free", role: "teacher", activeCount: 5, source });
    assert.equal(r.allowed, true, `${source} should not be gated by consumer seats`);
    assert.equal(r.limit, null, `${source} consumer limit is not applicable`);
    assert.equal(r.denialReason, "none");
  }
});

test("Source normalization + family-managed classification", () => {
  assert.equal(normalizeRelationshipSource("parent_invited"), "family_invitation");
  assert.equal(normalizeRelationshipSource("district"), "district_roster");
  assert.equal(normalizeRelationshipSource("school"), "school_assignment");
  assert.equal(normalizeRelationshipSource("primary"), "primary_parent");
  assert.equal(normalizeRelationshipSource(""), "family_invitation");

  assert.equal(isFamilyManagedSource("primary_parent"), true);
  assert.equal(isFamilyManagedSource("family_invitation"), true);
  assert.equal(isFamilyManagedSource("district_roster"), false);
  assert.equal(isFamilyManagedSource("school_assignment"), false);
  assert.equal(isFamilyManagedSource("enterprise_contract"), false);
});

// ── Enterprise (§16) ─────────────────────────────────────────────────────────

const ENT_3: EnterpriseCollaborationLimits = {
  parentsPerLearner: 3,
  caregiversPerLearner: 3,
  parentInvitedTherapistsPerLearner: 1,
  parentInvitedTeachersPerLearner: 2,
  allowParentInvitations: true,
  allowCaregiverInvitations: true,
  allowTeacherInvitations: true,
  allowTherapistInvitations: false,
};

test("Enterprise: provisioned limits are enforced per role", () => {
  // caregivers 3 — allowed at 2, denied at 3.
  assert.equal(
    call({ planId: "enterprise", role: "caregiver", activeCount: 2, enterpriseLimits: ENT_3 })
      .allowed,
    true,
  );
  const full = call({
    planId: "enterprise",
    role: "caregiver",
    activeCount: 3,
    enterpriseLimits: ENT_3,
  });
  assert.equal(full.allowed, false);
  assert.equal(full.denialReason, "contract_limit_reached");
  // Never route an Enterprise parent to consumer checkout.
  assert.equal(full.recommendedPlanId, null);
  assert.ok(full.availableActions.includes("contact_organization_admin"));
  assert.ok(!full.availableActions.includes("upgrade_plan"));
});

test("Enterprise: a disallowed role routes to the org admin", () => {
  const r = call({
    planId: "enterprise",
    role: "therapist",
    enterpriseLimits: ENT_3,
  });
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "organization_assignment_required");
  assert.deepEqual(r.availableActions, ["contact_organization_admin"]);
});

test("Enterprise: missing contract limits FAIL SAFE (deny, never unlimited, never Premium)", () => {
  const r = call({ planId: "enterprise", role: "caregiver", enterpriseLimits: null });
  assert.equal(r.allowed, false);
  assert.equal(r.denialReason, "organization_assignment_required");
  assert.equal(r.limit, 0);
  assert.equal(r.recommendedPlanId, null);
  assert.deepEqual(r.availableActions, ["contact_organization_admin"]);
});

test("Enterprise: different contracts can carry different limits", () => {
  const small: EnterpriseCollaborationLimits = { ...ENT_3, caregiversPerLearner: 1 };
  assert.equal(
    call({ planId: "enterprise", role: "caregiver", activeCount: 1, enterpriseLimits: small })
      .allowed,
    false,
  );
  assert.equal(
    call({ planId: "enterprise", role: "caregiver", activeCount: 1, enterpriseLimits: ENT_3 })
      .allowed,
    true,
  );
});

test("Enterprise: a null contract value means unlimited for that role", () => {
  const unlimitedCaregivers: EnterpriseCollaborationLimits = {
    ...ENT_3,
    caregiversPerLearner: null,
  };
  const r = call({
    planId: "enterprise",
    role: "caregiver",
    activeCount: 99,
    enterpriseLimits: unlimitedCaregivers,
  });
  assert.equal(r.allowed, true);
  assert.equal(r.limit, null);
  assert.equal(r.availableCount, null);
});

// ── recommendation helper (§14) ──────────────────────────────────────────────

test("lowestConsumerPlanSatisfying picks the lowest plan that admits one more", () => {
  // caregiver: 0 occupied -> Pro (1); 1 occupied -> Premium (2); 2 occupied -> none.
  assert.equal(lowestConsumerPlanSatisfying("caregiver", 0), "pro");
  assert.equal(lowestConsumerPlanSatisfying("caregiver", 1), "premium");
  assert.equal(lowestConsumerPlanSatisfying("caregiver", 2), null);
  // parent: primary occupies seat 1 -> a second parent needs Premium.
  assert.equal(lowestConsumerPlanSatisfying("parent", 1), "premium");
  assert.equal(lowestConsumerPlanSatisfying("parent", 2), null);
});

// ── structured error envelope (§14) ──────────────────────────────────────────

test("toCollaborationLimitError emits the structured client error", () => {
  const denied = call({ planId: "pro", role: "caregiver", activeCount: 1 });
  const err = toCollaborationLimitError(denied);
  assert.ok(err);
  assert.equal(err!.code, "LEARNER_RELATIONSHIP_LIMIT_REACHED");
  assert.equal(err!.role, "caregiver");
  assert.equal(err!.planId, "pro");
  assert.equal(err!.limit, 1);
  assert.equal(err!.activeCount, 1);
  assert.equal(err!.recommendedPlanId, "premium");

  // An allowed result has no error.
  assert.equal(toCollaborationLimitError(call({ planId: "pro", role: "caregiver" })), null);
});

test("relationshipUpgradeReason maps role to the durable reason code", () => {
  assert.equal(relationshipUpgradeReason("caregiver"), "relationship_caregiver_limit_reached");
  assert.equal(relationshipUpgradeReason("parent"), "relationship_parent_limit_reached");
});

// ── per-learner independence (§1) ────────────────────────────────────────────

test("Limits are evaluated purely from the per-learner counts passed in", () => {
  // The resolver has no global state: the same caregiver supporting two
  // learners is two independent calls, each with its own learner counts.
  const learnerA = resolveLearnerCollaborationEntitlement({
    learnerId: "A",
    planId: "pro",
    sponsorshipType: "consumer",
    role: "caregiver",
    source: "family_invitation",
    requestedAction: "invite",
    activeCount: 0,
    pendingReservedCount: 0,
    suspendedCount: 0,
    subscriptionActive: true,
  });
  const learnerB = resolveLearnerCollaborationEntitlement({
    learnerId: "B",
    planId: "pro",
    sponsorshipType: "consumer",
    role: "caregiver",
    source: "family_invitation",
    requestedAction: "invite",
    activeCount: 1, // already has a caregiver
    pendingReservedCount: 0,
    suspendedCount: 0,
    subscriptionActive: true,
  });
  assert.equal(learnerA.allowed, true);
  assert.equal(learnerB.allowed, false);
});


// ── versioned caps: a family keeps the seats it bought ───────────────────────

import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE_OFFER,
  FAMILY_OFFER_2026_11_VERSION as FAMILY_OFFER,
} from "../src/index.js";

function seat(
  planId: "free" | "pro" | "premium",
  role: "parent" | "caregiver" | "therapist" | "teacher",
  occupied: number,
  opts: { planVersion?: string; acquisitionVersion?: string } = {},
) {
  return resolveLearnerCollaborationEntitlement({
    learnerId: "learner-v",
    planId,
    planVersion: opts.planVersion,
    acquisitionVersion: opts.acquisitionVersion,
    sponsorshipType: planId === "free" ? "free" : "consumer",
    role,
    source: role === "parent" && occupied === 0 ? "primary_parent" : "family_invitation",
    requestedAction: "invite",
    activeCount: occupied,
    pendingReservedCount: 0,
    suspendedCount: 0,
    subscriptionActive: true,
  });
}

test("a new Free family can invite a second parent and no one else", () => {
  const opts = { acquisitionVersion: FAMILY_OFFER };
  const second = seat("free", "parent", 1, opts);
  assert.equal(second.allowed, true);
  assert.equal(second.limit, 2);
  assert.equal(second.offerVersion, FAMILY_OFFER);
  assert.equal(second.offerVersionBasis, "acquisition");
  const third = seat("free", "parent", 2, opts);
  assert.equal(third.allowed, false);
  assert.equal(third.denialReason, "relationship_limit_reached");
  // No consumer plan admits a third parent.
  assert.equal(third.recommendedPlanId, null);
  const caregiver = seat("free", "caregiver", 0, opts);
  assert.equal(caregiver.denialReason, "role_not_included");
  assert.equal(caregiver.recommendedPlanId, "pro");
  // Professionals are a Premium seat under the family offer.
  assert.equal(seat("free", "therapist", 0, opts).recommendedPlanId, "premium");
  assert.equal(seat("free", "teacher", 0, opts).recommendedPlanId, "premium");
});

test("new Pro: two parents and one caregiver; no family-invited teacher or therapist", () => {
  const opts = { planVersion: FAMILY_OFFER, acquisitionVersion: FAMILY_OFFER };
  assert.equal(seat("pro", "parent", 1, opts).allowed, true);
  assert.equal(seat("pro", "parent", 2, opts).allowed, false);
  assert.equal(seat("pro", "caregiver", 0, opts).allowed, true);
  const secondCaregiver = seat("pro", "caregiver", 1, opts);
  assert.equal(secondCaregiver.allowed, false);
  assert.equal(secondCaregiver.recommendedPlanId, "premium");
  for (const role of ["therapist", "teacher"] as const) {
    const r = seat("pro", role, 0, opts);
    assert.equal(r.allowed, false);
    assert.equal(r.denialReason, "role_not_included");
    assert.equal(r.limit, 0);
    assert.equal(r.recommendedPlanId, "premium");
  }
});

test("new Premium: two parents, three caregivers, one therapist, one optional teacher", () => {
  const opts = { planVersion: FAMILY_OFFER, acquisitionVersion: FAMILY_OFFER };
  assert.equal(seat("premium", "parent", 1, opts).allowed, true);
  assert.equal(seat("premium", "parent", 2, opts).allowed, false);
  assert.equal(seat("premium", "caregiver", 2, opts).allowed, true);
  assert.equal(seat("premium", "caregiver", 3, opts).allowed, false);
  assert.equal(seat("premium", "therapist", 0, opts).allowed, true);
  assert.equal(seat("premium", "therapist", 1, opts).allowed, false);
  assert.equal(seat("premium", "teacher", 0, opts).allowed, true);
  assert.equal(seat("premium", "teacher", 1, opts).allowed, false);
  // Skipping the teacher leaves every other seat usable.
  assert.equal(seat("premium", "caregiver", 0, opts).availableCount, 3);
});

test("a grandfathered Pro family keeps its teacher and therapist seats after the offer changes", () => {
  const opts = { planVersion: BASE_OFFER, acquisitionVersion: FAMILY_OFFER };
  for (const role of ["caregiver", "therapist", "teacher"] as const) {
    const r = seat("pro", role, 0, opts);
    assert.equal(r.allowed, true);
    assert.equal(r.limit, 1);
    assert.equal(r.offerVersion, BASE_OFFER);
    assert.equal(r.offerVersionBasis, "stamped");
  }
  // …and keeps the one-parent cap it bought: the second parent is an upgrade,
  // pointed at the next tier rather than at "Pro" again.
  const secondParent = seat("pro", "parent", 1, opts);
  assert.equal(secondParent.allowed, false);
  assert.equal(secondParent.limit, 1);
  assert.equal(secondParent.recommendedPlanId, "premium");
});

test("a grandfathered Premium family keeps two of each role", () => {
  const opts = { planVersion: BASE_OFFER, acquisitionVersion: FAMILY_OFFER };
  assert.equal(seat("premium", "therapist", 1, opts).allowed, true);
  assert.equal(seat("premium", "teacher", 1, opts).allowed, true);
  assert.equal(seat("premium", "caregiver", 2, opts).allowed, false);
  // Nothing on sale admits a third caregiver seat above Premium.
  assert.equal(seat("premium", "caregiver", 2, opts).recommendedPlanId, null);
});

test("an unregistered stamp resolves as baseline and reports that it did", () => {
  const r = seat("pro", "teacher", 0, { planVersion: "2026-06-25.1", acquisitionVersion: FAMILY_OFFER });
  assert.equal(r.allowed, true);
  assert.equal(r.offerVersion, BASE_OFFER);
  assert.equal(r.offerVersionBasis, "baseline_default");
  // The raw stamp is still echoed for audit.
  assert.equal(r.planVersion, "2026-06-25.1");
});

test("without an acquisition version every reader behaves exactly as before", () => {
  assert.equal(seat("free", "parent", 1).allowed, false);
  assert.equal(seat("free", "parent", 1).recommendedPlanId, "premium");
  assert.equal(seat("pro", "teacher", 0).allowed, true);
  assert.equal(seat("premium", "caregiver", 1).allowed, true);
});

test("rolling back the offer on sale does not shrink a family-offer purchase", () => {
  const opts = { planVersion: FAMILY_OFFER, acquisitionVersion: BASE_OFFER };
  assert.equal(seat("pro", "parent", 1, opts).allowed, true);
  assert.equal(seat("premium", "caregiver", 2, opts).allowed, true);
});
