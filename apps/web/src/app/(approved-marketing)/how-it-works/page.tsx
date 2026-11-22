import * as React from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import ApprovedFamilySite from "@/components/marketing/approved-family/ApprovedMarketingPage";
import { approvedFamilyRoutes } from "@/components/marketing/approved-family/routes";
import {
  SITE_URL,
  abs,
  organizationSchema,
  websiteSchema,
  softwareApplicationSchema,
  localizedAlternates,
  marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/how-it-works";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.how.meta");
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function HowItWorksPage() {
  const t = await getTranslations("marketing.how.meta");
  const graph = [
    organizationSchema(),
    websiteSchema(),
    softwareApplicationSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: t("title"),
      description: t("description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/family-editorial/logo.png"),
    },
  ];

  return (
    <>
      <JsonLd graph={graph} />
      <MarketingPageView route={PATH} />
      <ApprovedFamilySite page="how-it-works" routes={approvedFamilyRoutes()} />
    </>
  );
}
