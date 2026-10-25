/**
 * Backwards-compatible SKU-level entitlement helpers.
 *
 * These predate the per-learner, subject-aware resolver
 * (`resolveLearnerTutorAccess`) and remain the tenant-level path used by
 * `tutor-svc`/`learning-svc` `checkTutorAccess`. They operate on a tutor
 * SKU + a normalized plan, so they cannot express Pro per-subject
 * selection — premium/enterprise (and grandfathered family→premium) are
 * all-access; free/pro expose only the ELA + Math core. New per-subject
 * decisions must use `resolveLearnerTutorAccess`.
 */

import { ALL_TUTOR_SKUS, type TutorSku, getTutorSkuForTutorKey } from "./tutors.js";
import { ALL_PLAN_IDS, type PlanId } from "./plans.js";
import {
  DEFAULT_PAST_DUE_GRACE,
  isSubscriptionActive,
  isTutorAddonGranting,
  type PastDueGracePolicy,
  type SubscriptionStatus,
  type TutorSubscriptionStatus,
} from "./status.js";

/** ELA (Sage) + Mathematics (Nova) — the free/Pro core tutors. */
const CORE_TUTOR_SKUS: readonly TutorSku[] = [
  getTutorSkuForTutorKey("sage"),
  getTutorSkuForTutorKey("nova"),
];

const ALL_SKUS: readonly TutorSku[] = ALL_TUTOR_SKUS;

/**
 * Tutor SKUs a plan structurally includes. Premium/Enterprise are
 * all-access; Free/Pro include only the ELA + Math core at this (non
 * subject-aware) layer. Pro's additional subjects are granted per-learner
 * by the resolver, not here.
 */
export const PLAN_INCLUDED_TUTOR_SKUS: Record<PlanId, readonly TutorSku[]> = {
  free: CORE_TUTOR_SKUS,
  pro: CORE_TUTOR_SKUS,
  premium: ALL_SKUS,
  enterprise: ALL_SKUS,
};

export function getIncludedTutorSkusForPlan(plan: PlanId): readonly TutorSku[] {
  return PLAN_INCLUDED_TUTOR_SKUS[plan];
}

export function isTutorIncludedInPlan(plan: PlanId, sku: TutorSku): boolean {
  return PLAN_INCLUDED_TUTOR_SKUS[plan].includes(sku);
}

export interface SubscriptionRecord {
  plan: PlanId;
  status: SubscriptionStatus;
  cancelAtPeriodEnd?: boolean;
  currentPeriodEnd?: Date | string | null;
}

export interface TutorSubscriptionRecord {
  tutorSku: TutorSku;
  status: TutorSubscriptionStatus;
  graceEndsAt?: Date | string | null;
}

export interface EntitlementResult {
  entitled: boolean;
  reason: "included" | "purchased" | "grace_period" | "not_entitled" | "subscription_inactive";
  requiredSku: TutorSku;
  upgradePath: "purchase_addon" | "upgrade_plan" | "renew_subscription";
}

/**
 * The consumer floor: a tenant with NO subscription row is on the Free
 * plan (Sage + Nova, weekly-metered downstream), and a consumer tenant
 * whose paid subscription lapsed falls back to that same Free floor rather
 * than losing every tutor. Only Enterprise (contract-governed) tenants
 * hard-deny on an inactive subscription — a school's lapse is a contract
 * matter, not a Free downgrade.
 */
function isConsumerFloorPlan(plan: PlanId): boolean {
  return plan === "free" || plan === "pro" || plan === "premium";
}

export function evaluateTutorEntitlement(args: {
  subscription: SubscriptionRecord | null;
  tutorSubscriptions: readonly TutorSubscriptionRecord[];
  tutorSku: TutorSku;
  pastDueGracePolicy?: PastDueGracePolicy;
  /** Clock for add-on grace expiry (`graceEndsAt`); defaults to now. */
  now?: Date;
}): EntitlementResult {
  const { subscription, tutorSubscriptions, tutorSku } = args;
  const policy = args.pastDueGracePolicy ?? DEFAULT_PAST_DUE_GRACE;
  const now = args.now ?? new Date();

  const active = !!subscription && isSubscriptionActive(subscription.status, policy);

  if (!active) {
    // Enterprise lapse: contract-governed, no Free fallback.
    if (subscription && !isConsumerFloorPlan(subscription.plan)) {
      return {
        entitled: false,
        reason: "subscription_inactive",
        requiredSku: tutorSku,
        upgradePath: "renew_subscription",
      };
    }
    // No subscription row = the Free plan; a lapsed consumer plan
    // downgrades to the same Free floor. Core tutors (Sage + Nova) stay
    // entitled — the weekly 60-minute quota is enforced by the per-learner
    // resolver (`resolveLearnerTutorAccess`) downstream.
    if (isTutorIncludedInPlan("free", tutorSku)) {
      return {
        entitled: true,
        reason: "included",
        requiredSku: tutorSku,
        upgradePath: "upgrade_plan",
      };
    }
    const lapsedAddon = tutorSubscriptions.find(
      (t) => t.tutorSku === tutorSku && isTutorAddonGranting(t, now),
    );
    if (lapsedAddon) {
      return {
        entitled: true,
        reason: lapsedAddon.status === "grace_period" ? "grace_period" : "purchased",
        requiredSku: tutorSku,
        upgradePath: "purchase_addon",
      };
    }
    return {
      entitled: false,
      reason: subscription ? "subscription_inactive" : "not_entitled",
      requiredSku: tutorSku,
      upgradePath: subscription ? "renew_subscription" : "upgrade_plan",
    };
  }

  if (isTutorIncludedInPlan(subscription!.plan, tutorSku)) {
    return {
      entitled: true,
      reason: "included",
      requiredSku: tutorSku,
      upgradePath: "upgrade_plan",
    };
  }

  const addon = tutorSubscriptions.find(
    (t) => t.tutorSku === tutorSku && isTutorAddonGranting(t, now),
  );
  if (addon) {
    return {
      entitled: true,
      reason: addon.status === "grace_period" ? "grace_period" : "purchased",
      requiredSku: tutorSku,
      upgradePath: "purchase_addon",
    };
  }

  return {
    entitled: false,
    reason: "not_entitled",
    requiredSku: tutorSku,
    upgradePath: "upgrade_plan",
  };
}

export function computeEffectiveTutorSkus(args: {
  subscription: SubscriptionRecord | null;
  tutorSubscriptions: readonly TutorSubscriptionRecord[];
  pastDueGracePolicy?: PastDueGracePolicy;
  /** Clock for add-on grace expiry (`graceEndsAt`); defaults to now. */
  now?: Date;
}): TutorSku[] {
  const { subscription, tutorSubscriptions } = args;
  const policy = args.pastDueGracePolicy ?? DEFAULT_PAST_DUE_GRACE;
  const now = args.now ?? new Date();
  const active = !!subscription && isSubscriptionActive(subscription.status, policy);

  if (!active) {
    // Enterprise lapse stays fully locked; consumers keep the Free floor.
    if (subscription && !isConsumerFloorPlan(subscription.plan)) return [];
    const floor = new Set<TutorSku>(getIncludedTutorSkusForPlan("free"));
    for (const t of tutorSubscriptions) {
      if (isTutorAddonGranting(t, now)) floor.add(t.tutorSku);
    }
    return Array.from(floor);
  }

  const included = new Set<TutorSku>(getIncludedTutorSkusForPlan(subscription!.plan));
  for (const t of tutorSubscriptions) {
    if (isTutorAddonGranting(t, now)) included.add(t.tutorSku);
  }
  return Array.from(included);
}

/** Validate the catalog wiring at boot (used by billing-svc). */
export function assertPlanCatalogConsistent(): void {
  for (const plan of ALL_PLAN_IDS) {
    if (!PLAN_INCLUDED_TUTOR_SKUS[plan]) {
      throw new Error(`missing PLAN_INCLUDED_TUTOR_SKUS for plan ${plan}`);
    }
  }
}

/**
 * Learner-scoped entitlement snapshot returned by
 * `GET /api/tutors/entitlements/:learnerId` (tutor-svc), consumed by web
 * and mobile tutor cards. `effectiveTutors` is the only set learner
 * surfaces check for "Active vs Locked".
 */
export interface LearnerEntitlementPayload {
  learnerId: string;
  tenantId: string;
  plan: PlanId | "unknown";
  subscriptionStatus: SubscriptionStatus | "missing";
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  includedTutors: import("./tutors.js").TutorKey[];
  addonTutors: import("./tutors.js").TutorKey[];
  graceTutors: import("./tutors.js").TutorKey[];
  effectiveTutors: import("./tutors.js").TutorKey[];
  lockedTutors: import("./tutors.js").TutorKey[];
}
