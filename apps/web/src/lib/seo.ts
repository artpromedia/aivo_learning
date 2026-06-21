/**
 * Centralized SEO / GEO helpers.
 *
 * SITE_URL is used as the metadataBase so canonical, OpenGraph, and JSON-LD
 * URLs resolve to absolute addresses. Override via NEXT_PUBLIC_SITE_URL.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://aivolearning.com").replace(/\/$/, "");
export const SITE_NAME = "AIVO Learning";
export const LEGAL_NAME = "Aivo AI Learning Technologies Inc.";

/** Absolute URL for a site-relative path. */
export const abs = (path: string) => (path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`);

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
      "AIVO Learning is an adaptive AI learning platform built for neurodiverse K–8 learners, with a personalized Virtual Brain, 14 AI tutors, and IEP-aligned progress.",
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
      "Adaptive AI learning for neurodiverse K–8 learners: a personalized Virtual Brain, 14 AI tutors, and IEP-aligned progress for families, teachers, and districts.",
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
export function courseSchema(opts: { name: string; description: string; subject: string; level: string; path: string }) {
  return {
    "@type": "Course",
    name: opts.name,
    description: opts.description,
    about: opts.subject,
    educationalLevel: opts.level,
    url: abs(opts.path),
    provider: { "@id": `${SITE_URL}/#organization` },
    isAccessibleForFree: true,
    inLanguage: "en",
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
