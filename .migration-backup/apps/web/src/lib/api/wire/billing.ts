/**
 * billing-svc ↔ frontend shape reconciliation (M4).
 * Wire types match the service's JSON (services/billing-svc/src/routes/plans.ts); adapters map them
 * onto the frontend contracts. Canonical plan ids are free/pro/premium/enterprise
 * (@aivo/billing-entitlements PLAN_CATALOG); legacy stored ids (family/single/district/school) are
 * normalized exactly like the package's `normalizeStoredPlan` so grandfathered subscribers map to
 * their all-access equivalent rather than silently breaking.
 */
import { PLAN_CATALOG, getDisplayPrice, isLifecycleStatus, isPurchaseOrigin } from "@aivo/billing-entitlements";
import type { BillingPlan, BillingState, PlanId } from "@/lib/contracts/types";

export interface PlanCatalogWire {
  plans: {
    id: string;
    name: string;
    price: number;
    features: readonly string[];
    // Structured catalog metadata (newer billing-svc). Absent fields are
    // backfilled from the canonical @aivo/billing-entitlements catalog so
    // older service deployments still yield a complete BillingPlan.
    amountCents?: number | null;
    priceLabel?: string;
    interval?: string;
    trialDays?: number;
    requiresPaymentMethodForTrial?: boolean;
    weeklyInstructionMinutes?: number | null;
    learnerLimit?: number | null;
    includedTutors?: readonly string[];
    selfServeCheckout?: boolean;
  }[];
  addons: unknown[];
}

export interface SubscriptionWire {
  tenantId: string;
  plan: string;
  status: string;
  paymentStatus?: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hasStripeCustomer?: boolean;
  /** True when a Stripe subscription backs the row (self-serve manageable). */
  stripeManaged?: boolean;
  trialEndsAt?: string | null;
  trialStartedAt?: string | null;
  trialConsentedAt?: string | null;
  paymentMethod: { brand: string | null; last4: string | null } | null;
  /** Purchase rail ("stripe"|"apple"|"google") — absent for Free / older backends. */
  origin?: string | null;
  /** Canonical lifecycle enum value (stored ?? derived server-side). */
  lifecycleStatus?: string | null;
  /** Grace / billing-retry deadline (ISO) from lifecycle_context. */
  graceExpiresAt?: string | null;
  /** Server-tracked store purchase awaiting completion, or null. */
  pendingPurchase?: {
    rail?: string | null;
    orderRef?: string | null;
    productId?: string | null;
    createdAt?: string | null;
  } | null;
}

const KNOWN_PLAN_IDS: readonly PlanId[] = ["free", "pro", "premium", "enterprise"];
function toPlanId(id: string): PlanId {
  const value = (id ?? "").trim().toLowerCase();
  if ((KNOWN_PLAN_IDS as readonly string[]).includes(value)) return value as PlanId;
  switch (value) {
    case "district":
    case "school":
      return "enterprise"; // grandfathered org contracts
    case "family":
    case "single":
      return "premium"; // grandfathered paid consumers keep all-access
    case "none":
    case "":
      return "free"; // never subscribed → the free tier
    default:
      return "premium"; // unknown legacy paid plan — mirror normalizeStoredPlan's default
  }
}

export function adaptPlans(wire: PlanCatalogWire, currentPlan?: string): BillingPlan[] {
  const current = currentPlan ? toPlanId(currentPlan) : null;
  return wire.plans.map((p) => {
    const id = toPlanId(p.id);
    const def = PLAN_CATALOG[id];
    return {
      id,
      name: p.name,
      pricePerMonth: p.price,
      amountCents: p.amountCents !== undefined ? p.amountCents : def.amountCents,
      priceLabel: p.priceLabel ?? getDisplayPrice(id),
      interval: p.interval ?? (def.billingInterval ?? "none"),
      trialDays: p.trialDays ?? def.trialDays,
      requiresPaymentMethodForTrial: p.requiresPaymentMethodForTrial ?? def.requiresPaymentMethodForTrial,
      weeklyInstructionMinutes:
        p.weeklyInstructionMinutes !== undefined ? p.weeklyInstructionMinutes : def.weeklyInstructionMinutes,
      learnerLimit: p.learnerLimit !== undefined ? p.learnerLimit : def.learnerLimit,
      includedTutors: p.includedTutors ? [...p.includedTutors] : [...def.includedTutors],
      selfServeCheckout: p.selfServeCheckout ?? def.selfServeCheckout,
      features: [...p.features],
      current: current ? id === current : false,
    };
  });
}

export function adaptSubscription(wire: SubscriptionWire): BillingState {
  // `trialing` is a REAL state (free until trialEndsAt, card typically on file)
  // — never collapse it into "active", the settings UI renders it distinctly.
  const status: BillingState["status"] = wire.cancelAtPeriodEnd
    ? "cancel_at_period_end"
    : wire.status === "past_due"
      ? "past_due"
      : wire.status === "trialing"
        ? "trialing"
        : wire.status === "active"
          ? "active"
          : "cancelled";
  return {
    tenantId: wire.tenantId,
    plan: toPlanId(wire.plan),
    status,
    renewsAt: wire.currentPeriodEnd ?? "",
    paymentStatus: wire.paymentStatus ?? null,
    // Older backends don't send stripeManaged — treat hasStripeCustomer as the
    // best available signal, defaulting closed (checkout, never a dead switch).
    stripeManaged: wire.stripeManaged ?? wire.hasStripeCustomer ?? false,
    trialEndsAt: wire.trialEndsAt ?? null,
    trialStartedAt: wire.trialStartedAt ?? null,
    paymentMethod:
      wire.paymentMethod && wire.paymentMethod.last4
        ? { brand: wire.paymentMethod.brand ?? "card", last4: wire.paymentMethod.last4 }
        : null,
    // Lifecycle projection (wave-2 billing rails). Values pass through ONLY
    // when they are members of the canonical @aivo/billing-entitlements
    // vocabularies — an unknown value from a newer/older backend is dropped
    // rather than rendered (the legacy `status` above keeps the page honest).
    ...(isPurchaseOrigin(wire.origin) ? { origin: wire.origin } : {}),
    ...(isLifecycleStatus(wire.lifecycleStatus) ? { lifecycleStatus: wire.lifecycleStatus } : {}),
    ...(wire.graceExpiresAt !== undefined ? { graceExpiresAt: wire.graceExpiresAt ?? null } : {}),
    ...(wire.pendingPurchase !== undefined
      ? {
          pendingPurchase:
            wire.pendingPurchase && isPurchaseOrigin(wire.pendingPurchase.rail)
              ? {
                  rail: wire.pendingPurchase.rail,
                  orderRef: wire.pendingPurchase.orderRef ?? null,
                  productId: wire.pendingPurchase.productId ?? null,
                  createdAt: wire.pendingPurchase.createdAt ?? null,
                }
              : null,
        }
      : {}),
  };
}

/**
 * AIVO Focus add-on entitlement wire shape
 * (GET /api/parent/learners/:learnerId/focus/entitlement). The resolution is
 * the SERVER truth (@aivo/focus-contract FocusEntitlementResolution) —
 * success screens re-read this; a checkout redirect never claims activation.
 */
export interface FocusEntitlementWire {
  resolution: {
    granted: boolean;
    decision: string;
    source: string;
    status: string | null;
    validUntil: number | null;
    reconciliationDelayed: boolean;
  };
  /** Origin-routed manage info ("managed on <origin>" + where to manage it). */
  manage: { origin: string | null; managedOn: string | null; manageUrl: string | null };
  cancelAtPeriodEnd: boolean;
  /** Canonical catalog display price (web surfaces only — mobile shows the store's localized price). */
  displayPrice: string;
}
