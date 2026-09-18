import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { ogLocale } from "@/i18n/config";
import { JsonLd } from "@/components/marketing/JsonLd";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema,
  softwareApplicationSchema, localizedAlternates,
} from "@/lib/seo";
import { HeroSection } from "@/components/marketing/home/HeroSection";
import { FreeAssessmentIncludes } from "@/components/marketing/home/FreeAssessmentIncludes";
import { AssessmentSteps } from "@/components/marketing/home/AssessmentSteps";
import { ProfileToLessonExample } from "@/components/marketing/home/ProfileToLessonExample";
import { AudienceSection } from "@/components/marketing/home/AudienceSection";
import { FirstOutcomeSection } from "@/components/marketing/home/FirstOutcomeSection";
import { DifferenceSection } from "@/components/marketing/home/DifferenceSection";
import { WedgeSection } from "@/components/marketing/home/WedgeSection";
import { FamilyContextCards } from "@/components/marketing/home/FamilyContextCards";
import { EvidenceTrustSection } from "@/components/marketing/home/EvidenceTrustSection";
import { ChoosePathSection } from "@/components/marketing/home/ChoosePathSection";
import { AssessmentFAQ } from "@/components/marketing/home/AssessmentFAQ";
import { FinalCtaSection } from "@/components/marketing/home/FinalCtaSection";
import { HomepageAppDownload } from "@/components/marketing/app-download/HomepageAppDownload";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";

/**
 * Marketing homepage.
 *
 * The GTM positioning sequence (category → audience → first value →
 * differentiation → wedge-to-platform → evidence and trust → commercial paths
 * → close) is preserved, with the free-assessment story (D1: what parents
 * receive → how it works → a labeled example → family contexts → FAQ) woven in
 * so the specific free offer is explained end-to-end. Reordering still needs a
 * positioning decision.
 *
 * Server component. Only three islands ship JS (audience selection, the header
 * CTAs, and the final CTA band), so the page is fast and the hero is static.
 */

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
      images: [{ url: "/assets/aivo-logo-purple.png", width: 1200, height: 630, alt: SITE_NAME }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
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
      <FreeAssessmentIncludes />
      <AssessmentSteps />
      <AudienceSection />
      <FirstOutcomeSection />
      <ProfileToLessonExample />
      <DifferenceSection />
      <WedgeSection />
      <FamilyContextCards />
      <EvidenceTrustSection />
      <ChoosePathSection />
      <AssessmentFAQ />
      <FinalCtaSection appDownload={<HomepageAppDownload />} />
    </>
  );
}
