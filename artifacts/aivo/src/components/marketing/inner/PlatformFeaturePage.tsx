import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  ArrowRight,
  Ban,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Database,
  LineChart,
  Lock,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import type { SolutionContent } from "@/components/marketing/SolutionLayout";
import { InnerCta } from "./InnerCta";
import {
  SITE_URL,
  abs,
  organizationSchema,
  websiteSchema,
  softwareApplicationSchema,
  breadcrumbSchema,
  faqSchema,
} from "@/lib/seo";

export type PlatformFeatureNs = "virtualBrain";

type Icon = React.ComponentType<{ className?: string }>;
const ICONS: Record<PlatformFeatureNs, { features: Icon[]; band: Icon[] }> = {
  virtualBrain: {
    features: [ClipboardList, BrainCircuit, SlidersHorizontal, RefreshCw, Lock, LineChart],
    band: [Lock, ShieldCheck, Ban, Database],
  },
};

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

export async function PlatformFeaturePage({
  ns,
  path,
}: {
  ns: PlatformFeatureNs;
  path: string;
}) {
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
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: content.breadcrumb, path }]),
    faqSchema(content.faq.items),
  ];

  return (
    <>
      <JsonLd graph={graph} />
      <PlatformFeatureLayout
        content={content}
        featureIcons={icons.features}
        bandIcons={icons.band}
        defaultPanelTitle={tc("whyTeams")}
      />
    </>
  );
}

async function PlatformFeatureLayout({
  content,
  featureIcons,
  bandIcons,
  defaultPanelTitle,
}: {
  content: SolutionContent;
  featureIcons: Icon[];
  bandIcons: Icon[];
  defaultPanelTitle: string;
}) {
  const { breadcrumb, hero, answer, features, band, faq, cta } = content;
  const tc = await getTranslations("marketing.common");
  const panelTitle = hero.panelTitle ?? defaultPanelTitle ?? tc("whyTeams");

  return (
    <>
      <section className="@container bg-canvas">
        <div className="mx-auto max-w-[1200px] px-6 py-10 lg:py-16">
          <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-strong">
            <Link href="/" className={`rounded-sm hover:text-ink ${FOCUS}`}>
              {tc("home")}
            </Link>
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
            <span aria-current="page" className="font-semibold text-ink">{breadcrumb}</span>
          </nav>
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <div>
              <p className="font-body text-xs font-semibold tracking-wide text-muted-strong">{hero.eyebrow}</p>
              <h1 className="mt-3 font-heading text-4xl font-bold leading-tight text-ink sm:text-5xl">{hero.title}</h1>
              <p className="mt-4 max-w-xl font-body text-lg leading-relaxed text-muted-strong">{hero.sub}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <InnerCta href={hero.ctaPrimaryHref} size="hero" arrow>
                  {hero.ctaPrimary}
                </InnerCta>
                <InnerCta href={hero.ctaSecondaryHref} variant="secondary" size="hero">
                  {hero.ctaSecondary}
                </InnerCta>
              </div>
              <p className="mt-4 font-body text-sm text-muted-strong">{hero.trust}</p>
            </div>
            <div className="rounded-panel border border-default bg-card p-5 sm:p-6">
              <h2 className="mb-4 font-body text-sm font-semibold text-muted-strong">{panelTitle}</h2>
              <div className="flex flex-col gap-3">
                {hero.highlights.map((highlight) => (
                  <div
                    key={highlight.label}
                    className="flex min-w-0 items-center gap-4 rounded-card border border-subtle bg-canvas px-4 py-3"
                  >
                    <span className="font-heading text-2xl font-bold leading-none text-ink">
                      {highlight.value}
                    </span>
                    <span className="text-sm font-semibold text-muted-strong">{highlight.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="answer-h" className="bg-card">
        <div className="mx-auto max-w-[1000px] px-6 py-12 sm:py-14">
          <div className="rounded-panel border border-default bg-canvas p-5 sm:p-8">
            <p className="text-xs font-semibold tracking-wide text-muted-strong">{answer.eyebrow}</p>
            <h2 id="answer-h" className="mt-2 font-heading text-2xl font-bold text-ink">{answer.q}</h2>
            <p className="mt-3 font-body text-base leading-relaxed text-ink-2">{answer.a}</p>
            <ul className="mt-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {answer.facts.map((fact) => (
                <li key={fact} className="flex items-start gap-2.5 text-sm font-semibold text-ink-2">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-surface text-action">
                    <Check className="size-3" strokeWidth={2.6} aria-hidden />
                  </span>
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="features-h" className="bg-canvas">
        <div className="mx-auto max-w-[1100px] px-6 py-14 sm:py-16">
          <SectionHead id="features-h" title={features.title} sub={features.sub} />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.items.map((feature, i) => {
              const Icon = featureIcons[i] ?? featureIcons[0];
              return (
                <article key={feature.title} className="rounded-card border border-default bg-card p-5 sm:p-6">
                  <span className="grid size-11 place-items-center rounded-chip bg-surface text-action">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-heading text-lg font-bold text-ink">{feature.title}</h3>
                  <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">{feature.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section aria-labelledby="band-h" className="bg-card">
        <div className="mx-auto max-w-[1100px] px-6 py-14 sm:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-wide text-muted-strong">{band.eyebrow}</p>
            <h2 id="band-h" className="mt-2 font-heading text-2xl font-bold text-ink sm:text-3xl">
              {band.title}
            </h2>
            <p className="mx-auto mt-3 max-w-xl font-body text-base leading-relaxed text-muted-strong">
              {band.sub}
            </p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {band.items.map((item, i) => {
              const Icon = bandIcons[i] ?? bandIcons[0];
              return (
                <article key={item.title} className="flex gap-3.5 rounded-card border border-default bg-canvas p-5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-chip bg-surface text-action">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-heading text-base font-bold text-ink">{item.title}</h3>
                    <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong">{item.body}</p>
                  </div>
                </article>
              );
            })}
          </div>
          {band.links?.length ? (
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {band.links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-action border border-default bg-card px-4 py-2 text-sm font-semibold text-ink hover:bg-surface-hover motion-reduce:transition-none ${FOCUS}`}
                >
                  {link.label}
                  <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="faq-h" className="bg-canvas">
        <div className="mx-auto max-w-[820px] px-6 py-14 sm:py-16">
          <SectionHead id="faq-h" title={faq.title} sub={faq.sub} />
          <div className="mt-8 flex flex-col gap-3">
            {faq.items.map((item) => (
              <details key={item.q} className="group rounded-card border border-default bg-card p-4 sm:p-5">
                <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-base font-bold text-ink ${FOCUS}`}>
                  {item.q}
                  <ChevronDown className="size-5 shrink-0 text-muted-strong transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                </summary>
                <p className="mt-3 font-body text-sm leading-relaxed text-muted-strong">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-canvas">
        <div className="mx-auto max-w-[900px] px-6 py-12 sm:py-16">
          <div className="rounded-panel border border-default bg-slate-100 p-6 text-center sm:p-8">
            <h2 className="font-heading text-2xl font-bold text-ink sm:text-3xl">{cta.title}</h2>
            <p className="mx-auto mt-3 max-w-xl font-body text-base leading-relaxed text-muted-strong">
              {cta.body}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <InnerCta href={cta.primaryHref} size="hero" arrow>
                {cta.primary}
              </InnerCta>
              <InnerCta href={cta.secondaryHref} variant="secondary" size="hero">
                {cta.secondary}
              </InnerCta>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function SectionHead({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <div className="text-center">
      <h2 id={id} className="font-heading text-2xl font-bold text-ink sm:text-3xl">{title}</h2>
      <p className="mx-auto mt-3 max-w-xl font-body text-base leading-relaxed text-muted-strong">{sub}</p>
    </div>
  );
}
