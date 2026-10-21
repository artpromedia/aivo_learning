import * as React from "react";
import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { ogLocale } from "@/i18n/config";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Cta } from "@/components/marketing/primitives/Cta";
import { Eyebrow, LilacWash } from "@/components/marketing/primitives/Editorial";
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
      description,
      images: [{ url: "/assets/aivo-logo-purple.png", width: 1200, height: 630, alt: SITE_NAME }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
  };
}

const GLOW: Record<"violet" | "cyan", string> = {
  violet: "bg-hero-glow-violet-soft",
  cyan: "bg-hero-glow-cyan-soft",
};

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
  /** Dark hero for institutional/partner/trust surfaces, light for family/platform. */
  surface?: "light" | "dark";
  glow?: "violet" | "cyan";
  /**
   * `editorial` is the bright white / pale-lilac layer (pill eyebrow, soft
   * washes, rounded lilac-rimmed cards). It always renders a light hero, so
   * `surface` is ignored for the hero; the close band stays dark.
   */
  tone?: "standard" | "editorial";
  /** Visual beside the hero copy (editorial tone only), e.g. a product frame. */
  heroAside?: React.ReactNode;
  /** Bespoke content rendered between the hero and the structured sections. */
  children?: React.ReactNode;
  /** Bespoke content rendered after the structured sections, before FAQ/close. */
  afterSections?: React.ReactNode;
}) {
  const t = await getTranslations(`marketing.gtm.${ns}`);
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as GtmHero;
  const sections = t.raw("sections") as GtmSection[];
  const faq = (t.has("faq") ? t.raw("faq") : null) as GtmFaq | null;
  const close = t.raw("close") as GtmClose;
  const breadcrumb = t("breadcrumb");
  const editorial = tone === "editorial";
  const dark = surface === "dark" && !editorial;
  const heroSurface = dark ? "dark" : "light";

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

      {/* Hero */}
      <section
        className={`@container relative overflow-hidden ${dark ? "bg-hero" : editorial ? "bg-card" : "bg-canvas"}`}
      >
        {dark ? (
          <div
            aria-hidden
            className={`pointer-events-none absolute -top-[120px] -end-24 size-[460px] rounded-full blur-[70px] ${GLOW[glow]}`}
          />
        ) : null}
        {editorial ? <LilacWash variant={glow === "cyan" ? "cyan" : "hero"} /> : null}
        <div
          className={`relative mx-auto max-w-marketing-page px-6 py-hero-y-sub ${
            editorial && heroAside
              ? "grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-center gap-[clamp(28px,4cqw,56px)]"
              : ""
          }`}
        >
          <div>
            {editorial ? (
              <Eyebrow>{hero.eyebrow}</Eyebrow>
            ) : (
              <p
                className={`font-body text-[13px] font-extrabold uppercase tracking-[0.12em] ${
                  dark ? "text-primary-light" : "text-primary"
                }`}
              >
                {hero.eyebrow}
              </p>
            )}
            <h1
              className={`${editorial ? "mt-5" : "mt-3"} max-w-[720px] font-heading text-page-h1 font-bold ${
                dark ? "text-ink-inverse" : "text-ink"
              }`}
            >
              {hero.title}
            </h1>
            <p
              className={`mt-4 max-w-[640px] font-body text-hero-body ${
                dark ? "text-glass-fg" : "text-muted-strong"
              }`}
            >
              {hero.lede}
            </p>
            <div className="mt-7">
              <CtaRow audience={audience} surface={heroSurface} path={path} />
            </div>
            {hero.note ? (
              <p className={`mt-4 font-body text-[13px] ${dark ? "text-glass-fg-faint" : "text-muted-strong"}`}>
                {hero.note}
              </p>
            ) : null}
          </div>
          {editorial && heroAside ? <div className="flex justify-center">{heroAside}</div> : null}
        </div>
      </section>

      {children}

      {/* Structured sections — alternating bands */}
      {sections.map((section, i) => (
        <section
          key={section.title}
          className={`@container ${i % 2 ? (editorial ? "bg-violet-50/50" : "bg-surface") : editorial ? "bg-card" : "bg-canvas"}`}
        >
          <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
            <h2 className="max-w-[640px] font-heading text-section-h2-sub font-bold text-ink">
              {section.title}
            </h2>
            {section.body ? (
              <p className="mt-3 max-w-[680px] font-body text-base leading-relaxed text-muted-strong">
                {section.body}
              </p>
            ) : null}
            {section.items?.length ? (
              <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
                {section.items.map((item) => (
                  <div
                    key={item.title}
                    className={`border bg-card p-6 ${
                      editorial ? "rounded-[22px] border-violet-100 shadow-[var(--shadow-card-cool)]" : "rounded-card border-subtle shadow-card"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-body text-[15px] font-extrabold text-ink">{item.title}</h3>
                      {item.chip ? (
                        <span className="rounded-pill border border-amber-300 bg-amber-50 px-2 py-px font-body text-[10px] font-extrabold uppercase tracking-[0.08em] text-amber-700">
                          {item.chip}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">{item.body}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ))}

      {afterSections}

      {/* FAQ */}
      {faq ? (
        <section className="@container bg-canvas">
          <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
            <h2 className="font-heading text-section-h2-sub font-bold text-ink">{faq.title}</h2>
            <div className="mt-6 space-y-3">
              {faq.items.map((item) => (
                <details key={item.q} className="group rounded-2xl border border-subtle bg-card p-5">
                  <summary className="cursor-pointer list-none font-body text-[15px] font-bold text-ink marker:content-none">
                    {item.q}
                  </summary>
                  <p className="mt-2.5 font-body text-sm leading-relaxed text-muted-strong">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Close band — audience-consistent CTAs, dark */}
      <section className="@container relative overflow-hidden bg-hero">
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-[140px] -start-20 size-[420px] rounded-full bg-hero-glow-violet blur-[70px]"
        />
        <div className="relative mx-auto max-w-marketing-narrow px-6 py-section-y-sub text-center">
          <h2 className="font-heading text-section-h2-sub font-bold text-ink-inverse">{close.title}</h2>
          <p className="mx-auto mt-3 max-w-[520px] font-body text-base leading-relaxed text-glass-fg">
            {close.body}
          </p>
          <div className="mt-7 flex justify-center">
            <CtaRow audience={audience} surface="dark" path={path} />
          </div>
        </div>
      </section>
    </>
  );
}
