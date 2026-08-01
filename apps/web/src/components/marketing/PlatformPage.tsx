import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { ogLocale } from "@/i18n/config";
import {
  BrainCircuit, GraduationCap, Eye, Target, LineChart, ShieldCheck, ClipboardList,
  SlidersHorizontal, RefreshCw, Lock, Database, Ban, Layers, Accessibility, HeartHandshake, Users, Smile,
  TabletSmartphone, Timer,
} from "lucide-react";
import { JsonLd } from "./JsonLd";
import { SolutionLayout, type SolutionContent } from "./SolutionLayout";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema, softwareApplicationSchema,
  breadcrumbSchema, faqSchema, localizedAlternates,
} from "@/lib/seo";

export type PlatformNs = "features" | "virtualBrain" | "functioningLevels" | "focus";

type Icon = React.ComponentType<{ className?: string }>;
const ICONS: Record<PlatformNs, { features: Icon[]; band: Icon[] }> = {
  features: { features: [BrainCircuit, GraduationCap, Eye, Target, LineChart, ShieldCheck], band: [ShieldCheck, Lock, Accessibility, Ban] },
  virtualBrain: { features: [ClipboardList, BrainCircuit, SlidersHorizontal, RefreshCw, Lock, LineChart], band: [Lock, ShieldCheck, Ban, Database] },
  functioningLevels: { features: [Layers, SlidersHorizontal, Accessibility, HeartHandshake, LineChart, Users], band: [Accessibility, SlidersHorizontal, Smile, Lock] },
  // AIVO Focus add-on feature page (marketing.focus).
  focus: { features: [Target, ShieldCheck, TabletSmartphone, Timer, HeartHandshake, SlidersHorizontal], band: [Smile, Eye, Accessibility, Lock] },
};

/** Shared generateMetadata for the platform pages. */
export async function platformMetadata(ns: PlatformNs, path: string): Promise<Metadata> {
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

/** Platform pages (Features / Virtual Brain / Functioning Levels) — driven by marketing.<ns>. */
export async function PlatformPage({ ns, path }: { ns: PlatformNs; path: string }) {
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
    faqSchema(content.faq.items),
  ];

  return (
    <>
      <JsonLd graph={graph} />
      <SolutionLayout content={content} featureIcons={icons.features} bandIcons={icons.band} defaultPanelTitle={tc("whyTeams")} />
    </>
  );
}
