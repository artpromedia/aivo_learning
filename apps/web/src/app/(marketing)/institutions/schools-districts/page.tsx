import { SchoolPage, schoolMetadata } from "@/components/public-site/Schools";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import Institutions from "@/components/gate3/Institutions";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";
import { DistrictRolesAside } from "@/components/marketing/gtm/DistrictRolesAside";
import { DistrictEngagementPath } from "@/components/marketing/gtm/DistrictEngagementPath";

export const generateMetadata = (): Promise<Metadata> =>
  oneProductPublicSiteEnabled() ? schoolMetadata("schools") : gtmMetadata("schoolsDistricts", "/institutions/schools-districts");

export default async function SchoolsDistrictsPage() {
  const locale = await getLocale();
  if (oneProductPublicSiteEnabled()) return <SchoolPage page="schools" locale={locale} />;
  if (locale === "en") return <><GtmStructuredData ns="schoolsDistricts" path="/institutions/schools-districts" /><Institutions path="/institutions/schools-districts" locale={locale} /></>;
  return (
    <InnerPage
      ns="schoolsDistricts"
      path="/institutions/schools-districts"
      audience="institution"
      tone="editorial"
      glow="cyan"
      heroAside={<DistrictRolesAside />}
      afterSections={<DistrictEngagementPath />}
    />
  );
}
