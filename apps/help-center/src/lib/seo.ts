/**
 * SEO / structured-data helpers for the help center. Canonical and OpenGraph
 * URLs resolve against SITE_URL (help.aivolearning.com in production).
 */
import { getLocale } from "next-intl/server";
import { locales, defaultLocale, hreflang, localePath, ogLocale } from "@/i18n/config";
import { SITE_URL, SITE_NAME, ORG_NAME, LEGAL_NAME, abs } from "./site";

export { SITE_URL, SITE_NAME, abs };

/** Locale-aware canonical + hreflang alternates for a logical path. */
export async function localizedAlternates(path: string): Promise<{ canonical: string; languages: Record<string, string> }> {
  const current = await getLocale();
  const languages: Record<string, string> = {};
  for (const l of locales) languages[hreflang[l]] = `${SITE_URL}${localePath(l, path)}`;
  languages["x-default"] = `${SITE_URL}${localePath(defaultLocale, path)}`;
  return { canonical: `${SITE_URL}${localePath(current, path)}`, languages };
}

export async function helpOpenGraph(opts: { title: string; description: string; path: string; type?: "website" | "article" }) {
  const locale = await getLocale();
  return {
    type: opts.type ?? "website",
    locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US",
    url: `${SITE_URL}${opts.path}`,
    siteName: SITE_NAME,
    title: opts.title,
    description: opts.description,
    images: [{ url: "/assets/aivo-logo-purple.png", width: 1200, height: 630, alt: SITE_NAME }],
  };
}

export function organizationSchema() {
  return {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: ORG_NAME,
    legalName: LEGAL_NAME,
    url: SITE_URL,
    logo: abs("/assets/aivo-logo-purple.png"),
    description:
      "AIVO Learning is an adaptive AI learning platform built for neurodiverse K–12 learners, with a personalized Virtual Brain and 14 AI tutors.",
  };
}

export function websiteSchema() {
  return {
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: SITE_NAME,
    publisher: { "@id": `${SITE_URL}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: abs(it.path),
    })),
  };
}

/** FAQPage — only emit for questions that are visibly present on the page. */
export function faqSchema(items: { q: string; a: string }[]) {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((it) => ({
      "@type": "Question",
      name: it.q,
      acceptedAnswer: { "@type": "Answer", text: it.a },
    })),
  };
}

/** TechArticle node for a help article. */
export function techArticleSchema(opts: {
  title: string;
  description: string;
  path: string;
  datePublished?: string;
  dateModified?: string;
  section?: string;
}) {
  return {
    "@type": "TechArticle",
    headline: opts.title,
    description: opts.description,
    url: abs(opts.path),
    ...(opts.datePublished ? { datePublished: opts.datePublished } : {}),
    ...(opts.dateModified ? { dateModified: opts.dateModified } : {}),
    ...(opts.section ? { articleSection: opts.section } : {}),
    inLanguage: "en",
    isAccessibleForFree: true,
    publisher: { "@id": `${SITE_URL}/#organization` },
    author: { "@id": `${SITE_URL}/#organization` },
  };
}

export function itemListSchema(name: string, items: { name: string; path: string; description?: string }[]) {
  return {
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      url: abs(it.path),
      ...(it.description ? { description: it.description } : {}),
    })),
  };
}
