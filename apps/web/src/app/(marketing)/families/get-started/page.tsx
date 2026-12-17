import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { FamilyEntry } from "@/components/public-site/FamilyEntry";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { GetStartedJourney } from "@/components/marketing/get-started/GetStartedJourney";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";

const PATH = "/families/get-started";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("getStarted", PATH);

/**
 * Signup handoff — auth lives ONLY on the app host (design contract 02/D3).
 * This page states the journey (account → child → plan → assessment → review
 * → adapted learning) and hands off with absolute links; it never renders
 * form fields of its own. Plan figures come from the shared family-pricing
 * view model, the only source permitted to print them.
 */
export default async function GetStartedPage() {
  const vm = await getFamilyPricingViewModel();
  if (oneProductPublicSiteEnabled()) return <FamilyEntry page="getStarted" path={PATH} vm={vm} />;
  return (
    <MarketingSurface variant="journey">
    <GtmSubPage ns="getStarted" path={PATH} audience="family">
      <MarketingPageView route={PATH} />
      <GetStartedJourney vm={vm} />
    </GtmSubPage>
    </MarketingSurface>
  );
}
