import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Check } from "lucide-react";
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
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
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
    description: "AIVO Learning is an AI-powered adaptive learning platform built for neurodiverse K–12 learners.",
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

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_70%_75%_at_50%_0%,#EEE7FC_0%,transparent_60%)]">
        <div className="mx-auto max-w-[900px] px-6 pb-12 pt-10 text-center">
          <nav aria-label="Breadcrumb" className="mb-6 text-[12.5px] font-bold text-[#8A82A0]">
            <Link href="/" className="hover:text-primary">{tc("home")}</Link><span className="px-1.5">/</span>
            <span className="text-[#5B5470]">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold uppercase tracking-wide text-primary-dark">🎯 {hero.eyebrow}</span>
          <h1 className="mx-auto mt-4 max-w-[680px] font-heading text-[40px] font-bold leading-[1.07] tracking-[-0.5px] text-[#1C1733] sm:text-[52px]">{hero.title}</h1>
          <p className="mx-auto mt-5 max-w-[680px] text-[17.5px] leading-relaxed text-[#5B5470]">{hero.sub}</p>
        </div>
      </section>

      {/* GEO ANSWER */}
      <section aria-labelledby="answer-h" className="bg-white">
        <div className="mx-auto max-w-[1000px] px-6 py-14">
          <div className="rounded-[24px] border border-[#EAE4F7] bg-gradient-to-br from-[#FBFAFE] to-[#F4F1FB] p-7 sm:p-9">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-primary">{answer.eyebrow}</p>
            <h2 id="answer-h" className="mt-2 font-heading text-[24px] font-bold text-[#1C1733] sm:text-[27px]">{answer.q}</h2>
            <p className="mt-3 text-[16.5px] leading-[1.75] text-[#3A3553]">{answer.a}</p>
            <ul className="mt-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {answer.facts.map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-[14.5px] font-semibold text-[#3A3553]">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="size-3 text-emerald-600" strokeWidth={2.6} aria-hidden /></span>{f}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* PRINCIPLES */}
      <section aria-labelledby="prin-h" className="bg-[#FBFAFE]">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="prin-h" title={principles.title} sub={principles.sub} />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {principles.items.map((p) => (
              <div key={p.title} className="rounded-[20px] border border-default bg-white p-7 text-center shadow-card transition hover:-translate-y-0.5 hover:shadow-purple">
                <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#F4F1FB] text-2xl">{p.emoji}</div>
                <h3 className="mt-4 font-heading text-lg font-bold text-ink">{p.title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{p.body}</p>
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
            {values.items.map((v) => (
              <div key={v.title} className="flex gap-4 rounded-[20px] border border-[#EFEAF8] bg-[#FBFAFE] p-6">
                <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-2xl shadow-card">{v.emoji}</div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-ink">{v.title}</h3>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{v.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LEADERSHIP */}
      <section aria-labelledby="team-h" className="bg-[#FBFAFE]">
        <div className="mx-auto max-w-[1000px] px-6 py-16">
          <SectionHead id="team-h" title={team.title} sub={team.sub} />
          <div className="mt-10 flex flex-col gap-6">
            {team.members.map((m, i) => (
              <div key={m.name} className={`flex flex-col gap-6 overflow-hidden rounded-[22px] border border-[#EFEAF8] bg-white shadow-card sm:flex-row ${i % 2 ? "sm:flex-row-reverse" : ""}`}>
                <div className="relative h-64 w-full shrink-0 bg-[#F4F1FB] sm:h-auto sm:w-64">
                  <img src={m.image} alt={m.name} className="h-full w-full object-cover object-top" />
                </div>
                <div className="flex flex-1 flex-col justify-center p-7 sm:p-8">
                  <div className="flex items-center gap-3">
                    <span className="h-7 w-1.5 rounded-full bg-gradient-primary-br" aria-hidden />
                    <h3 className="font-heading text-[22px] font-bold text-ink">{m.name}</h3>
                  </div>
                  <p className="mt-1.5 text-[12.5px] font-extrabold uppercase tracking-wide text-primary">{m.role}</p>
                  <p className="mt-3 text-[14.5px] leading-[1.7] text-[#3A3553]">{m.bio}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-gradient-to-r from-primary to-primary-dark">
        <div className="mx-auto max-w-[900px] px-6 py-16 text-center text-white">
          <h2 className="font-heading text-[34px] font-bold leading-tight text-white sm:text-[38px]">{cta.title}</h2>
          <p className="mx-auto mt-3 max-w-xl text-[17px] leading-relaxed text-white/85">{cta.body}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href={cta.primaryHref} className="inline-flex items-center gap-2 rounded-pill bg-white px-7 py-3.5 font-heading text-[17px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary">{cta.primary} <ArrowRight className="size-[18px]" aria-hidden /></Link>
            <Link href={cta.secondaryHref} className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-white/40 px-7 py-3.5 font-heading text-[17px] font-semibold text-white hover:bg-white/10">{cta.secondary}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
