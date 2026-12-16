import { localePath } from "@/i18n/config";
import { PublicSite } from "@/components/public-site/PublicSite";
import ParentAccounts from "@/components/gate3/ParentAccounts";
import Shell from "@/components/gate3/Shell";
import Pilot from "@/components/gate3/Pilot";
import { getLocale } from "next-intl/server";
import * as React from "react";
import type { Metadata } from "next";
import { localizedAlternates, marketingOpenGraph } from "@/lib/seo";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { Experiences, experiencesMetadata } from "@/components/public-site/Experiences";

const PATH = "/family-experiences";

export async function generateMetadata(): Promise<Metadata> {
  const locale = oneProductPublicSiteEnabled() ? await getLocale() : null;
  const { title, description } = locale
    ? experiencesMetadata(locale)
    : {
        title: "Family experiences — Aivo Learning",
        description: "Explore the 12-week pilot with 47 learners, group averages and six modeled examples.",
      };
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: locale ? localePath(locale, PATH) : PATH }),
  };
}

export default async function FamilyExperiencesPage() {
  return (
    <>
      <MarketingPageView route={PATH} />
      {oneProductPublicSiteEnabled()
        ? <PublicSite><Experiences locale={await getLocale()} /></PublicSite>
        : <Shell><Pilot locale={await getLocale()} /><ParentAccounts /></Shell>}
    </>
  );
}
