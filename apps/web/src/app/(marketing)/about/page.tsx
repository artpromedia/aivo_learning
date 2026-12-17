import { About } from "@/components/gate3/PublicPages";
import { CompanyAbout } from "@/components/public-site/CompanyAbout";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { ArrowRight, Check, Target, HeartHandshake, ShieldCheck, Users, Lightbulb, Accessibility } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { SectionHead } from "@/components/marketing/SectionHead";
import {
  SITE_URL, SITE_NAME, LEGAL_NAME, abs, websiteSchema, softwareApplicationSchema, breadcrumbSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/about";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.pages.about.meta");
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

export default async function AboutPage() {
  const t = await getTranslations("marketing.pages.about");
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const answer = t.raw("answer") as { eyebrow: string; q: string; a: string; facts: string[] };
  const principles = t.raw("principles") as { title: string; sub: string; items: { emoji: string; title: string; body: string }[] };
  const values = t.raw("values") as { title: string; sub: string; items: { emoji: string; title: string; body: string }[] };
  const team = t.raw("team") as { title: string; sub: string; members: { name: string; role: string; image: string; bio: string }[] };
  const cta = t.raw("cta") as { title: string; body: string; primary: string; primaryHref: string; secondary: string; secondaryHref: string };

  // Enriched Organization node for the About page (founders + founding date for entity/GEO clarity).
  const org = {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    legalName: LEGAL_NAME,
    url: SITE_URL,
    logo: abs("/assets/aivo-logo-purple.png"),
    description: "Aivo Learning is an AI-powered adaptive learning platform built for learners who benefit from personalized, sensory-aware support.",
    foundingDate: "2024",
    founder: team.members.filter((m) => /Co-Founder/i.test(m.role)).map((m) => ({ "@type": "Person", name: m.name, jobTitle: m.role })),
  };
  const graph = [
    org, websiteSchema(), softwareApplicationSchema(),
    {
      "@type": "AboutPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
  ];

  if (oneProductPublicSiteEnabled()) return <><JsonLd graph={graph} />{await CompanyAbout()}</>;
  const locale = await getLocale();
  if (locale === "en") return <><JsonLd graph={graph} /><About /></>;
  return (
    <MarketingSurface variant="editorial">
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-canvas">
        <div className="mx-auto max-w-[900px] px-6 pb-12 pt-10 text-center">
          <nav aria-label="Breadcrumb" className="mb-6 text-xs font-bold text-muted-strong">
            <Link href="/" className="hover:text-ink">{tc("home")}</Link><span className="px-1.5">/</span>
            <span aria-current="page" className="text-muted">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-surface px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-strong"><Target className="size-4" aria-hidden /> {hero.eyebrow}</span>
          <h1 className="mx-auto mt-4 max-w-[680px] font-heading text-4xl font-bold leading-[1.07] tracking-[-0.5px] text-ink sm:text-6xl">{hero.title}</h1>
          <p className="mx-auto mt-5 max-w-[680px] text-lg leading-relaxed text-muted">{hero.sub}</p>
        </div>
      </section>

      {/* GEO ANSWER */}
      <section aria-labelledby="answer-h" className="bg-white">
        <div className="mx-auto max-w-[1000px] px-6 py-14">
          <div className="rounded-lg border border-default bg-gradient-to-br from-[#FBFAFE] to-[#F4F1FB] p-7 sm:p-9">
            <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">{answer.eyebrow}</p>
            <h2 id="answer-h" className="mt-2 font-heading text-2xl font-bold text-ink">{answer.q}</h2>
            <p className="mt-3 text-base leading-[1.75] text-[#3A3553]">{answer.a}</p>
            <ul className="mt-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {answer.facts.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm font-semibold text-[#3A3553]">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="size-3 text-emerald-600" strokeWidth={2.6} aria-hidden /></span>{f}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* PRINCIPLES */}
      <section aria-labelledby="prin-h" className="bg-canvas">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="prin-h" title={principles.title} sub={principles.sub} />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {principles.items.map((p, i) => (
              <div key={p.title} className="rounded-lg border border-default bg-white p-7 text-center transition hover:-translate-y-0.5 hover:shadow-card">
                <div className="mx-auto grid size-14 place-items-center rounded-lg bg-surface text-2xl">{React.createElement([Target, Accessibility, Lightbulb][i % 3], { className: "size-6 text-action", "aria-hidden": true })}</div>
                <h3 className="mt-4 font-heading text-lg font-bold text-ink">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* VALUES */}
      <section aria-labelledby="val-h" className="bg-white">
        <div className="mx-auto max-w-[1000px] px-6 py-16">
          <SectionHead id="val-h" title={values.title} sub={values.sub} />
          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {values.items.map((v, i) => (
              <div key={v.title} className="flex gap-4 rounded-lg border border-default bg-canvas p-6">
                <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-white text-2xl">{React.createElement([HeartHandshake, ShieldCheck, Users, Lightbulb][i % 4], { className: "size-6 text-action", "aria-hidden": true })}</div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-ink">{v.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{v.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LEADERSHIP */}
      <section aria-labelledby="team-h" className="bg-canvas">
        <div className="mx-auto max-w-[1000px] px-6 py-16">
          <SectionHead id="team-h" title={team.title} sub={team.sub} />
          <div className="mt-10 flex flex-col gap-6">
            {team.members.map((m, i) => (
              <div key={m.name} className={`flex flex-col gap-6 overflow-hidden rounded-lg border border-default bg-white sm:flex-row ${i % 2 ? "sm:flex-row-reverse" : ""}`}>
                <div className="relative h-64 w-full shrink-0 bg-surface sm:h-auto sm:w-64">
                  <img src={m.image} alt={m.name} className="h-full w-full object-cover object-top" />
                </div>
                <div className="flex flex-1 flex-col justify-center p-7 sm:p-8">
                  <div className="flex items-center gap-3">
                    <span className="h-7 w-1.5 rounded-full bg-gradient-primary-br" aria-hidden />
                    <h3 className="font-heading text-xl font-bold text-ink">{m.name}</h3>
                  </div>
                  <p className="mt-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-strong">{m.role}</p>
                  <p className="mt-3 text-sm leading-[1.7] text-[#3A3553]">{m.bio}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-ink">
        <div className="mx-auto max-w-[900px] px-6 py-16 text-center text-white">
          <h2 className="font-heading text-3xl font-bold leading-tight text-white sm:text-4xl">{cta.title}</h2>
          <p className="mx-auto mt-3 max-w-xl text-lg leading-relaxed text-white/85">{cta.body}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href={cta.primaryHref} className="inline-flex items-center gap-2 rounded-pill bg-white px-7 py-3.5 font-heading text-lg font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink">{cta.primary} <ArrowRight className="size-[18px]" aria-hidden /></Link>
            <Link href={cta.secondaryHref} className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-white/40 px-7 py-3.5 font-heading text-lg font-semibold text-white hover:bg-white/10">{cta.secondary}</Link>
          </div>
        </div>
      </section>
    </>
    </MarketingSurface>
  );
}
