import Platform from "@/components/gate3/Platform";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

import { PlatformOverview, platformMetadata } from "@/components/public-site/Platform";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";

export async function generateMetadata(): Promise<Metadata> {
  return oneProductPublicSiteEnabled() ? platformMetadata(await getLocale()) : gtmMetadata("platform", "/platform");
}

export default async function PlatformOverviewPage() {
  const locale = await getLocale();
  if (oneProductPublicSiteEnabled()) return <PlatformOverview locale={locale} />;
  if (locale === "en") return <><GtmStructuredData ns="platform" path="/platform" /><Platform path="/platform" locale={locale} /></>;
  return <InnerPage ns="platform" path="/platform" audience="platform" />;
}
