import * as React from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import ApprovedFamilySite from "@/components/marketing/approved-family/ApprovedFamilySite";
import { approvedFamilyRoutes } from "@/components/marketing/approved-family/routes";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import {
  SITE_URL,
  abs,
  organizationSchema,
  websiteSchema,
  softwareApplicationSchema,
  breadcrumbSchema,
  faqSchema,
  familyPlanSoftwareOffers,
  localizedAlternates,
  marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/pricing";

const APPROVED_PRICING_FAQ = [
  {
    q: "What is included in Aivo Free?",
    a: "Aivo Free includes the Discovery assessment, 60 minutes of regular learning each week after Discovery, and 2 parent accounts for one learner.",
  },
  {
    q: "How do Pro and Premium compare?",
    a: "Aivo Pro ($119/month) includes 2 parents, 1 caregiver, 2 hours of Homework Helper each month, and 1 monthly parent IEP progress report. Aivo Premium ($149.99/month) includes 2 parents, up to 3 caregivers, 1 therapist, 1 optional teacher, unlimited Homework Helper, and weekly parent IEP progress reports.",
  },
];

export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ for?: string }>;
}): Promise<Metadata> {
  const t = await getTranslations("marketing.pricing.meta");
  const audienceText = await getTranslations("marketing.pricing.audienceSplit");
  const query = await searchParams;
  const audience = query?.for === "schools" ? "schools" : "families";
  const title = audienceText(audience === "schools" ? "schoolsTitle" : "familyTitle");
  const description =
    audience === "schools"
      ? audienceText("schoolsSubtitle")
      : "Start with Aivo Free to assess your child and try weekly learning. Compare Free, Pro ($119/month), and Premium ($149.99/month) family plans.";
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams?: Promise<{ for?: string }>;
}) {
  const t = await getTranslations("marketing.pricing");
  const tc = await getTranslations("marketing.common");
  const query = await searchParams;
  const audience = query?.for === "schools" ? "schools" : "families";
  const vm = await getFamilyPricingViewModel();
  const routes = approvedFamilyRoutes();

  const graph = [
    organizationSchema(),
    websiteSchema(),
    softwareApplicationSchema({
      offers: audience === "families" ? familyPlanSoftwareOffers(vm, PATH) ?? undefined : undefined,
    }),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: audience === "schools" ? "School and district pricing — Aivo Learning" : "Family pricing — Aivo Learning",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/family-editorial/logo.png"),
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
    ...(audience === "families" && !vm.degraded ? [faqSchema(APPROVED_PRICING_FAQ)] : []),
  ];

  return (
    <>
      <JsonLd graph={graph} />
      <MarketingPageView route={PATH} />
      <ApprovedFamilySite page={audience === "schools" ? "educators" : "pricing"} routes={routes} />
    </>
  );
}
