import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { ogLocale } from "@/i18n/config";
import { JsonLd } from "@/components/marketing/JsonLd";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema,
  softwareApplicationSchema, localizedAlternates,
} from "@/lib/seo";
import { HeroSection } from "@/components/marketing/home/HeroSection";
import { FreeAssessmentExplained } from "@/components/marketing/home/FreeAssessmentExplained";
import { ChoosePathSection } from "@/components/marketing/home/ChoosePathSection";
import { PriceTeaserSection } from "@/components/marketing/home/PriceTeaserSection";
import { EvidenceTrustSection } from "@/components/marketing/home/EvidenceTrustSection";
import { FinalCtaSection } from "@/components/marketing/home/FinalCtaSection";
import { HomepageAppDownload } from "@/components/marketing/app-download/HomepageAppDownload";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";

/** Homepage: hero, assessment, price teaser, proof, audience paths, final CTA. */

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.home.meta");
  const locale = await getLocale();
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates("/"),
    openGraph: {
      type: "website",
      locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US",
      url: SITE_URL,
      siteName: SITE_NAME,
      title,
      description,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function HomePage() {
  const t = await getTranslations("marketing.home.meta");

  const graph = [
    organizationSchema(),
    websiteSchema(),
    softwareApplicationSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/#webpage`,
      url: SITE_URL,
      name: t("title"),
      description: t("description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/assets/aivo-logo-purple.png"),
    },
  ];

  return (
    <>
      <JsonLd graph={graph} />
      <MarketingPageView route="/" />
      <HeroSection />
      <FreeAssessmentExplained />
      <PriceTeaserSection />
      <EvidenceTrustSection />
      <ChoosePathSection />
      <FinalCtaSection appDownload={<HomepageAppDownload />} />
    </>
  );
}
