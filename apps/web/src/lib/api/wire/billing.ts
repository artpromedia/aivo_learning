/**
 * billing-svc ↔ frontend shape reconciliation (M4).
 * Wire types match the service's JSON (services/billing-svc/src/routes/plans.ts); adapters map them
 * onto the frontend contracts. The service's plan ids ("family"/"enterprise") and the frontend's
 * PlanId union only partly overlap — unknown ids fall back to "family" rather than silently break.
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

const KNOWN_PLAN_IDS: readonly string[] = ["starter", "family", "premium", "district"];
function toPlanId(id: string): PlanId {
  return (KNOWN_PLAN_IDS.includes(id) ? id : "family") as PlanId;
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
