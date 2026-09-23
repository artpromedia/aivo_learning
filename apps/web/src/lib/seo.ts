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
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import type { AivoPadConfig } from "@/lib/aivo-pad";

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
      "AIVO Learning is an adaptive learning platform for neurodiverse K–12 learners: the Aivo Adaptive Learning Engine builds each learner profile from clearly sourced evidence, adapts every lesson, and keeps families, teachers and districts aligned on IEP-aligned progress.",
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

/**
 * schema.org SoftwareApplication node describing the product.
 *
 * The ONE application entity, under a stable @id — pages must extend this node
 * (via `offers`) rather than add a second application object. Without `offers`
 * it carries only the genuinely-free entry point (Google's software-app docs
 * allow price 0 for a free app); the pricing hub passes the full served offer
 * list from `familyPlanSoftwareOffers`.
 */
export function softwareApplicationSchema(opts?: { offers?: object[] }) {
  return {
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/#software`,
    name: SITE_NAME,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web, iOS, Android",
    description:
      "Adaptive learning for neurodiverse K–12 learners: a learner profile with clear sources, lessons adapted by the Aivo Adaptive Learning Engine, and IEP-aligned progress for families, teachers, and districts.",
    offers: opts?.offers ?? {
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

/**
 * Build a Course node for an educational offering (used per AI tutor).
 *
 * M07: `isAccessibleForFree` is CALLER-DRIVEN and bound to real entitlement
 * scope — the Free plan covers only the core tutors, so declaring every tutor
 * free was false structured data. The property is emitted ONLY when the caller
 * explicitly passes `true`; when access is paid or ambiguous it is omitted
 * entirely (an absent flag is honest; a false claim is not).
 *
 * P11: `educationalLevel` is emitted only when the caller passes a level the
 * launch coverage matrix qualifies (docs/release/launch-coverage-matrix.json).
 * Every tutor used to declare "K–12", a per-subject grade-range claim no
 * evaluated slice supports; an absent level is honest, an unqualified one is
 * not.
 */
export function courseSchema(opts: {
  name: string;
  description: string;
  subject: string;
  level?: string;
  path: string;
  inLanguage?: string;
  isAccessibleForFree?: boolean;
}) {
  return {
    "@type": "Course",
    name: opts.name,
    description: opts.description,
    about: opts.subject,
    ...(opts.level ? { educationalLevel: opts.level } : {}),
    url: abs(opts.path),
    provider: { "@id": `${SITE_URL}/#organization` },
    ...(opts.isAccessibleForFree === true ? { isAccessibleForFree: true } : {}),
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

/** Integer catalog cents → serialized price ("0" for free, two decimals otherwise). Null when not safely serializable. */
function centsToPrice(cents: number): string | null {
  if (!Number.isInteger(cents) || !Number.isFinite(cents) || cents < 0) return null;
  return cents === 0 ? "0" : (cents / 100).toFixed(2);
}

/** One per-learner subscription Offer for the SoftwareApplication node. Null when the amount cannot be serialized. */
function subscriptionOffer(opts: { name: string; cents: number; path: string; billingDuration: "P1M" | "P1Y"; description: string }): object | null {
  const price = centsToPrice(opts.cents);
  if (price === null) return null;
  return {
    "@type": "Offer",
    name: opts.name,
    description: opts.description,
    url: abs(opts.path),
    price,
    priceCurrency: "USD",
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price,
      priceCurrency: "USD",
      billingDuration: opts.billingDuration,
      referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitText: "learner" },
    },
  };
}

/**
 * SoftwareApplication offers for the family plans, from the SAME served view
 * model the visible cards render — amounts come from `amountCents` /
 * `annualAmountCents`, never parsed back out of display strings.
 *
 * Deliberately NOT a merchant Product: recurring monthly subscriptions are not
 * merchant-listing content, so these offers carry no availability, shipping,
 * or return markup. Enterprise is contract-priced and stays out entirely — no
 * price-less PriceSpecification, no "Custom", no invented number. Annual
 * offers appear only when the served model says annual checkout is live, and
 * carry the actual annual total (never a monthly equivalent). Returns null
 * (degraded / unserializable amount) so the caller falls back to the plain
 * application node — a missing catalog value must never become a stale offer.
 */
export function familyPlanSoftwareOffers(vm: FamilyPricingViewModel, path: string): object[] | null {
  if (vm.degraded || vm.plans.length === 0) return null;
  const offers: object[] = [];
  for (const p of vm.plans) {
    const monthly = subscriptionOffer({
      name: p.name,
      cents: p.amountCents,
      path,
      billingDuration: "P1M",
      description: p.amountCents === 0 ? "Free plan — no credit card required." : "Per-learner monthly subscription.",
    });
    if (monthly === null) return null;
    offers.push(monthly);
    if (vm.annualAvailable && p.annualAmountCents !== null) {
      const annual = subscriptionOffer({
        name: `${p.name} (annual)`,
        cents: p.annualAmountCents,
        path,
        billingDuration: "P1Y",
        description: "Per-learner subscription billed once a year (annual total).",
      });
      if (annual === null) return null;
      offers.push(annual);
    }
  }
  if (vm.focus) {
    const focus = subscriptionOffer({
      name: vm.focus.name,
      cents: vm.focus.amountCents,
      path: vm.focus.learnMoreHref,
      billingDuration: "P1M",
      description: "Optional add-on to an AIVO Learning plan (Free, Pro, or Premium) for one learner — not a standalone plan.",
    });
    if (focus === null) return null;
    offers.push(focus);
  }
  return offers;
}

/** Availability derived from the pad's REAL order channel — never hardcoded. */
const PAD_AVAILABILITY: Record<"preorder" | "order", string> = {
  preorder: "https://schema.org/PreOrder",
  order: "https://schema.org/InStock",
};

/**
 * Product node for the AIVO Pad — the one genuine merchant-shaped item.
 *
 * Brand follows Google's merchant format (a Brand object, not an Organization
 * reference). A purchasable Offer is published ONLY when the config confirms
 * the full device price AND an order/preorder channel actually exists — a
 * confirmed price alone (or the waitlist, or the refundable deposit) is not a
 * purchase flow, so during the waitlist stage the node stays descriptive with
 * no offers. Shipping and return markup are added only from real published
 * policies; none exist yet, so none are emitted.
 */
export function padProductSchema(cfg: AivoPadConfig, opts: { description: string }) {
  const purchasable =
    cfg.pricingStatus === "confirmed" &&
    typeof cfg.basePrice === "number" &&
    Number.isFinite(cfg.basePrice) &&
    cfg.basePrice > 0 &&
    cfg.orderChannel !== "waitlist";
  return {
    "@type": "Product",
    name: cfg.name,
    description: opts.description,
    url: `${SITE_URL}/aivo-pad`,
    brand: { "@type": "Brand", name: "AIVO" },
    category: "Educational tablet",
    image: cfg.variants.map((v) => abs(v.images.hero)),
    ...(purchasable
      ? {
          offers: {
            "@type": "Offer",
            price: String(cfg.basePrice),
            priceCurrency: cfg.currency,
            availability: PAD_AVAILABILITY[cfg.orderChannel as "preorder" | "order"],
            url: `${SITE_URL}/aivo-pad`,
          },
        }
      : {}),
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
