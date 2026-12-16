import { SchoolPage, schoolMetadata } from "@/components/public-site/Schools";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import Institutions from "@/components/gate3/Institutions";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  oneProductPublicSiteEnabled() ? schoolMetadata("special") : gtmMetadata("specialEducation", "/institutions/special-education");

export default async function SpecialEducationMtssPage() {
  const locale = await getLocale();
  if (oneProductPublicSiteEnabled()) return <SchoolPage page="special" locale={locale} />;
  if (locale === "en") return <><GtmStructuredData ns="specialEducation" path="/institutions/special-education" /><Institutions path="/institutions/special-education" locale={locale} /></>;
  return (
    <InnerPage
      ns="specialEducation"
      path="/institutions/special-education"
      audience="institution"
      surface="dark"
      glow="cyan"
    />
  );
}
