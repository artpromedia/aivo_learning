import type { FamilyPlanVM } from "./types";

/**
 * Maps the billing-entitlements plan catalog into view-models the pricing UI
 * consumes. Prices are read from the catalog, never hard-coded in components.
 * Source: packages/billing-entitlements/src/plans.ts
 */
import { FAMILY_PLANS } from "@aivo/billing-entitlements";

const APP_HOST = process.env.NEXT_PUBLIC_APP_URL ?? "https://app.aivolearning.com";

export function getFamilyPlanVMs(interval: "monthly" | "annual"): FamilyPlanVM[] {
  return (["free", "pro", "premium"] as const).map((id) => {
    const p = FAMILY_PLANS[id];
    const cents = interval === "annual" && p.annualAmountCents ? p.annualAmountCents : p.amountCents;
    return {
      id,
      name: p.displayName,
      displayPrice: cents === 0 ? "$0" : `$${(cents / 100).toFixed(2)}`,
      amountCents: p.amountCents,
      annualAmountCents: p.annualAmountCents ?? null,
      unitKey: interval === "annual" ? "perUnitYear" : "perUnitMonth",
      featured: id === "pro",
      trialDays: p.trialDays ?? 0,
      requiresCardForTrial: false,
      pointsKey: id,
      signupHref: `${APP_HOST}/signup?plan=${id}`,
    };
  });
}
