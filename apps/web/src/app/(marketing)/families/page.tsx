import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { FamiliesOverview, familyLocale, familyMetadata } from "@/components/public-site/Families";
import Family from "@/components/gate3/Family";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  oneProductPublicSiteEnabled() ? familyMetadata("/families") : gtmMetadata("families", "/families");

export default async function FamiliesHubPage() {
  if (oneProductPublicSiteEnabled()) return <FamiliesOverview locale={familyLocale(await getLocale())} />;
  return <><GtmStructuredData ns="families" path="/families" /><Family path="/families" locale={await getLocale()} /></>;
}
