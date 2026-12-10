import * as React from "react";
import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { ogLocale } from "@/i18n/config";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Cta } from "@/components/marketing/primitives/Cta";
import {
  SITE_URL,
  SITE_NAME,
  abs,
  organizationSchema,
  websiteSchema,
  softwareApplicationSchema,
  breadcrumbSchema,
  faqSchema,
  localizedAlternates,
} from "@/lib/seo";
import { appHostUrl } from "@/lib/marketing-links";

/**
 * GTM sub-page engine (docs/design/marketing-gtm-aligned-v2.md §5–§9).
 *
 * One renderer for the ~24 IA pages so hierarchy, CTA discipline and landmark
 * structure cannot drift per page. Content lives under `marketing.gtm.<ns>` and
 * is structural (hero → sections → optional FAQ → close); pages that need more
 * than structure (pricing, tutors, evidence, trust statuses) compose bespoke
 * sections through `children` instead of forking the scaffold.
 *
 * The CTA row is the §9 matrix by audience — never three equally dominant
 * actions, and partner surfaces never show self-service signup.
 */

export type GtmAudience = "family" | "institution" | "partner" | "trust" | "platform";

interface GtmHero {
  eyebrow: string;
  title: string;
  lede: string;
  /** Optional single honesty line under the CTAs (e.g. free-first promise). */
  note?: string;
}

interface GtmItem {
  title: string;
  body: string;
  /** Optional small qualifier chip (e.g. "Optional add-on", "In progress"). */
  chip?: string;
}

interface GtmSection {
  title: string;
  body?: string;
  items?: GtmItem[];
}

interface GtmFaq {
  title: string;
  items: { q: string; a: string }[];
}

interface GtmClose {
  title: string;
  body: string;
}

export interface GtmContent {
  breadcrumb: string;
  hero: GtmHero;
  sections: GtmSection[];
  faq?: GtmFaq;
  close: GtmClose;
}

/** §9 CTA matrix. Primary/secondary/tertiary per audience; labels from marketing.cta. */
async function CtaRow({
  audience,
  surface,
  size = "default",
  path,
}: {
  audience: GtmAudience;
  surface: "light" | "dark";
  size?: "hero" | "default";
  /** The current page path — a primary CTA that would link to the page it is
   *  ON is redirected to the in-page intake anchor instead of looping (M05). */
  path?: string;
}) {
  const t = await getTranslations("marketing.cta");
  // M05: on the enquiry/discovery page itself, the primary action must focus
  // the in-page intake, not reload the same URL.
  const dest = (target: string) => (path && target === path ? "#intake" : target);
  switch (audience) {
    case "family":
      return (
        <div className="flex flex-wrap items-center gap-3.5">
          <Cta href={appHostUrl("/signup")} external size={size} surface={surface}>
            {t("startFreeForMyLearner")}
          </Cta>
          {path !== "/families/pricing" ? (
            <Cta href={dest("/families/pricing")} variant="secondary" size={size} surface={surface}>
              {t("seeFamilyPricing")}
            </Cta>
          ) : null}
        </div>
      );
    case "institution":
      return (
        <div className="flex flex-wrap items-center gap-3.5">
          <Cta href={dest("/institutions/discovery")} size={size} surface={surface}>
            {t("bookDiscoveryCall")}
          </Cta>
          <Cta href="/institutions/pilots" variant="secondary" size={size} surface={surface}>
            {t("reviewPilotOptions")}
          </Cta>
          <Cta href="/trust" variant="tertiary" surface={surface}>
            {t("visitTrustCenter")}
          </Cta>
        </div>
      );
    case "partner":
      return (
        <div className="flex flex-wrap items-center gap-3.5">
          <Cta href={dest("/partners/enquiry")} size={size} surface={surface}>
            {t("explorePartnership")}
          </Cta>
          <Cta href="/institutions/discovery" variant="secondary" size={size} surface={surface}>
            {t("bookDiscoveryCall")}
          </Cta>
        </div>
      );
    case "trust":
      return (
        <div className="flex flex-wrap items-center gap-3.5">
          <Cta href="/institutions/discovery" size={size} surface={surface}>
            {t("bookDiscoveryCall")}
          </Cta>
          <Cta href="/trust" variant="tertiary" surface={surface}>
            {t("visitTrustCenter")}
          </Cta>
        </div>
      );
    case "platform":
      return (
        <div className="flex flex-wrap items-center gap-3.5">
          <Cta href={appHostUrl("/signup")} external size={size} surface={surface}>
            {t("startFree")}
          </Cta>
          <Cta href="/institutions/discovery" variant="secondary" size={size} surface={surface}>
            {t("bookDiscoveryCall")}
          </Cta>
        </div>
      );
  }
}

/** Shared generateMetadata for GTM sub-pages (marketing.gtm.<ns>.meta). */
export async function gtmMetadata(ns: string, path: string): Promise<Metadata> {
  const t = await getTranslations(`marketing.gtm.${ns}.meta`);
  const locale = await getLocale();
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(path),
    openGraph: {
      type: "website",
      locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US",
      url: `${SITE_URL}${path}`,
      siteName: SITE_NAME,
      title,
      description
    },
    twitter: { card: "summary_large_image", title, description},
  };
}

/**
 * The page's structured data on its own, for a route whose layout is not
 * `GtmSubPage` or `InnerPage` but which keeps the same catalog namespace: the
 * organization, website and application entities, the WebPage node and its
 * breadcrumb. No FAQ node: FAQ markup must mirror questions the page shows, and
 * only the page that renders them can vouch for that.
 */
export async function GtmStructuredData({ ns, path }: { ns: string; path: string }) {
  const t = await getTranslations(`marketing.gtm.${ns}`);
  const tc = await getTranslations("marketing.common");
  return (
    <JsonLd
      graph={[
        organizationSchema(),
        websiteSchema(),
        softwareApplicationSchema(),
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
        breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path }]),
      ]}
    />
  );
}

export async function GtmSubPage({
  ns,
  path,
  audience,
  surface = "light",
  glow = "violet",
  tone = "standard",
  heroAside,
  children,
  afterSections,
}: {
  ns: string;
  path: string;
  audience: GtmAudience;
  /** Retained for caller compatibility; all GTM sub-pages render on the approved warm paper hero. */
  surface?: "light" | "dark";
  /** Retained for caller compatibility; neon glow blobs are retired. */
  glow?: "violet" | "cyan";
  /** Retained for caller compatibility; editorial pages may still supply `heroAside`. */
  tone?: "standard" | "editorial";
  /** Optional visual beside the hero copy, e.g. a product frame. */
  heroAside?: React.ReactNode;
  /** Bespoke content rendered between the hero and the structured sections. */
  children?: React.ReactNode;
  /** Bespoke content rendered after the structured sections, before FAQ/close. */
  afterSections?: React.ReactNode;
}) {
  void surface;
  void glow;
  void tone;

  const t = await getTranslations(`marketing.gtm.${ns}`);
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as GtmHero;
  const sections = t.raw("sections") as GtmSection[];
  const faq = (t.has("faq") ? t.raw("faq") : null) as GtmFaq | null;
  const close = t.raw("close") as GtmClose;
  const breadcrumb = t("breadcrumb");

  const graph = [
    organizationSchema(),
    websiteSchema(),
    softwareApplicationSchema(),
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
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: breadcrumb, path }]),
    ...(faq ? [faqSchema(faq.items)] : []),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* Hero — approved warm paper canvas */}
      <section className="@container relative border-b border-default bg-canvas">
        <div
          className={`relative mx-auto max-w-marketing-page px-6 py-hero-y-sub ${
            heroAside
              ? "grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-center gap-[clamp(28px,4cqw,56px)]"
              : ""
          }`}
        >
          <div>
            <p className="font-body text-sm font-bold text-action">
              {hero.eyebrow}
            </p>
            <h1 className="mt-3 max-w-[760px] font-heading text-[clamp(2.4rem,4.8vw,4.25rem)] font-bold leading-[1.07] tracking-[-0.052em] text-ink">
              {hero.title}
            </h1>
            <p className="mt-4 max-w-[640px] font-body text-hero-body leading-relaxed text-muted">
              {hero.lede}
            </p>
            <div className="mt-7">
              <CtaRow audience={audience} surface="light" size="hero" path={path} />
            </div>
            {hero.note ? (
              <p className="mt-4 font-body text-sm text-muted">
                {hero.note}
              </p>
            ) : null}
          </div>
          {heroAside ? <div className="flex justify-center">{heroAside}</div> : null}
        </div>
      </section>

      {children}

      {/* Structured sections — clean alternating warm paper & white bands */}
      {sections.map((section, i) => (
        <section
          key={section.title}
          className={`@container border-b border-default ${i % 2 ? "bg-surface" : "bg-card"}`}
        >
          <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
            <h2 className="max-w-[680px] font-heading text-[clamp(1.8rem,3.2vw,2.75rem)] font-bold leading-[1.08] tracking-[-0.048em] text-ink">
              {section.title}
            </h2>
            {section.body ? (
              <p className="mt-3 max-w-[680px] font-body text-base leading-relaxed text-muted">
                {section.body}
              </p>
            ) : null}
            {section.items?.length ? (
              <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
                {section.items.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-panel border border-default bg-card p-6"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-lg font-bold tracking-[-0.02em] text-ink">{item.title}</h3>
                      {item.chip ? (
                        <span className="rounded-full border border-default bg-surface px-2.5 py-0.5 font-body text-xs font-bold text-action">
                          {item.chip}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 font-body text-sm leading-relaxed text-muted">{item.body}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ))}

      {afterSections}

      {/* FAQ — hairline disclosure rows matching approved marketing FAQ */}
      {faq ? (
        <section className="@container border-b border-default bg-canvas">
          <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
            <h2 className="font-heading text-[clamp(1.8rem,3.2vw,2.75rem)] font-bold leading-[1.08] tracking-[-0.048em] text-ink">
              {faq.title}
            </h2>
            <div className="mt-6 border-t border-default">
              {faq.items.map((item) => (
                <details key={item.q} className="group border-b border-default py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-body text-base font-bold text-ink marker:content-none">
                    <span>{item.q}</span>
                    <span className="text-lg font-normal text-action transition group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <p className="mt-3 max-w-[64ch] font-body text-sm leading-relaxed text-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Close band — approved solid violet .bandend with cream inverse pill CTA */}
      <section className="@container bg-action">
        <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub text-center">
          <h2 className="font-heading text-[clamp(1.9rem,3.4vw,2.9rem)] font-bold leading-[1.08] tracking-[-0.048em] text-white">
            {close.title}
          </h2>
          <p className="mx-auto mt-3 max-w-[560px] font-body text-base leading-relaxed text-white/90">
            {close.body}
          </p>
          <div className="mt-7 flex justify-center">
            <CtaRow audience={audience} surface="dark" size="hero" path={path} />
          </div>
        </div>
      </section>
    </>
  );
}
