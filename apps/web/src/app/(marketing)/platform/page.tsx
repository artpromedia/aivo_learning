import Platform from "@/components/gate3/Platform";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("platform", "/platform");

export default async function PlatformOverviewPage() {
  const locale = await getLocale();
  if (locale === "en") return <><GtmStructuredData ns="platform" path="/platform" /><Platform path="/platform" locale={locale} /></>;
  return <InnerPage ns="platform" path="/platform" audience="platform" />;
}
