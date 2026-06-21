import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { ogLocale } from "@/i18n/config";
import {
  BrainCircuit, GraduationCap, HeartHandshake, LineChart, Target, Users, Ban, Lock, Smile,
  SlidersHorizontal, Building2, ClipboardList, LifeBuoy, ShieldCheck, KeyRound, Accessibility, Database,
} from "lucide-react";
import { JsonLd } from "./JsonLd";
import { SolutionLayout, type SolutionContent } from "./SolutionLayout";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema, softwareApplicationSchema,
  breadcrumbSchema, faqSchema, serviceSchema, localizedAlternates,
} from "@/lib/seo";

export type AudienceNs = "families" | "schools" | "districts" | "specialEducation" | "iepIntegration";

type Icon = React.ComponentType<{ className?: string }>;
const ICONS: Record<AudienceNs, { features: Icon[]; band: Icon[] }> = {
  families: { features: [BrainCircuit, GraduationCap, HeartHandshake, LineChart, Target, Users], band: [Ban, Lock, Smile, SlidersHorizontal] },
  schools: { features: [Building2, ClipboardList, Users, LineChart, HeartHandshake, LifeBuoy], band: [ShieldCheck, Lock, KeyRound, Accessibility, Database, BrainCircuit] },
  districts: { features: [Building2, KeyRound, LineChart, ShieldCheck, LifeBuoy, HeartHandshake], band: [ShieldCheck, Lock, KeyRound, Accessibility, Database, BrainCircuit] },
  specialEducation: { features: [BrainCircuit, Target, Smile, SlidersHorizontal, LineChart, Users], band: [Accessibility, SlidersHorizontal, Smile, Lock] },
  iepIntegration: { features: [Target, LineChart, ClipboardList, Users, Accessibility, Lock], band: [Target, LineChart, ClipboardList, Lock] },
};
const AUDIENCE_LABEL: Record<AudienceNs, string> = {
  families: "Parents and caregivers",
  schools: "Schools and school districts",
  districts: "School districts",
  specialEducation: "Special education teams",
  iepIntegration: "IEP teams and case managers",
};

/** Shared generateMetadata for the audience pages. */
export async function audienceMetadata(ns: AudienceNs, path: string): Promise<Metadata> {
  const t = await getTranslations(`marketing.${ns}.meta`);
  const locale = await getLocale();
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates(path),
    openGraph: { type: "website", locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US", url: `${SITE_URL}${path}`, siteName: SITE_NAME, title, description, images: [{ url: "/assets/aivo-logo-purple.png", width: 1200, height: 630, alt: SITE_NAME }] },
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
  };
}

/** For Families / Schools / Districts / Special Education / IEP Integration — driven by marketing.<ns>. */
export async function AudiencePage({ ns, path }: { ns: AudienceNs; path: string }) {
  const t = await getTranslations(`marketing.${ns}`);
  const tc = await getTranslations("marketing.common");
  const content: SolutionContent = {
    breadcrumb: t("breadcrumb"),
    hero: t.raw("hero") as SolutionContent["hero"],
    answer: t.raw("answer") as SolutionContent["answer"],
    features: t.raw("features") as SolutionContent["features"],
    band: t.raw("band") as SolutionContent["band"],
    faq: t.raw("faq") as SolutionContent["faq"],
    cta: t.raw("cta") as SolutionContent["cta"],
  };
  const icons = ICONS[ns];

  const graph = [
    organizationSchema(), websiteSchema(), softwareApplicationSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}${path}#webpage`,
      url: `${SITE_URL}${path}`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/assets/aivo-logo-purple.png"),
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: content.breadcrumb, path }]),
    serviceSchema({ name: `AIVO ${content.breadcrumb}`, description: t("meta.description"), path, audience: AUDIENCE_LABEL[ns] }),
    faqSchema(content.faq.items),
  ];

  return (
    <>
      <JsonLd graph={graph} />
      <SolutionLayout content={content} featureIcons={icons.features} bandIcons={icons.band} defaultPanelTitle={tc("whyFamiliesSchools")} />
    </>
  );
}
