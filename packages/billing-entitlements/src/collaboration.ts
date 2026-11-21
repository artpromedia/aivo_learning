/**
 * Canonical per-learner care-team access model.
 *
 * This is the ONE place that answers "may this learner have another
 * parent / caregiver / therapist / teacher under its current plan?". It is
 * intentionally separate from tutor/subject entitlements (access.ts): a
 * learner's plan controls BOTH which subjects/tutors it can use AND how many
 * people of each role may have access to that specific learner.
 *
 * Like `resolveLearnerTutorAccess`, the resolver is PURE: callers resolve the
 * learner's plan, subscription status, current seat occupancy, and (for
 * Enterprise) the provisioned contract limits from the database, then pass
 * them in. Frontend checks are not security controls — every invitation,
 * acceptance, reassignment and reactivation path must call this server-side
 * and commit the seat reservation transactionally (see family-svc
 * collaboration-seats.ts).
 *
 * Key invariants encoded here:
 *   - The primary parent always occupies the first `parent` seat.
 *   - Limits apply INDEPENDENTLY per learner.
 *   - PENDING / ACCEPTED / ACTIVE / SUSPENDED occupy a seat; DECLINED /
 *     EXPIRED / CANCELLED / REVOKED / REMOVED release it.
 *   - Organization-assigned (district/school/enterprise) relationships are
 *     governed by the contract & roster, NOT by a consumer seat — they never
 *     consume a Pro/Premium family invitation seat.
 *   - Enterprise limits come from the provisioned contract and fail safe to
 *     "denied" when absent — never silently unlimited, never Premium.
 */

import {
  PLAN_CATALOG,
  PLAN_CATALOG_VERSION,
  type CollaborationRole,
  type PlanId,
  type SponsorshipType,
} from "./plans.js";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  collaborationLimitForOffer,
  getConsumerOffer,
  resolveOfferVersion,
  type OfferVersionBasis,
} from "./offers.js";

// `CollaborationRole`, `COLLABORATION_ROLES`, and `isCollaborationRole` are
// defined in and exported from plans.ts (they are plan data); the package
// barrel re-exports them from there.

// ── relationship source ─────────────────────────────────────────────────────

/**
 * The provenance of a learner relationship, as surfaced to callers. Mirrors
 * the spec's `source` discriminator on the entitlement result.
 */
export type RelationshipSource =
  | "primary_parent"
  | "family_invitation"
  | "district_roster"
  | "school_assignment"
  | "enterprise_contract";

export const RELATIONSHIP_SOURCES: readonly RelationshipSource[] = [
  "primary_parent",
  "family_invitation",
  "district_roster",
  "school_assignment",
  "enterprise_contract",
];

/**
 * Normalize the many stored `source` discriminators that exist across the
 * relationship tables (`learner_teachers.source`,
 * `learner_access_grants.invitation_source`, the new `learner_parents`) into
 * the canonical {@link RelationshipSource}.
 */
export function normalizeRelationshipSource(raw: string | null | undefined): RelationshipSource {
  const v = (raw ?? "").trim().toLowerCase();
  switch (v) {
    case "primary_parent":
    case "primary":
    case "owner":
      return "primary_parent";
    case "parent_invited":
    case "family_invitation":
    case "family":
    case "co_parent":
    case "guardian":
    case "":
      // An unspecified source on a family-managed table is a family invitation.
      return "family_invitation";
    case "district":
    case "district_roster":
    case "sso_rostered":
      return "district_roster";
    case "school":
    case "school_assignment":
      return "school_assignment";
    case "enterprise_contract":
    case "platform_seeded":
      return "enterprise_contract";
    default:
      return "family_invitation";
  }
}

/**
 * Whether a relationship of this source consumes a CONSUMER (family-managed)
 * seat. The primary parent and family invitations consume seats; district,
 * school and enterprise-contract relationships are governed by the
 * organization and never consume a consumer Pro/Premium seat.
 */
export function isFamilyManagedSource(source: RelationshipSource): boolean {
  return source === "primary_parent" || source === "family_invitation";
}

// ── canonical relationship status ────────────────────────────────────────────

/**
 * Canonical relationship lifecycle state. Legacy/role-specific tables use
 * varying spellings; {@link normalizeRelationshipStatus} folds them in.
 */
export type CanonicalRelationshipStatus =
  | "PENDING"
  | "ACCEPTED"
  | "ACTIVE"
  | "SUSPENDED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED"
  | "REVOKED"
  | "REMOVED";

/** States that occupy (reserve) a seat. */
export const SEAT_CONSUMING_STATUSES: ReadonlySet<CanonicalRelationshipStatus> = new Set([
  "PENDING",
  "ACCEPTED",
  "ACTIVE",
  "SUSPENDED",
]);

/** States that release the seat. */
export const SEAT_RELEASING_STATUSES: ReadonlySet<CanonicalRelationshipStatus> = new Set([
  "DECLINED",
  "EXPIRED",
  "CANCELLED",
  "REVOKED",
  "REMOVED",
]);

/**
 * Fold a stored status value (any table, any era) into the canonical model.
 * Unknown values fail safe to REVOKED (does not consume a seat) so a typo
 * can never silently hold a seat open forever.
 */
export function normalizeRelationshipStatus(
  raw: string | null | undefined,
): CanonicalRelationshipStatus {
  const v = (raw ?? "").trim().toUpperCase();
  switch (v) {
    // A DRAFT invite has not been sent, so it has not reserved a seat.
    case "DRAFT":
      return "CANCELLED";
    case "PENDING":
    case "INVITED":
      return "PENDING";
    case "ACCEPTED":
      return "ACCEPTED";
    case "ACTIVE":
      return "ACTIVE";
    case "SUSPENDED":
    case "SUSPENDED_PLAN_LIMIT":
    case "PAUSED":
      return "SUSPENDED";
    case "DECLINED":
    case "REJECTED":
      return "DECLINED";
    case "EXPIRED":
      return "EXPIRED";
    case "CANCELLED":
    case "CANCELED":
      return "CANCELLED";
    case "REVOKED":
      return "REVOKED";
    case "REMOVED":
    case "DELETED":
      return "REMOVED";
    default:
      return "REVOKED";
  }
}

/** Does a stored status value consume a seat? */
export function statusConsumesSeat(raw: string | null | undefined): boolean {
  return SEAT_CONSUMING_STATUSES.has(normalizeRelationshipStatus(raw));
}

/** Which occupancy bucket a stored status falls into (for counting). */
export type SeatBucket = "active" | "pending" | "suspended" | "released";

export function seatBucketFor(raw: string | null | undefined): SeatBucket {
  const s = normalizeRelationshipStatus(raw);
  if (s === "ACTIVE" || s === "ACCEPTED") return "active";
  if (s === "PENDING") return "pending";
  if (s === "SUSPENDED") return "suspended";
  return "released";
}

// ── enterprise contract limits ───────────────────────────────────────────────

/**
 * Collaboration limits as provisioned on an Enterprise contract. Mirrors the
 * spec's `EnterpriseCollaborationLimits`. All consumer-equivalent fields are
 * `number | null` where `null` is "unlimited for this contract" — but a
 * MISSING contract (or a missing field) is handled by the resolver as a hard
 * deny, never unlimited.
 */
export interface EnterpriseCollaborationLimits {
  parentsPerLearner: number | null;
  caregiversPerLearner: number | null;
  parentInvitedTherapistsPerLearner: number | null;
  parentInvitedTeachersPerLearner: number | null;
  districtAssignedTeachers?: number | null;
  districtAssignedTherapists?: number | null;
  allowParentInvitations: boolean;
  allowCaregiverInvitations: boolean;
  allowTeacherInvitations: boolean;
  allowTherapistInvitations: boolean;
}

function enterpriseLimitForRole(
  limits: EnterpriseCollaborationLimits,
  role: CollaborationRole,
): number | null {
  switch (role) {
    case "parent":
      return limits.parentsPerLearner;
    case "caregiver":
      return limits.caregiversPerLearner;
    case "therapist":
      return limits.parentInvitedTherapistsPerLearner;
    case "teacher":
      return limits.parentInvitedTeachersPerLearner;
  }
}

function enterpriseAllowsRole(
  limits: EnterpriseCollaborationLimits,
  role: CollaborationRole,
): boolean {
  switch (role) {
    case "parent":
      return limits.allowParentInvitations;
    case "caregiver":
      return limits.allowCaregiverInvitations;
    case "therapist":
      return limits.allowTherapistInvitations;
    case "teacher":
      return limits.allowTeacherInvitations;
  }
}

// ── resolver ─────────────────────────────────────────────────────────────────

export type CollaborationAction = "invite" | "accept" | "reactivate" | "replace";

export type CollaborationDenialReason =
  | "none"
  | "role_not_included"
  | "relationship_limit_reached"
  | "subscription_inactive"
  | "contract_limit_reached"
  | "organization_assignment_required";

export type CollaborationAvailableAction =
  | "invite"
  | "replace_existing_member"
  | "upgrade_plan"
  | "contact_organization_admin"
  | "contact_support";

export interface ResolveCollaborationEntitlementInput {
  learnerId: string;
  /** The learner's resolved plan id. */
  planId: PlanId;
  /**
   * The version stamped on the learner's purchase
   * (`learner_plan_assignments.plan_version`). For a PAID consumer plan this
   * selects the seat caps: a family keeps the caps of the offer it bought. A
   * blank or unregistered stamp reads as the baseline offer.
   */
  planVersion?: string;
  /**
   * The offer on sale (`resolveAcquisitionOfferVersion`). It governs Free
   * learners, who made no purchase, and it is the offer an upgrade
   * recommendation points at. Defaults to the baseline offer.
   */
  acquisitionVersion?: string;
  sponsorshipType: SponsorshipType;
  /** The role whose seat is being evaluated. */
  role: CollaborationRole;
  /** Provenance of the relationship being created/checked. */
  source: RelationshipSource;
  requestedAction: CollaborationAction;
  /**
   * Current FAMILY-MANAGED occupancy for this (learner, role), EXCLUDING the
   * relationship being acted upon (so reactivation checks have room for the
   * row coming back). Org-assigned relationships must NOT be included here.
   */
  activeCount: number;
  pendingReservedCount: number;
  suspendedCount: number;
  /** Whether the consumer subscription is active (ignored for Free/Enterprise). */
  subscriptionActive?: boolean;
  /** Required when planId === "enterprise"; absence fails safe to denied. */
  enterpriseLimits?: EnterpriseCollaborationLimits | null;
}

export interface CollaborationEntitlementResult {
  learnerId: string;
  planId: PlanId;
  planVersion: string;
  /**
   * The consumer offer version whose caps were applied (the stored stamp for
   * a paid plan, the offer on sale for Free). For Enterprise it is the
   * contract's stamp and selects nothing.
   */
  offerVersion: string;
  /** Why `offerVersion` applies. `baseline_default` marks an unregistered stamp. */
  offerVersionBasis: OfferVersionBasis;
  role: CollaborationRole;
  source: RelationshipSource;
  /** Hard cap, or `null` when unlimited (only ever via a contract). */
  limit: number | null;
  activeCount: number;
  pendingReservedCount: number;
  suspendedCount: number;
  /** `null` when unlimited; otherwise `max(0, limit - occupied)`. */
  availableCount: number | null;
  allowed: boolean;
  denialReason: CollaborationDenialReason;
  recommendedPlanId: "pro" | "premium" | "enterprise" | null;
  /**
   * The actions the UI should offer. The spec models this as a single union;
   * a learner at a hard limit often has more than one path (replace OR
   * upgrade), so we return the set — always a subset of the union.
   */
  availableActions: CollaborationAvailableAction[];
}

const CONSUMER_UPGRADE_ORDER: readonly Exclude<PlanId, "free" | "enterprise">[] = [
  "pro",
  "premium",
];

const CONSUMER_TIER_RANK: Record<Exclude<PlanId, "enterprise">, number> = {
  free: 0,
  pro: 1,
  premium: 2,
};

export interface LowestConsumerPlanOptions {
  /**
   * The offer a family would buy today. Recommendations always point at the
   * offer on sale, never at the offer the family currently holds. Defaults to
   * the baseline offer.
   */
  offerVersion?: string;
  /**
   * Only recommend a plan ABOVE this one. A family on a baseline Pro plan is
   * never told to "upgrade to Pro" because the offer on sale gives Pro a
   * larger cap; it is pointed at the next tier up, or at nothing.
   */
  abovePlanId?: PlanId;
}

/**
 * Lowest CONSUMER plan whose limit for `role` would admit one more seat past
 * `occupied` (i.e. limit >= occupied + 1). Returns `null` when no consumer
 * plan satisfies it (e.g. a third parent on Premium). Never recommends Free
 * and never the Enterprise consumer-checkout.
 */
export function lowestConsumerPlanSatisfying(
  role: CollaborationRole,
  occupied: number,
  options: LowestConsumerPlanOptions = {},
): Exclude<PlanId, "free" | "enterprise"> | null {
  const needed = occupied + 1;
  const offerVersion =
    getConsumerOffer(options.offerVersion)?.version ?? BASELINE_CONSUMER_OFFER_VERSION;
  const floor =
    options.abovePlanId && options.abovePlanId !== "enterprise"
      ? CONSUMER_TIER_RANK[options.abovePlanId]
      : -1;
  for (const planId of CONSUMER_UPGRADE_ORDER) {
    if (CONSUMER_TIER_RANK[planId] <= floor) continue;
    const limit = collaborationLimitForOffer(planId, role, offerVersion);
    if (limit === null || limit >= needed) return planId;
  }
  return null;
}

/**
 * The canonical per-learner collaboration entitlement resolver.
 *
 * Pure. Every invitation, acceptance, reassignment, and reactivation path
 * MUST route through this and commit the result transactionally.
 */
export function resolveLearnerCollaborationEntitlement(
  input: ResolveCollaborationEntitlementInput,
): CollaborationEntitlementResult {
  const {
    learnerId,
    planId,
    sponsorshipType,
    role,
    source,
    activeCount,
    pendingReservedCount,
    suspendedCount,
  } = input;

  const planVersion =
    input.planVersion ?? PLAN_CATALOG[planId]?.version ?? PLAN_CATALOG_VERSION;
  // Which offer's caps apply: the purchased version for a paid plan, the
  // offer on sale for Free. Never the offer on sale for an existing payer.
  const resolvedOffer = resolveOfferVersion({
    planId,
    storedVersion: input.planVersion,
    acquisitionVersion: input.acquisitionVersion,
  });
  const acquisitionVersion =
    getConsumerOffer(input.acquisitionVersion)?.version ?? BASELINE_CONSUMER_OFFER_VERSION;
  const recommend = (occupiedSeats: number) =>
    lowestConsumerPlanSatisfying(role, occupiedSeats, {
      offerVersion: acquisitionVersion,
      abovePlanId: planId,
    });
  const occupied =
    Math.max(0, activeCount) +
    Math.max(0, pendingReservedCount) +
    Math.max(0, suspendedCount);

  const base = {
    learnerId,
    planId,
    planVersion,
    offerVersion: resolvedOffer.version,
    offerVersionBasis: resolvedOffer.basis,
    role,
    source,
    activeCount: Math.max(0, activeCount),
    pendingReservedCount: Math.max(0, pendingReservedCount),
    suspendedCount: Math.max(0, suspendedCount),
  } as const;

  const result = (
    limit: number | null,
    allowed: boolean,
    denialReason: CollaborationDenialReason,
    recommendedPlanId: CollaborationEntitlementResult["recommendedPlanId"],
    availableActions: CollaborationAvailableAction[],
  ): CollaborationEntitlementResult => ({
    ...base,
    limit,
    availableCount: limit === null ? null : Math.max(0, limit - occupied),
    allowed,
    denialReason,
    recommendedPlanId,
    availableActions,
  });

  // Organization-assigned relationships are NOT gated by consumer seats. They
  // are authorized by roster/caseload + contract elsewhere; here they neither
  // consume nor are blocked by a family seat. We report them as allowed with a
  // null (not-applicable) consumer limit so counting code skips them.
  if (!isFamilyManagedSource(source)) {
    return result(null, true, "none", null, ["invite"]);
  }

  // ── Enterprise: limits come from the provisioned contract, fail safe ──────
  if (planId === "enterprise" || sponsorshipType === "enterprise") {
    const ent = input.enterpriseLimits;
    if (!ent) {
      // No provisioned contract limits => deny. Never default to unlimited or
      // Premium. Route the parent to the org admin, never to Stripe checkout.
      return result(0, false, "organization_assignment_required", null, [
        "contact_organization_admin",
      ]);
    }
    if (!enterpriseAllowsRole(ent, role)) {
      return result(0, false, "organization_assignment_required", null, [
        "contact_organization_admin",
      ]);
    }
    const limit = enterpriseLimitForRole(ent, role);
    if (limit === null) {
      // Contract explicitly grants unlimited for this role.
      return result(null, true, "none", null, ["invite"]);
    }
    if (occupied >= limit) {
      const actions: CollaborationAvailableAction[] = ["contact_organization_admin"];
      if (occupied > 0) actions.push("replace_existing_member");
      return result(limit, false, "contract_limit_reached", null, actions);
    }
    return result(limit, true, "none", null, ["invite"]);
  }

  // ── Consumer plans (free / pro / premium) ────────────────────────────────
  const limit = collaborationLimitForOffer(planId, role, resolvedOffer.version);

  // A paid consumer plan must have an active subscription to add/keep seats.
  if ((planId === "pro" || planId === "premium") && input.subscriptionActive === false) {
    return result(limit, false, "subscription_inactive", planId, ["upgrade_plan"]);
  }

  // Role structurally excluded by the plan (e.g. Free caregiver/teacher).
  if (limit === 0) {
    const recommended = recommend(occupied);
    return result(0, false, "role_not_included", recommended, [
      ...(recommended ? (["upgrade_plan"] as const) : []),
      "contact_support",
    ]);
  }

  // Unlimited (no consumer plan models this today, but handle it).
  if (limit === null) {
    return result(null, true, "none", null, ["invite"]);
  }

  // Capacity available.
  if (occupied < limit) {
    return result(limit, true, "none", null, ["invite"]);
  }

  // Hard limit reached on a consumer plan: offer the lowest plan that admits
  // one more, plus replace. Premium-full has no higher consumer plan, so we
  // recommend nothing (do NOT promise a consumer Enterprise plan) and offer
  // replace / contact support.
  const recommended = recommend(occupied);
  const actions: CollaborationAvailableAction[] = [];
  if (recommended) actions.push("upgrade_plan");
  actions.push("replace_existing_member");
  if (!recommended) actions.push("contact_support");
  return result(limit, false, "relationship_limit_reached", recommended, actions);
}

// ── structured error envelope ────────────────────────────────────────────────

/** The wire-format error code returned to clients on a seat denial. */
export interface CollaborationLimitError {
  code:
    | "LEARNER_RELATIONSHIP_LIMIT_REACHED"
    | "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED"
    | "LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE"
    | "LEARNER_RELATIONSHIP_CONTRACT_LIMIT_REACHED"
    | "LEARNER_RELATIONSHIP_ORG_ASSIGNMENT_REQUIRED";
  role: CollaborationRole;
  planId: PlanId;
  limit: number | null;
  activeCount: number;
  pendingReservedCount: number;
  suspendedCount: number;
  recommendedPlanId: "pro" | "premium" | "enterprise" | null;
  availableActions: CollaborationAvailableAction[];
}

const DENIAL_TO_CODE: Record<
  Exclude<CollaborationDenialReason, "none">,
  CollaborationLimitError["code"]
> = {
  relationship_limit_reached: "LEARNER_RELATIONSHIP_LIMIT_REACHED",
  role_not_included: "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED",
  subscription_inactive: "LEARNER_RELATIONSHIP_SUBSCRIPTION_INACTIVE",
  contract_limit_reached: "LEARNER_RELATIONSHIP_CONTRACT_LIMIT_REACHED",
  organization_assignment_required: "LEARNER_RELATIONSHIP_ORG_ASSIGNMENT_REQUIRED",
};

/** Build the structured client error from a denied entitlement result. */
export function toCollaborationLimitError(
  r: CollaborationEntitlementResult,
): CollaborationLimitError | null {
  if (r.allowed || r.denialReason === "none") return null;
  return {
    code: DENIAL_TO_CODE[r.denialReason],
    role: r.role,
    planId: r.planId,
    limit: r.limit,
    activeCount: r.activeCount,
    pendingReservedCount: r.pendingReservedCount,
    suspendedCount: r.suspendedCount,
    recommendedPlanId: r.recommendedPlanId,
    availableActions: r.availableActions,
  };
}

/**
 * The durable upgrade-request reason code for a relationship-seat denial,
 * extending the existing learner upgrade-request reason vocabulary.
 */
export type RelationshipUpgradeReason =
  | "relationship_parent_limit_reached"
  | "relationship_caregiver_limit_reached"
  | "relationship_therapist_limit_reached"
  | "relationship_teacher_limit_reached";

export function relationshipUpgradeReason(role: CollaborationRole): RelationshipUpgradeReason {
  return `relationship_${role}_limit_reached` as RelationshipUpgradeReason;
}
