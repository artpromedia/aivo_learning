import * as React from "react";
import type { Metadata } from "next";
import { localizedAlternates, marketingOpenGraph } from "@/lib/seo";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import ApprovedFamilySite from "@/components/marketing/approved-family/ApprovedMarketingPage";
import { approvedFamilyRoutes } from "@/components/marketing/approved-family/routes";

const PATH = "/educators";

export async function generateMetadata(): Promise<Metadata> {
  const title = "For educators — Aivo Learning";
  const description =
    "See how a learner approaches the work. Join a family’s support team or discuss a school pilot with Aivo Learning.";
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
  };
}

export default function EducatorsPage() {
  return (
    <>
      <MarketingPageView route={PATH} />
      <ApprovedFamilySite page="educators" routes={approvedFamilyRoutes()} />
    </>
  );
}
