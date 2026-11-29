import * as React from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/marketing/JsonLd";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";
import ApprovedFamilySite from "@/components/marketing/approved-family/ApprovedMarketingPage";
import { approvedFamilyRoutes } from "@/components/marketing/approved-family/routes";
import { FamilyPricingExperience } from "@/components/marketing/pricing/FamilyPricingExperience";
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
    q: "Can a teacher join my child's team?",
    a: "Care-team invitations depend on the plan. See the included seats in the plan details above.",
  },
  {
    q: "Is Homework Helper available?",
    a: "When the test window is open, eligible accounts with guardian consent can type a homework question. Check availability in the app. Photo and PDF reading is unavailable.",
  },
  {
    q: "What is in an IEP progress report?",
    a: "Parent IEP reports bring together practice observations and recommendations. Availability and cadence depend on the plan.",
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
      : "Compare Aivo family plans and choose the support your child needs.";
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
      <ApprovedFamilySite
        page={audience === "schools" ? "educators" : "pricing"}
        routes={routes}
        pricingContent={audience === "families" ? (
          <>
            <FamilyPricingExperience vm={vm} retryHref={PATH} appearance="approved" />
            {!vm.degraded && (
              <section className="section bgsage">
                <div className="wrap">
                  <h2>Questions families ask</h2>
                  {APPROVED_PRICING_FAQ.map(({ q, a }) => (
                    <details key={q}><summary>{q}</summary><p>{a}</p></details>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : undefined}
      />
    </>
  );
}
