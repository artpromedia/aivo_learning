/**
 * Centralized SEO / GEO helpers.
 *
 * SITE_URL is used as the metadataBase so canonical, OpenGraph, and JSON-LD
 * URLs resolve to absolute addresses. aivolearning.com (apex, no www) is the
 * one canonical public host; www permanently redirects to it (middleware.ts).
 *
 * Override via NEXT_PUBLIC_WEB_SITE_URL. The web app deliberately does NOT
 * read the shared NEXT_PUBLIC_SITE_URL variable: that name is owned by the
 * help center (help.aivolearning.com) in the environment templates, and
 * inheriting it here would point every canonical, hreflang, OG URL, sitemap,
 * and JSON-LD @id at the wrong host.
 */
import { getLocale } from "next-intl/server";
import { locales, defaultLocale, hreflang, localePath, ogLocale } from "@/i18n/config";

export const SITE_URL = (process.env.NEXT_PUBLIC_WEB_SITE_URL ?? "https://aivolearning.com").replace(/\/$/, "");
export const SITE_NAME = "AIVO Learning";
export const LEGAL_NAME = "Aivo AI Learning Technologies Inc.";

/** Absolute URL for a site-relative path. */
export const abs = (path: string) => (path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`);

/**
 * Locale-aware canonical + hreflang alternates for a logical, locale-agnostic path.
 * `canonical` points at the current locale's own URL; `languages` lists every shipped
 * locale (default served unprefixed) plus an `x-default` pointing at the default locale.
 * Spread into a page's `alternates` inside generateMetadata.
 */
export async function localizedAlternates(path: string): Promise<{ canonical: string; languages: Record<string, string> }> {
  const current = await getLocale();
  const languages: Record<string, string> = {};
  for (const l of locales) languages[hreflang[l]] = `${SITE_URL}${localePath(l, path)}`;
  languages["x-default"] = `${SITE_URL}${localePath(defaultLocale, path)}`;
  return { canonical: `${SITE_URL}${localePath(current, path)}`, languages };
}

/**
 * Shared OpenGraph block for marketing pages — injects the current locale's `og:locale`
 * (which a page-level `openGraph` would otherwise drop, since Next replaces rather than
 * merges it). Spread the result to add page-specific fields (e.g. article authors).
 */
export async function marketingOpenGraph(opts: { title: string; description: string; path: string; type?: "website" | "article" }) {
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

/** schema.org Organization node (stable @id so other nodes can reference it). */
export function organizationSchema() {
  return {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    legalName: LEGAL_NAME,
    url: SITE_URL,
    logo: abs("/assets/aivo-logo-purple.png"),
    description:
      "AIVO Learning is an adaptive AI learning platform built for neurodiverse K–12 learners, with a personalized Virtual Brain, 14 AI tutors, and IEP-aligned progress.",
  };
}

/** schema.org WebSite node. */
export function websiteSchema() {
  return {
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: SITE_NAME,
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

/** schema.org SoftwareApplication node describing the product. */
export function softwareApplicationSchema() {
  return {
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web, iOS, Android",
    description:
      "Adaptive AI learning for neurodiverse K–12 learners: a personalized Virtual Brain, 14 AI tutors, and IEP-aligned progress for families, teachers, and districts.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Families can start free with no credit card.",
    },
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

/** Build a BreadcrumbList from ordered [name, path] pairs. */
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

/** Build a FAQPage from question/answer pairs. */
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

/** Build an ItemList (e.g. the tutor directory) from ordered links. */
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

/** Build a Course node for an educational offering (used per AI tutor). */
export function courseSchema(opts: { name: string; description: string; subject: string; level: string; path: string; inLanguage?: string }) {
  return {
    "@type": "Course",
    name: opts.name,
    description: opts.description,
    about: opts.subject,
    educationalLevel: opts.level,
    url: abs(opts.path),
    provider: { "@id": `${SITE_URL}/#organization` },
    isAccessibleForFree: true,
    inLanguage: opts.inLanguage ?? "en",
  };
}

/** Build a Service node (used for the For Families / For Schools pages). */
export function serviceSchema(opts: { name: string; description: string; path: string; audience: string }) {
  return {
    "@type": "Service",
    name: opts.name,
    description: opts.description,
    url: abs(opts.path),
    provider: { "@id": `${SITE_URL}/#organization` },
    serviceType: "Adaptive AI learning platform",
    audience: { "@type": "Audience", audienceType: opts.audience },
    areaServed: "US",
  };
}

/** Build a Product node with an offer per pricing tier (skips non-numeric "Custom"). */
export function pricingProductSchema(opts: { name: string; description: string; path: string; tiers: { name: string; price: string; per: string }[] }) {
  const offers = opts.tiers.map((tier) => {
    const amount = tier.price.replace(/[^0-9.]/g, "");
    const base = { "@type": "Offer", name: tier.name, category: tier.per?.includes("mo") ? "subscription" : undefined, url: abs(opts.path) };
    return amount
      ? { ...base, price: amount, priceCurrency: "USD", availability: "https://schema.org/InStock" }
      : { ...base, priceSpecification: { "@type": "PriceSpecification", priceCurrency: "USD", description: "Custom pricing" } };
  });
  return {
    "@type": "Product",
    name: opts.name,
    description: opts.description,
    url: abs(opts.path),
    brand: { "@id": `${SITE_URL}/#organization` },
    offers,
  };
}

/** Build a HowTo from ordered steps. */
export function howToSchema(opts: { name: string; description: string; steps: { title: string; text: string }[] }) {
  return {
    "@type": "HowTo",
    name: opts.name,
    description: opts.description,
    step: opts.steps.map((s, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: s.title,
      text: s.text,
    })),
  };
}
