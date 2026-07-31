/**
 * Subscription status vocabulary, normalized from Stripe's
 * `subscription.status` plus our internal grace state, and the
 * active-ness predicate shared by the resolver and the legacy evaluator.
 */

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "unpaid"
  | "canceled"
  | "incomplete"
  | "incomplete_expired"
  | "inactive";

/** Tutor add-on lifecycle state from `tutor_subscriptions.status`. */
export type TutorSubscriptionStatus = "active" | "grace_period" | "canceled" | "inactive";

/**
 * How to treat Stripe `past_due`. Default `allow`: keep the learner
 * unlocked during Stripe's automatic retry (dunning) window so a single
 * transient decline doesn't lock the whole shelf. `deny` is stricter.
 */
export type PastDueGracePolicy = "allow" | "deny";

export const DEFAULT_PAST_DUE_GRACE: PastDueGracePolicy = "allow";

const ALWAYS_ACTIVE_STATUSES: ReadonlySet<SubscriptionStatus> = new Set(["trialing", "active"]);

export function isSubscriptionActive(
  status: SubscriptionStatus,
  policy: PastDueGracePolicy = DEFAULT_PAST_DUE_GRACE,
): boolean {
  if (ALWAYS_ACTIVE_STATUSES.has(status)) return true;
  if (status === "past_due" && policy === "allow") return true;
  return false;
}

export const ACTIVE_TUTOR_SUB_STATUSES: ReadonlySet<TutorSubscriptionStatus> = new Set([
  "active",
  "grace_period",
]);

/* ---------------------------------------------------------------------------
 * Subscription LIFECYCLE vocabulary (design handoff, boards 1f/1g/1i).
 *
 * One enum drives every billing status surface — web, iOS and Android status
 * cards switch on THIS value only, never on raw store payloads. It is fed by
 * all three rails: Stripe webhooks, App Store Server Notifications v2 and
 * Google Play RTDN, projected server-side onto the BillingState read model.
 * ------------------------------------------------------------------------ */

export const SUBSCRIPTION_LIFECYCLE_STATUSES = [
  "active",
  "trialing",
  "pending_purchase",
  "grace_period",
  "billing_retry",
  "on_hold",
  "cancelled_active",
  "expired",
  "revoked",
  "refunded",
  "paused",
] as const;

export type SubscriptionLifecycleStatus = (typeof SUBSCRIPTION_LIFECYCLE_STATUSES)[number];

export function isLifecycleStatus(value: unknown): value is SubscriptionLifecycleStatus {
  return (
    typeof value === "string" &&
    (SUBSCRIPTION_LIFECYCLE_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Entitlement truth per lifecycle state: does the learner keep access RIGHT
 * NOW? Grace and billing-retry keep access on (store policy); account hold,
 * expiry, revocation and refund pause it. `cancelled_active` is an active sub
 * that will not renew — access stays until period end.
 */
export const LIFECYCLE_KEEPS_ACCESS: Readonly<Record<SubscriptionLifecycleStatus, boolean>> = {
  active: true,
  trialing: true,
  pending_purchase: false,
  grace_period: true,
  billing_retry: true,
  on_hold: false,
  cancelled_active: true,
  expired: false,
  revoked: false,
  refunded: false,
  paused: false,
};

/** Where a subscription was purchased — the only rail that may change or manage it. */
export const PURCHASE_ORIGINS = ["stripe", "apple", "google"] as const;
export type PurchaseOrigin = (typeof PURCHASE_ORIGINS)[number];

export function isPurchaseOrigin(value: unknown): value is PurchaseOrigin {
  return typeof value === "string" && (PURCHASE_ORIGINS as readonly string[]).includes(value);
}
