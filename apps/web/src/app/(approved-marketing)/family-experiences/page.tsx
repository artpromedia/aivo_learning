import * as React from "react";
import type { Metadata } from "next";
import { localizedAlternates, marketingOpenGraph } from "@/lib/seo";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import ApprovedFamilySite from "@/components/marketing/approved-family/ApprovedMarketingPage";
import { approvedFamilyRoutes } from "@/components/marketing/approved-family/routes";

const PATH = "/family-experiences";

export async function generateMetadata(): Promise<Metadata> {
  const title = "Family experiences — Aivo Learning";
  const description =
    "Illustrative pilot records and accounts from participating parents about how Aivo supports neurodiverse Pre-K–12 learners at home.";
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
  };
}

export default function FamilyExperiencesPage() {
  return (
    <>
      <MarketingPageView route={PATH} />
      <ApprovedFamilySite page="family-stories" routes={approvedFamilyRoutes()} />
    </>
  );
}
