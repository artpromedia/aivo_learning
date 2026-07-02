/**
 * billing-svc ↔ frontend shape reconciliation (M4).
 * Wire types match the service's JSON (services/billing-svc/src/routes/plans.ts); adapters map them
 * onto the frontend contracts. Canonical plan ids are free/pro/premium/enterprise
 * (@aivo/billing-entitlements PLAN_CATALOG); legacy stored ids (family/single/district/school) are
 * normalized exactly like the package's `normalizeStoredPlan` so grandfathered subscribers map to
 * their all-access equivalent rather than silently breaking.
 */
import type { BillingPlan, BillingState, PlanId } from "@/lib/contracts/types";

export interface PlanCatalogWire {
  plans: { id: string; name: string; price: number; features: readonly string[] }[];
  addons: unknown[];
}

export interface SubscriptionWire {
  tenantId: string;
  plan: string;
  status: string;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  paymentMethod: { brand: string | null; last4: string | null } | null;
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
  return wire.plans.map((p) => ({
    id: toPlanId(p.id),
    name: p.name,
    pricePerMonth: p.price,
    features: [...p.features],
    current: currentPlan ? p.id === currentPlan : false,
  }));
}

export function adaptSubscription(wire: SubscriptionWire): BillingState {
  const status: BillingState["status"] = wire.cancelAtPeriodEnd
    ? "cancel_at_period_end"
    : wire.status === "past_due"
      ? "past_due"
      : wire.status === "active" || wire.status === "trialing"
        ? "active"
        : "cancelled";
  return {
    tenantId: wire.tenantId,
    plan: toPlanId(wire.plan),
    status,
    renewsAt: wire.currentPeriodEnd ?? "",
    paymentMethod:
      wire.paymentMethod && wire.paymentMethod.last4
        ? { brand: wire.paymentMethod.brand ?? "card", last4: wire.paymentMethod.last4, expMonth: 0, expYear: 0, valid: true }
        : undefined,
  };
}
