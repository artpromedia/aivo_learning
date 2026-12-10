import ParentAccounts from "@/components/gate3/ParentAccounts";
import Shell from "@/components/gate3/Shell";
import Pilot from "@/components/gate3/Pilot";
import { getLocale } from "next-intl/server";
import * as React from "react";
import type { Metadata } from "next";
import { localizedAlternates, marketingOpenGraph } from "@/lib/seo";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";

const PATH = "/family-experiences";

export async function generateMetadata(): Promise<Metadata> {
  const title = "Family experiences — Aivo Learning";
  const description =
    "Explore the 12-week pilot with 47 learners, group averages and six modeled examples.";
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
  };
}

export default async function FamilyExperiencesPage() {
  return (
    <>
      <MarketingPageView route={PATH} />
      <Shell><Pilot locale={await getLocale()} /><ParentAccounts /></Shell>
    </>
  );
}
