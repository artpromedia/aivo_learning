/**
 * Focus entitlement vocabulary — DB lifecycle statuses, the 20
 * customer-facing entitlement display states (design board 1b / doc 01),
 * and the resolver result contract.
 *
 * Invariants (PRODUCT-SPEC): grace/retry/hold never punish the learner
 * (Focus stays on); pending/delayed states never enable enforcement claims;
 * Aivo Pad inclusion is device-scoped and never a fabricated paid
 * subscription; one active paid origin per learner per add-on.
 */

import type { AddOnEntitlementOrigin } from "@aivo/billing-entitlements";

/** Where a granted Focus entitlement came from (`none` = not granted). */
export type FocusEntitlementSource = AddOnEntitlementOrigin | "none";

/**
 * Durable add-on subscription lifecycle status (DB `status` column).
 * `cancel_at_period_end` is a flag on the row, not a status.
 */
export type AddOnSubscriptionStatus =
  | "pending"
  | "active"
  | "grace"
  | "billing_retry"
  | "on_hold"
  | "paused"
  | "canceled"
  | "expired"
  | "revoked"
  | "refunded";

export const ADDON_SUBSCRIPTION_STATUSES: readonly AddOnSubscriptionStatus[] = [
  "pending",
  "active",
  "grace",
  "billing_retry",
  "on_hold",
  "paused",
  "canceled",
  "expired",
  "revoked",
  "refunded",
];

export function isAddOnSubscriptionStatus(value: string): value is AddOnSubscriptionStatus {
  return (ADDON_SUBSCRIPTION_STATUSES as readonly string[]).includes(value);
}

/**
 * Statuses that keep the entitlement GRANTED. Grace/retry keep Focus on
 * (never punish the learner for a billing hiccup); hold/pause suspend
 * access per store policy but must release any active session safely.
 */
export const ADDON_GRANTING_STATUSES: readonly AddOnSubscriptionStatus[] = [
  "active",
  "grace",
  "billing_retry",
];

/**
 * The 20 customer-facing entitlement display states (board 1b, verbatim
 * from doc 01). These are DERIVED for display from the entitlement row +
 * origin + store notification stream — never stored as-is.
 */
export type FocusEntitlementDisplayState =
  | "not_purchased"
  | "included_on_aivo_pad"
  | "active"
  | "pending_purchase"
  | "restoring"
  | "restore_empty"
  | "trial_not_applicable"
  | "grace_period"
  | "billing_retry"
  | "play_account_hold"
  | "canceling_at_period_end"
  | "expired"
  | "revoked"
  | "refunded"
  | "purchased_web"
  | "purchased_apple"
  | "purchased_google"
  | "managed_by_another_origin"
  | "store_unavailable"
  | "reconciliation_delayed";

export const FOCUS_ENTITLEMENT_DISPLAY_STATES: readonly FocusEntitlementDisplayState[] = [
  "not_purchased",
  "included_on_aivo_pad",
  "active",
  "pending_purchase",
  "restoring",
  "restore_empty",
  "trial_not_applicable",
  "grace_period",
  "billing_retry",
  "play_account_hold",
  "canceling_at_period_end",
  "expired",
  "revoked",
  "refunded",
  "purchased_web",
  "purchased_apple",
  "purchased_google",
  "managed_by_another_origin",
  "store_unavailable",
  "reconciliation_delayed",
];

/** Resolver outcome (Phase 4): the ordered sources it may grant from. */
export type FocusEntitlementDecision =
  | "device_included"
  | "enterprise_contract"
  | "consumer_active"
  | "consumer_grace"
  | "denied";

/**
 * Result of `resolveLearnerFocusEntitlement`. Granting NEVER changes base
 * plan, tutor/subject access, weekly minutes, seats, or learner creation.
 */
export interface FocusEntitlementResolution {
  granted: boolean;
  decision: FocusEntitlementDecision;
  source: FocusEntitlementSource;
  /** Present when a consumer subscription backs the grant. */
  status: AddOnSubscriptionStatus | null;
  /** Epoch ms end of the current grant window (period end or grace end). */
  validUntil: number | null;
  /** True while store reconciliation is pending — never enables claims. */
  reconciliationDelayed: boolean;
}

/** A denied resolution (the fail-closed default). */
export const FOCUS_ENTITLEMENT_DENIED: FocusEntitlementResolution = {
  granted: false,
  decision: "denied",
  source: "none",
  status: null,
  validUntil: null,
  reconciliationDelayed: false,
};
