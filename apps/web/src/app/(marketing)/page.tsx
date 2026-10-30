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
import { AudienceSection } from "@/components/marketing/home/AudienceSection";
import { ProfileToLessonExample } from "@/components/marketing/home/ProfileToLessonExample";
import { OngoingValueSection } from "@/components/marketing/home/OngoingValueSection";
import { ContinuitySection } from "@/components/marketing/home/ContinuitySection";
import { ShopBandSection } from "@/components/marketing/home/ShopBandSection";
import { ChoosePathSection } from "@/components/marketing/home/ChoosePathSection";
import { FaqTrustSection } from "@/components/marketing/home/FaqTrustSection";
import { FinalCtaSection } from "@/components/marketing/home/FinalCtaSection";
import { HomepageAppDownload } from "@/components/marketing/app-download/HomepageAppDownload";
import { MarketingPageView } from "@/components/marketing/MarketingPageView";

/**
 * Marketing homepage — the eight-band composition of D01 §1 "Homepage".
 *
 * Every band answers one of a new parent's questions, in order (what do I get
 * free · what will my child do · what will the result tell me · how does
 * tomorrow's learning change · what is the learning device), with schools and
 * partners routed out rather than competing in the hero:
 *
 *   1. hero                 `home-band-hero`             HeroSection
 *   2. free assessment      `home-band-free-assessment`  FreeAssessmentExplained
 *      (audience router     `home-audience-router`       AudienceSection — the ONE
 *       "who is this for" band; it links out and is not a content band)
 *   3. one labeled example  `home-band-example`          ProfileToLessonExample
 *   4. ongoing value        `home-band-ongoing`          OngoingValueSection
 *   5. school/home continuity `home-band-continuity`     ContinuitySection
 *   6. AIVO Shop            `home-band-shop`             ShopBandSection
 *   7. plans                `home-band-plans`            ChoosePathSection
 *   8. FAQ / trust          `home-band-faq-trust`        FaqTrustSection
 *   close                                                FinalCtaSection
 *
 * Retired, not moved: FirstOutcomeSection ("visible progress in the first
 * week" / "by Friday"), WedgeSection (the "wedge" story lives on /platform),
 * FamilyContextCards (folded into band 2 as one sentence). The AIVO Shop band
 * introduces the device without moving it into the hero.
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
      <FreeAssessmentExplained />
      <AudienceSection />
      <ProfileToLessonExample />
      <OngoingValueSection />
      <ContinuitySection />
      <ShopBandSection />
      <ChoosePathSection />
      <FaqTrustSection />
      <FinalCtaSection appDownload={<HomepageAppDownload />} />
    </>
  );
}
