import Platform from "@/components/gate3/Platform";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";
import { ProductTourSection } from "@/components/marketing/tour/ProductTourSection";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import { previewMetadata, renderPreview } from "@/components/public-site/PreviewPage";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";

const PATH = "/platform/tour";

export const generateMetadata = (): Promise<Metadata> =>
  oneProductPublicSiteEnabled() ? previewMetadata(PATH) : gtmMetadata("tour", PATH);

/**
 * Product tour — a labeled synthetic walkthrough (D02): Free-plan start →
 * inputs → profile with provenance → reason → adapted lesson through the real
 * lesson-shell renderer → session summary → what may change next. The Free
 * figures bind from the family-pricing view model; the learner is invented
 * and the lesson payload carries no answer key (A06).
 */
export default async function TourPage() {
  const vm = await getFamilyPricingViewModel();
  const locale = await getLocale();
  if (oneProductPublicSiteEnabled()) return renderPreview(PATH, locale, vm);
  if (locale === "en") return <><GtmStructuredData ns="tour" path={PATH} /><Platform path="/platform/tour" locale={locale} /><ProductTourSection vm={vm} /></>;
  return (
    <InnerPage ns="tour" path={PATH} audience="platform">
      <ProductTourSection vm={vm} />
    </InnerPage>
  );
}
