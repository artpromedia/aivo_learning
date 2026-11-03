import * as React from "react";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { appHostUrl } from "@/lib/marketing-links";
import { PRODUCT_TOUR_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { SyntheticBadge } from "../primitives/StatusChip";
import { ProductTour, type TourFreePlanFacts } from "./ProductTour";

/**
 * Server half of the product tour: binds the Free step's figures from the
 * family-pricing view model and slots the async SyntheticBadge into the
 * client island. Degraded (or any missing fact) ⇒ null ⇒ the island renders
 * copy and the safe CTA with no figures.
 */
export function tourFreePlanFacts(vm: FamilyPricingViewModel): TourFreePlanFacts | null {
  if (vm.degraded) return null;
  const free = vm.plans.find((plan) => plan.id === "free");
  if (!free || free.weeklyMinutes === null) return null;
  return {
    name: free.name,
    price: free.displayPrice,
    tutors: free.includedTutorCount,
    minutes: free.weeklyMinutes,
  };
}

export async function ProductTourSection({ vm }: { vm: FamilyPricingViewModel }) {
  return (
    <div className={PRODUCT_TOUR_OVERRIDES}>
      <ProductTour
        freePlan={tourFreePlanFacts(vm)}
        signupHref={appHostUrl("/signup?plan=free")}
        pricingHref="/families/pricing"
        synthetic={<SyntheticBadge />}
      />
    </div>
  );
}
