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
