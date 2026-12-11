import Institutions from "@/components/gate3/Institutions";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("specialEducation", "/institutions/special-education");

export default async function SpecialEducationMtssPage() {
  const locale = await getLocale();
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
