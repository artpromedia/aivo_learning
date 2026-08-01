/**
 * Canonical, versioned ADD-ON catalog.
 *
 * Add-ons are independent per-learner subscriptions layered on top of a base
 * plan. They are NOT plans: an `AddOnId` never appears in `PlanId`, never
 * participates in plan normalization/grandfathering, and never modifies the
 * learner's subject, tutor, usage, learner-count, or collaboration-seat
 * entitlements. Prices shown to customers MUST come from this catalog (web)
 * or the store's localized price (mobile); never hardcode `$9.99`
 * independently in marketing, web, mobile, email, or checkout.
 */

import type { PlanId } from "./plans.js";

/** Customer-facing add-on identifiers. */
export type AddOnId = "focus";

export const ALL_ADDON_IDS: readonly AddOnId[] = ["focus"];

/**
 * Catalog version. Bump when add-on economics or eligibility change; the
 * value is stamped onto every add-on subscription row so historical rows
 * remain interpretable after a catalog change.
 */
export const ADDON_CATALOG_VERSION = "2026-08-01.1";

/**
 * Where an add-on entitlement can originate. Mirrors purchase rails plus the
 * two non-purchase grants:
 *  - `device_included` — the verified Aivo Pad grants Focus on the Pad itself
 *    (device-scoped; never a fabricated paid subscription, never charged).
 *  - `contract` — enterprise inclusion, explicitly provisioned per contract.
 */
export type AddOnEntitlementOrigin =
  | "stripe"
  | "apple"
  | "google"
  | "device_included"
  | "contract";

export const ADDON_ENTITLEMENT_ORIGINS: readonly AddOnEntitlementOrigin[] = [
  "stripe",
  "apple",
  "google",
  "device_included",
  "contract",
];

export function isAddOnEntitlementOrigin(value: string): value is AddOnEntitlementOrigin {
  return (ADDON_ENTITLEMENT_ORIGINS as readonly string[]).includes(value);
}

export interface AddOnDefinition {
  id: AddOnId;
  version: string;
  displayName: string;
  currency: "USD";
  amountCents: number;
  billingInterval: "month";
  pricingModel: "per_learner";
  /** Free-trial length in days for self-serve checkout (0 = no trial). */
  trialDays: number;
  /** Only meaningful when `trialDays > 0`. */
  requiresPaymentMethodForTrial: boolean;
  /**
   * Base plans a consumer may combine this add-on with. The add-on is
   * independent: purchasing it never changes the base plan, and cancelling
   * either side never cancels the other.
   */
  eligibleBasePlans: readonly PlanId[];
  /** Whether enterprise contracts may include this add-on (contract-resolved). */
  enterpriseContractEligible: boolean;
  /**
   * Structural guarantee consumed by entitlement resolvers and drift tests:
   * an add-on never changes subjects, tutors, weekly minutes, learner
   * creation rules, or collaboration seats.
   */
  doesNotModifyContentEntitlements: true;
  selfServeCheckout: boolean;
  active: boolean;
}

export const ADDON_CATALOG: Record<AddOnId, AddOnDefinition> = {
  focus: {
    id: "focus",
    version: ADDON_CATALOG_VERSION,
    displayName: "AIVO Focus",
    currency: "USD",
    amountCents: 999,
    billingInterval: "month",
    pricingModel: "per_learner",
    trialDays: 0,
    requiresPaymentMethodForTrial: false,
    eligibleBasePlans: ["free", "pro", "premium"],
    enterpriseContractEligible: true,
    doesNotModifyContentEntitlements: true,
    selfServeCheckout: true,
    active: true,
  },
};

export function isAddOnId(value: string): value is AddOnId {
  return value === "focus";
}

export function getAddOnDefinition(id: AddOnId): AddOnDefinition {
  return ADDON_CATALOG[id];
}

/** Add-ons a consumer can buy through self-serve checkout. */
export type SelfServeAddOnId = Extract<AddOnId, "focus">;

export function isSelfServeAddOn(id: AddOnId): id is SelfServeAddOnId {
  return ADDON_CATALOG[id].selfServeCheckout && ADDON_CATALOG[id].active;
}

/**
 * Whether a learner's BASE plan may carry this add-on as a consumer
 * purchase. Enterprise inclusion is contract-resolved, not plan-eligible.
 */
export function isAddOnEligibleForBasePlan(id: AddOnId, plan: PlanId): boolean {
  return ADDON_CATALOG[id].eligibleBasePlans.includes(plan);
}

/**
 * Display price string sourced from the catalog — WEB SURFACES ONLY.
 * Mobile store UIs must render the store's localized price from
 * StoreKit/Play Billing, never this string (store prices vary by region).
 */
export function getAddOnDisplayPrice(id: AddOnId): string {
  const a = ADDON_CATALOG[id];
  const dollars = (a.amountCents / 100).toFixed(2);
  return `$${dollars}/learner/month`;
}
