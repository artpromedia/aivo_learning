import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { FamiliesPricing, familyLocale, familyMetadata } from "@/components/public-site/Families";
import Family from "@/components/gate3/Family";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { FamilyPricingExperience } from "@/components/marketing/pricing/FamilyPricingExperience";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";

const PATH = "/families/pricing";

export const generateMetadata = (): Promise<Metadata> =>
  oneProductPublicSiteEnabled() ? familyMetadata(PATH) : gtmMetadata("familyPricing", PATH);

/**
 * Family pricing — the canonical family-pricing route.
 *
 * Renders the ONE shared FamilyPricingExperience from the ONE shared
 * FamilyPricingViewModel (canonical PLAN_CATALOG + the served household
 * discount policy + approval flags). /pricing composes the same component
 * for its family portion, so the two routes cannot drift: plan prices, trial
 * terms, annual availability, the savings ladder, the estimator and the
 * AIVO Focus add-on all come from the same adapter. No sibling-offer or flat
 * "Family plan" card exists — the household discount is served billing
 * policy, never a promotion.
 */
export default async function FamilyPricingPage() {
  const vm = await getFamilyPricingViewModel();
  if (oneProductPublicSiteEnabled()) {
    const locale = familyLocale(await getLocale());
    return (
      <FamiliesPricing locale={locale} vm={vm}>
        <FamilyPricingExperience vm={vm} retryHref={PATH} publicLocale={locale} />
      </FamiliesPricing>
    );
  }
  return (
    <>
      <GtmStructuredData ns="familyPricing" path={PATH} />
      <Family path={PATH} locale={await getLocale()}>
        <FamilyPricingExperience vm={vm} retryHref={PATH} appearance="approved" />
      </Family>
    </>
  );
}
