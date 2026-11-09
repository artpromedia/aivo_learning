import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronDown, ChevronRight } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { type GtmAudience } from "@/components/marketing/gtm/GtmSubPage";
import { InnerCta } from "./InnerCta";
import { appHostUrl } from "@/lib/marketing-links";
import {
  SITE_URL,
  abs,
  organizationSchema,
  websiteSchema,
  softwareApplicationSchema,
  breadcrumbSchema,
  faqSchema,
} from "@/lib/seo";

interface GtmHero {
  eyebrow: string;
  title: string;
  lede: string;
  note?: string;
}

interface GtmItem {
  title: string;
  body: string;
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

export interface InnerPageProps {
  ns: string;
  path: string;
  audience: GtmAudience;
  surface?: "light" | "dark";
  glow?: "violet" | "cyan";
  tone?: "standard" | "editorial";
  heroAside?: React.ReactNode;
  children?: React.ReactNode;
  afterSections?: React.ReactNode;
}

async function CtaRow({
  audience,
  path,
  size = "default",
}: {
  audience: GtmAudience;
  path: string;
  size?: "hero" | "default";
}) {
  const t = await getTranslations("marketing.cta");
  const dest = (target: string) => (target === path ? "#intake" : target);

  switch (audience) {
    case "family":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <InnerCta href={appHostUrl("/signup")} external size={size}>
            {t("startFreeForMyLearner")}
          </InnerCta>
          {path !== "/families/pricing" ? (
            <InnerCta href={dest("/families/pricing")} variant="secondary" size={size}>
              {t("seeFamilyPricing")}
            </InnerCta>
          ) : null}
        </div>
      );
    case "institution":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <InnerCta href={dest("/institutions/discovery")} size={size}>
            {t("bookDiscoveryCall")}
          </InnerCta>
          <InnerCta href="/institutions/pilots" variant="secondary" size={size}>
            {t("reviewPilotOptions")}
          </InnerCta>
          <InnerCta href="/trust" variant="tertiary" size={size}>
            {t("visitTrustCenter")}
          </InnerCta>
        </div>
      );
    case "partner":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <InnerCta href={dest("/partners/enquiry")} size={size}>
            {t("explorePartnership")}
          </InnerCta>
          <InnerCta href="/institutions/discovery" variant="secondary" size={size}>
            {t("bookDiscoveryCall")}
          </InnerCta>
        </div>
      );
    case "trust":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <InnerCta href="/institutions/discovery" size={size}>
            {t("bookDiscoveryCall")}
          </InnerCta>
          <InnerCta href="/trust" variant="tertiary" size={size}>
            {t("visitTrustCenter")}
          </InnerCta>
        </div>
      );
    case "platform":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <InnerCta href={appHostUrl("/signup")} external size={size}>
            {t("startFree")}
          </InnerCta>
          <InnerCta href="/institutions/discovery" variant="secondary" size={size}>
            {t("bookDiscoveryCall")}
          </InnerCta>
        </div>
      );
  }
}

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

export async function InnerPage({
  ns,
  path,
  audience,
  tone = "standard",
  heroAside,
  children,
  afterSections,
}: InnerPageProps) {
  const t = await getTranslations(`marketing.gtm.${ns}`);
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as GtmHero;
  const sections = t.raw("sections") as GtmSection[];
  const faq = (t.has("faq") ? t.raw("faq") : null) as GtmFaq | null;
  const showOnThisPage = sections.length + (faq ? 1 : 0) >= 2;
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
      <section className="@container bg-canvas">
        <div className="mx-auto max-w-marketing-page px-6 py-hero-y-sub">
          <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-strong">
            <Link href="/" className={`rounded-sm hover:text-ink ${FOCUS}`}>
              {tc("home")}
            </Link>
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
            <span aria-current="page" className="font-semibold text-ink">
              {breadcrumb}
            </span>
          </nav>
          <div
            className={
              tone === "editorial" && heroAside
                ? "grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]"
                : !heroAside
                  ? "grid items-start gap-8 lg:grid-cols-[minmax(0,720px)_minmax(260px,1fr)]"
                : ""
            }
          >
            <div>
              <p className="font-body text-xs font-semibold tracking-wide text-muted-strong">
                {hero.eyebrow}
              </p>
              <h1 className="mt-3 max-w-[720px] font-heading text-page-h1 font-bold text-ink">
                {hero.title}
              </h1>
              <p className="mt-4 max-w-[640px] font-body text-hero-body text-muted-strong">
                {hero.lede}
              </p>
              <div className="mt-7">
                <CtaRow audience={audience} path={path} size="hero" />
              </div>
              {hero.note ? (
                <p className="mt-4 font-body text-sm text-muted-strong">{hero.note}</p>
              ) : null}
            </div>
            {tone === "editorial" && heroAside ? (
              <div className="min-w-0">{heroAside}</div>
            ) : !heroAside && showOnThisPage ? (
              <nav className="hidden rounded-panel border border-default bg-card p-5 lg:block" aria-label={tc("onThisPage")}>
                <h2 className="font-heading text-lg font-bold text-ink">{tc("onThisPage")}</h2>
                <ul className="mt-3 space-y-2">
                  {sections.map((section, i) => (
                    <li key={section.title}>
                      <Link href={`#section-${i + 1}`} className={`text-sm text-muted-strong hover:text-ink ${FOCUS}`}>
                        {section.title}
                      </Link>
                    </li>
                  ))}
                  {faq ? (
                    <li>
                      <Link href="#faq" className={`text-sm text-muted-strong hover:text-ink ${FOCUS}`}>
                        {faq.title}
                      </Link>
                    </li>
                  ) : null}
                </ul>
              </nav>
            ) : null}
          </div>
        </div>
      </section>

      {children}

      {sections.map((section, i) => (
        <section key={section.title} id={`section-${i + 1}`} className={`@container ${i % 2 ? "bg-card" : "bg-canvas"}`}>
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
              <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-4">
                {section.items.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-card border border-default bg-card p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-body text-base font-extrabold text-ink">{item.title}</h3>
                      {item.chip ? (
                        <span className="rounded-chip border border-default bg-surface px-2 py-0.5 font-body text-xs font-semibold text-muted-strong">
                          {item.chip}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ))}

      {afterSections}

      {faq ? (
        <section id="faq" className="@container bg-canvas">
          <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
            <h2 className="font-heading text-section-h2-sub font-bold text-ink">{faq.title}</h2>
            <div className="mt-6 space-y-3">
              {faq.items.map((item) => (
                <details key={item.q} className="group rounded-card border border-default bg-card p-4 sm:p-5">
                  <summary className={`flex cursor-pointer list-none items-center justify-between gap-3 font-body text-base font-bold text-ink marker:content-none ${FOCUS}`}>
                    {item.q}
                    <ChevronDown className="size-5 shrink-0 transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                  </summary>
                  <p className="mt-3 font-body text-sm leading-relaxed text-muted-strong">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="@container bg-canvas">
        <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
          <div className="rounded-panel border border-default bg-slate-100 p-6 text-center sm:p-8">
            <h2 className="font-heading text-section-h2-sub font-bold text-ink">{close.title}</h2>
            <p className="mx-auto mt-3 max-w-[520px] font-body text-base leading-relaxed text-muted-strong">
              {close.body}
            </p>
            <div className="mt-6 flex justify-center">
              <CtaRow audience={audience} path={path} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
