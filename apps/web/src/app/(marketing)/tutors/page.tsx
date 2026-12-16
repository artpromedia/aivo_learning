import { Subjects, subjectMetadata } from "@/components/public-site/Subjects";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import Platform from "@/components/gate3/Platform";
import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { Sparkles, Check, ChevronDown, ChevronRight, BrainCircuit, Gauge, HeartHandshake, LineChart } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { TutorCard } from "@/components/marketing/TutorCard";
import { TutorAvatar } from "@/components/brand/TutorAvatar";
import { InnerCta } from "@/components/marketing/inner/InnerCta";
import { TUTOR_CARD_OVERRIDES as SHARED_TUTOR_CARD_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { TUTOR_COUNT } from "@/lib/tutors";
import { localizedTutors } from "@/lib/tutors-i18n";
import {
  SITE_URL, abs, organizationSchema, websiteSchema,
  softwareApplicationSchema, breadcrumbSchema, faqSchema, itemListSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/tutors";
const HOW_ICONS = [BrainCircuit, Gauge, HeartHandshake, LineChart];
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";
const TUTOR_CARD_OVERRIDES =
  SHARED_TUTOR_CARD_OVERRIDES;

export async function generateMetadata(): Promise<Metadata> {
  if (oneProductPublicSiteEnabled()) return subjectMetadata(await getLocale());
  const t = await getTranslations("marketing.tutorsPage.meta");
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
    twitter: { card: "summary_large_image", title, description},
  };
}

export default async function TutorsPage() {
  if (oneProductPublicSiteEnabled()) {
    return <Subjects locale={await getLocale()} subjects={await localizedTutors()} />;
  }
  const t = await getTranslations("marketing.tutorsPage");
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string; ctaPrimary: string; ctaPrimaryHref: string; ctaSecondary: string; ctaSecondaryHref: string; trust: string };
  const answer = t.raw("answer") as { eyebrow: string; q: string; a: string; facts: string[] };
  const how = t.raw("how") as { title: string; sub: string; items: { title: string; body: string }[] };
  const directory = t.raw("directory") as { title: string; sub: string };
  const faq = t.raw("faq") as { title: string; sub: string; items: { q: string; a: string }[] };
  const cta = t.raw("cta") as { title: string; body: string; primary: string; primaryHref: string; secondary: string; secondaryHref: string };
  const tutors = await localizedTutors();

  const graph = [
    organizationSchema(),
    websiteSchema(),
    softwareApplicationSchema(),
    {
      "@type": "CollectionPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/assets/aivo-logo-purple.png"),
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
    itemListSchema("Aivo AI Tutors", tutors.map((tu) => ({ name: `${tu.name} — ${tu.subject}`, path: `/tutors/${tu.slug}`, description: tu.summary }))),
    faqSchema(faq.items),
  ];

  const locale = await getLocale();
  if (locale === "en") return <><JsonLd graph={graph} /><Platform path="/tutors" locale={locale} /></>;
  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="bg-canvas">
        <div className="mx-auto max-w-[1200px] px-6 py-10 lg:py-16">
          <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-strong">
            <Link href="/" className={`rounded-sm hover:text-ink ${FOCUS}`}>{tc("home")}</Link>
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
            <span aria-current="page" className="font-semibold text-ink">{t("breadcrumb")}</span>
          </nav>
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-chip bg-surface px-3.5 py-1.5 text-xs font-semibold text-muted-strong">
                <Sparkles className="size-3.5" aria-hidden /> {hero.eyebrow}
              </span>
              <h1 className="mt-4 font-heading text-page-h1 font-bold leading-tight text-ink">{hero.title}</h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-strong">{hero.sub}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <InnerCta href={hero.ctaPrimaryHref} size="hero" arrow>{hero.ctaPrimary}</InnerCta>
                <InnerCta href={hero.ctaSecondaryHref} variant="secondary" size="hero">{hero.ctaSecondary}</InnerCta>
              </div>
              <p className="mt-5 text-sm text-muted-strong">{hero.trust}</p>
            </div>

            {/* Hero visual: the tutor team */}
            <div className="relative">
              <img src="/assets/cloud-coach/wave.svg" alt="" aria-hidden className="absolute -right-3 -top-12 z-10 size-[84px] sm:-right-6" />
              <div className="rounded-panel border border-default bg-card p-5 sm:p-6">
                <p className="mb-4 text-xs font-semibold tracking-wide text-muted-strong">{tc("tutorTeamPanel")}</p>
                <div className="grid grid-cols-5 gap-2.5 sm:grid-cols-7">
                  {tutors.map((tu) => (
                    <span key={tu.slug} title={`${tu.name} · ${tu.subject}`} className="grid aspect-square place-items-center rounded-card" style={{ background: tu.bg }}>
                      <TutorAvatar slug={tu.slug} size={40} />
                    </span>
                  ))}
                </div>
                <p className="mt-4 text-xs leading-snug text-muted-strong">{TUTOR_COUNT} subject tutors and a Cloud Coach, all teaching to one private Virtual Brain.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* GEO ANSWER */}
      <section aria-labelledby="answer-h" className="bg-card">
        <div className="mx-auto max-w-[1000px] px-6 py-12 sm:py-14">
          <div className="rounded-panel border border-default bg-slate-100 p-5 sm:p-8">
            <p className="text-xs font-semibold tracking-wide text-muted-strong">{answer.eyebrow}</p>
            <h2 id="answer-h" className="mt-2 font-heading text-2xl font-bold text-ink">{answer.q}</h2>
            <p className="mt-3 text-base leading-relaxed text-ink-2">{answer.a}</p>
            <ul className="mt-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {answer.facts.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm font-semibold text-ink-2">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-surface"><Check className="size-3 text-action" strokeWidth={2.6} aria-hidden /></span>{f}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* HOW THE TUTORS WORK TOGETHER */}
      <section aria-labelledby="how-h" className="bg-canvas">
        <div className="mx-auto max-w-[1100px] px-6 py-14 sm:py-16">
          <SectionHead id="how-h" title={how.title} sub={how.sub} />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {how.items.map((it, i) => {
              const Icon = HOW_ICONS[i] ?? HOW_ICONS[0];
              return (
                <div key={it.title} className="rounded-card border border-default bg-card p-5">
                  <span className="grid size-11 place-items-center rounded-chip bg-surface text-action"><Icon className="size-[22px]" aria-hidden /></span>
                  <h3 className="mt-4 font-heading text-base font-bold text-ink">{it.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-strong">{it.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* DIRECTORY */}
      <section aria-labelledby="dir-h" className="bg-card">
        <div className={`mx-auto max-w-[1200px] px-6 py-14 sm:py-16 ${TUTOR_CARD_OVERRIDES}`}>
          <SectionHead id="dir-h" title={directory.title} sub={directory.sub} />
          <div className="mt-10 grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {tutors.map((tu) => <TutorCard key={tu.slug} tutor={tu} />)}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-h" className="bg-canvas">
        <div className="mx-auto max-w-[820px] px-6 py-14 sm:py-16">
          <SectionHead id="faq-h" title={faq.title} sub={faq.sub} />
          <div className="mt-8 flex flex-col gap-3">
            {faq.items.map((item) => (
              <details key={item.q} className="group rounded-card border border-default bg-card p-4 sm:p-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-base font-bold text-ink ${FOCUS}`}>
                  {item.q}
                  <ChevronDown className="size-5 shrink-0 text-muted-strong transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                </summary>
                <p className="mt-3 text-base leading-relaxed text-muted-strong">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-canvas">
        <div className="mx-auto max-w-[900px] px-6 py-12 sm:py-16">
          <div className="rounded-panel border border-default bg-slate-100 p-6 text-center sm:p-8">
            <h2 className="font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">{cta.title}</h2>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted-strong">{cta.body}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <InnerCta href={cta.primaryHref} size="hero" arrow>{cta.primary}</InnerCta>
              <InnerCta href={cta.secondaryHref} variant="secondary" size="hero">{cta.secondary}</InnerCta>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

function SectionHead({ id, title, sub }: Readonly<{ id: string; title: string; sub: string }>) {
  return (
    <div className="text-center">
      <h2 id={id} className="font-heading text-2xl font-bold text-ink sm:text-3xl">{title}</h2>
      <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted">{sub}</p>
    </div>
  );
}
