import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";
import { ProductTourSection } from "@/components/marketing/tour/ProductTourSection";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";

const PATH = "/platform/tour";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("tour", PATH);

/**
 * Product tour — a labeled synthetic walkthrough (D02): Free-plan start →
 * inputs → profile with provenance → reason → adapted lesson through the real
 * lesson-shell renderer → session summary → what may change next. The Free
 * figures bind from the family-pricing view model; the learner is invented
 * and the lesson payload carries no answer key (A06).
 */
export default async function TourPage() {
  const vm = await getFamilyPricingViewModel();
  return (
    <InnerPage ns="tour" path={PATH} audience="platform">
      <ProductTourSection vm={vm} />
    </InnerPage>
  );
}
