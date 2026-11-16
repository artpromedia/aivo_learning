import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { FamilyStartAside } from "@/components/marketing/gtm/FamilyStartAside";
import { FamilyStartAnswers } from "@/components/marketing/gtm/FamilyStartAnswers";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("iepNeurodiverse", "/families/iep-support");

export default function IepSupportFamiliesPage() {
  return (
    <MarketingSurface variant="journey">
    <GtmSubPage
      ns="iepNeurodiverse"
      path="/families/iep-support"
      audience="family"
      tone="editorial"
      heroAside={<FamilyStartAside />}
    >
      <FamilyStartAnswers />
    </GtmSubPage>
    </MarketingSurface>
  );
}
