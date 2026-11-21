import { PLAN_CATALOG, PLAN_CATALOG_VERSION, type PlanId } from "./plans.js";

export type FamilyPlanId = Exclude<PlanId, "enterprise">;

/**
 * Verified backend price evidence, not frontend configuration. Existing public
 * catalog rows lack price ids and cannot by themselves authorize checkout.
 */
export interface ServedPlanPrice {
  planId: FamilyPlanId;
  priceId: string;
  amountCents: number;
  currency: string;
  interval: string;
  offerVersion: string;
}

function displayPrice(amountCents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amountCents / 100);
}

export function getActiveFamilyOffer(input?: { servedPrices?: readonly ServedPlanPrice[] }) {
  const ids = ["free", "pro", "premium"] as const;
  const tiers = ids.map((planId) => {
    const plan = PLAN_CATALOG[planId];
    const amountCents = plan.amountCents!;
    const checkoutAvailable = plan.selfServeCheckout && (input?.servedPrices ?? []).some((price) =>
      price.planId === planId &&
      typeof price.priceId === "string" && price.priceId.trim().length > 0 &&
      price.amountCents === amountCents &&
      price.currency === plan.currency &&
      price.interval === plan.billingInterval &&
      price.offerVersion === plan.version,
    );
    return {
      planId,
      amountCents,
      displayPrice: displayPrice(amountCents),
      interval: plan.billingInterval,
      allowances: {
        assessment: planId === "free" ? "discovery" as const : null,
        weeklyInstructionMinutes: plan.weeklyInstructionMinutes,
        weeklyInstructionPendingConfirmation: plan.weeklyInstructionPendingConfirmation ?? false,
        regularInstructionAfterAssessment: plan.regularInstructionAfterAssessment,
        homeworkHelperMinutesPerMonth: plan.homeworkHelperMinutesPerMonth,
        iepProgressReportCadence: plan.iepProgressReportCadence,
        iepReportRecommendations: plan.iepReportRecommendations,
      },
      collaboration: { ...plan.collaborationLimits },
      checkoutAvailable,
      action: planId === "free" ? "signup" as const : checkoutAvailable ? "checkout" as const : "unavailable" as const,
    };
  });
  const delta = PLAN_CATALOG.premium.amountCents! - PLAN_CATALOG.pro.amountCents!;
  return {
    offerVersion: PLAN_CATALOG_VERSION,
    currency: "USD" as const,
    tiers,
    upgradeDelta: { from: "pro" as const, to: "premium" as const, amountCents: delta, displayPrice: displayPrice(delta) },
  };
}
