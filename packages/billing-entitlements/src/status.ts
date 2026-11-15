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

/**
 * Tutor add-on lifecycle state from `tutor_subscriptions.status`. `expired`
 * is the terminal state billing-svc's daily `billing.addon-grace-expiry` job
 * writes once a `grace_period` row reaches its `grace_ends_at`.
 */
export type TutorSubscriptionStatus =
  | "active"
  | "grace_period"
  | "canceled"
  | "expired"
  | "inactive";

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

const SUBSCRIPTION_STATUS_VALUES: ReadonlySet<string> = new Set<SubscriptionStatus>([
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "inactive",
]);

/**
 * A stored / wire status string (Stripe mirror, per-learner assignment
 * status, legacy enum) in the `SubscriptionStatus` vocabulary. Anything the
 * vocabulary does not name is `inactive` — never assumed live.
 */
export function normalizeSubscriptionStatus(raw: string | null | undefined): SubscriptionStatus {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "cancelled") return "canceled";
  return (SUBSCRIPTION_STATUS_VALUES.has(s) ? s : "inactive") as SubscriptionStatus;
}

/**
 * Has an enterprise sponsorship ended? Its stored status is the tenant
 * entitlement's (or seat assignment's) own lifecycle: `expired` — in any
 * case, with any surrounding whitespace — ends it; anything else keeps the
 * contract live. The ONE reading shared by `isLivePaidCoverage` and the
 * services that build the resolver's `enterpriseContract` (billing-svc
 * learner-access), so "is this child covered?" and "does this child get
 * enterprise access?" cannot disagree about a stored status.
 */
export function isEnterpriseSponsorshipExpired(status: string | null | undefined): boolean {
  return String(status ?? "").trim().toLowerCase() === "expired";
}

/**
 * Does a RESOLVED learner plan (`planId` + `status`, as the per-learner plan
 * read returns them) cover the learner with a live paid or sponsored plan
 * right now?
 *
 * One rule for every surface that has to answer "is this child already on a
 * paid plan?" — billing-svc's Free activation and the onboarding plan
 * station alike — and it is the resolver's own consumer floor: a Pro/Premium
 * plan whose subscription is not active (lapsed trial, cancellation in
 * effect, terminal payment failure) resolves to Free, so it is NOT coverage;
 * an enterprise sponsorship covers until it expires. Free never does.
 */
export function isLivePaidCoverage(
  planId: string | null | undefined,
  status: string | null | undefined,
  policy: PastDueGracePolicy = DEFAULT_PAST_DUE_GRACE,
): boolean {
  if (planId === "enterprise") return !isEnterpriseSponsorshipExpired(status);
  if (planId !== "pro" && planId !== "premium") return false;
  return isSubscriptionActive(normalizeSubscriptionStatus(status), policy);
}

/**
 * The statuses a tutor add-on row CAN grant in. Status alone is not the
 * decision: a `grace_period` row grants only until its `grace_ends_at` —
 * use `isTutorAddonGranting` for every access decision.
 */
export const ACTIVE_TUTOR_SUB_STATUSES: ReadonlySet<TutorSubscriptionStatus> = new Set([
  "active",
  "grace_period",
]);

/**
 * A stored `tutor_subscriptions.status` string in the
 * `TutorSubscriptionStatus` vocabulary (case- and whitespace-insensitive;
 * `cancelled` is `canceled`). Anything the vocabulary does not name is
 * `inactive` — never assumed live. The one reading shared by billing-svc,
 * learning-svc and tutor-svc.
 */
export function normalizeTutorSubscriptionStatus(
  raw: string | null | undefined,
): TutorSubscriptionStatus {
  const s = String(raw ?? "").trim().toLowerCase();
  switch (s) {
    case "active":
    case "grace_period":
    case "canceled":
    case "expired":
      return s;
    case "cancelled":
      return "canceled";
    default:
      return "inactive";
  }
}

/**
 * Does a tutor add-on row grant its tutor at `now`? The ONE predicate every
 * add-on access decision uses (session gates in learning-svc and tutor-svc,
 * the learner entitlement payload, billing-svc's plan read), so the gates
 * cannot disagree with the daily expiry job about when a grace ends.
 *
 * - `active` grants.
 * - `grace_period` grants strictly BEFORE `graceEndsAt`; at and after it the
 *   row no longer grants, even while it still reads `grace_period` because
 *   the daily `billing.addon-grace-expiry` job has not run yet.
 * - `grace_period` with a NULL / missing `graceEndsAt` grants, and the
 *   expiry job does not touch it. Migration 0412_tutor_addon_grace_provision
 *   gave every such legacy row (and every grace row whose end had already
 *   passed) seven days from the moment it ran, so none remains after it.
 *   No current writer creates one (billing-svc webhooks, reconciliation and
 *   test-mode seed route, tutor-svc store all stamp `now + 7 days`); only a
 *   hand edit could, and such a row would keep granting.
 * - `grace_period` with an end that is present but unreadable (an invalid
 *   date) fails closed: it does not grant.
 * - `canceled`, `expired` and `inactive` never grant.
 */
export function isTutorAddonGranting(
  row: { status: TutorSubscriptionStatus; graceEndsAt?: Date | string | null },
  now: Date = new Date(),
): boolean {
  if (row.status === "active") return true;
  if (row.status !== "grace_period") return false;
  if (row.graceEndsAt === null || row.graceEndsAt === undefined) return true;
  const end =
    row.graceEndsAt instanceof Date ? row.graceEndsAt.getTime() : Date.parse(row.graceEndsAt);
  const at = now.getTime();
  if (!Number.isFinite(end) || !Number.isFinite(at)) return false;
  return at < end;
}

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

/* ---------------------------------------------------------------------------
 * Lifecycle ⇄ legacy-status mapping helpers.
 *
 * The `subscriptions.stripe_status` column stores a lowercase provider-
 * agnostic vocabulary (Stripe's own status strings; the Apple and Google
 * rails write the same words) that the existing read paths normalize with
 * plans.ts `normalizeStatus`. These helpers keep the NEW lifecycle enum and
 * that legacy vocabulary in lockstep:
 *
 *   - `lifecycleToStripeStatus` — what a store rail writes into
 *     `stripe_status` for a given lifecycle state, so `isSubscriptionActive`
 *     and the learner-assignment pipeline keep working unchanged.
 *   - `deriveLifecycleStatus` — projects OLD rows (written before the
 *     `lifecycle_status` column existed) onto the lifecycle enum at read
 *     time, so every subscription reports a lifecycle without a backfill.
 * ------------------------------------------------------------------------ */

/** Values a rail may store in `subscriptions.stripe_status` (lowercase). */
export type StoredStripeStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "unpaid"
  | "canceled"
  | "paused"
  | "incomplete";

/**
 * Legacy `stripe_status` value for a lifecycle state. Access truth is
 * preserved: states that keep access (LIFECYCLE_KEEPS_ACCESS) map onto
 * values `isSubscriptionActive` accepts (active/trialing/past_due), states
 * that pause or end access map onto values it rejects (unpaid/paused/
 * canceled/incomplete).
 */
export function lifecycleToStripeStatus(status: SubscriptionLifecycleStatus): StoredStripeStatus {
  switch (status) {
    case "trialing":
      return "trialing";
    case "active":
    // Cancelled-but-active keeps access until period end; the scheduled end
    // travels on cancel_at_period_end, exactly like a Stripe cancel.
    case "cancelled_active":
      return "active";
    // Store grace/billing-retry windows keep access on — the same contract
    // as Stripe dunning (`past_due` + DEFAULT_PAST_DUE_GRACE = allow).
    case "grace_period":
    case "billing_retry":
      return "past_due";
    // Account hold: payment never recovered, access is OFF. `unpaid` is the
    // Stripe word for exactly that and is rejected by isSubscriptionActive.
    case "on_hold":
      return "unpaid";
    case "paused":
      return "paused";
    case "pending_purchase":
      return "incomplete";
    case "expired":
    case "revoked":
    case "refunded":
      return "canceled";
  }
}

/**
 * Project a legacy row (stripe_status + old enum status + cancelAtPeriodEnd)
 * onto the lifecycle enum. Used at READ time for rows written before
 * `lifecycle_status` existed — never guesses store-only states (grace/hold
 * arrive only via store notifications, which also write the real column).
 */
export function deriveLifecycleStatus(
  stripeStatus: string | null | undefined,
  legacyStatus: string | null | undefined,
  cancelAtPeriodEnd: boolean,
): SubscriptionLifecycleStatus {
  const s = (stripeStatus || legacyStatus || "").toLowerCase();
  switch (s) {
    case "trialing":
      return "trialing";
    case "active":
      return cancelAtPeriodEnd ? "cancelled_active" : "active";
    case "past_due":
      return "billing_retry";
    case "unpaid":
      return "on_hold";
    case "paused":
      return "paused";
    case "incomplete":
      return "pending_purchase";
    case "canceled":
    case "cancelled":
    case "incomplete_expired":
      return "expired";
    default:
      // Unknown/blank stored state: report the no-access truth rather than
      // inventing an entitlement.
      return "expired";
  }
}
