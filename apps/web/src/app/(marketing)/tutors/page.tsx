import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Sparkles, ArrowRight, Check, ChevronDown, BrainCircuit, Gauge, HeartHandshake, LineChart } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { TutorCard } from "@/components/marketing/TutorCard";
import { TUTOR_COUNT } from "@/lib/tutors";
import { localizedTutors } from "@/lib/tutors-i18n";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema,
  softwareApplicationSchema, breadcrumbSchema, faqSchema, itemListSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/tutors";
const HOW_ICONS = [BrainCircuit, Gauge, HeartHandshake, LineChart];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.tutorsPage.meta");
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

export default async function TutorsPage() {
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
    itemListSchema("AIVO AI Tutors", tutors.map((tu) => ({ name: `${tu.name} — ${tu.subject}`, path: `/tutors/${tu.slug}`, description: tu.summary }))),
    faqSchema(faq.items),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_75%_80%_at_82%_8%,#E7DDFB_0%,transparent_55%)]">
        <div className="mx-auto max-w-[1200px] px-6 pb-16 pt-10 lg:pb-20">
          <nav aria-label="Breadcrumb" className="mb-7 text-[12.5px] font-bold text-[#8A82A0]">
            <Link href="/" className="hover:text-primary">{tc("home")}</Link>
            <span className="px-1.5">/</span>
            <span className="text-[#5B5470]">{t("breadcrumb")}</span>
          </nav>
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary-dark">
                <Sparkles className="size-3.5" aria-hidden /> {hero.eyebrow}
              </span>
              <h1 className="mt-4 font-heading text-[38px] font-bold leading-[1.08] tracking-[-0.5px] text-[#1C1733] sm:text-[50px]">{hero.title}</h1>
              <p className="mt-5 max-w-xl text-[17.5px] leading-relaxed text-[#5B5470]">{hero.sub}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={hero.ctaPrimaryHref} className="inline-flex items-center gap-2 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{hero.ctaPrimary} <ArrowRight className="size-[18px]" aria-hidden /></Link>
                <Link href={hero.ctaSecondaryHref} className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-[#E3D9F7] bg-white px-6 py-3.5 font-heading text-base font-semibold text-primary hover:bg-primary/5">{hero.ctaSecondary}</Link>
              </div>
              <p className="mt-5 text-[13px] text-[#8A82A0]">{hero.trust}</p>
            </div>

            {/* Hero visual: the tutor team */}
            <div className="relative">
              <img src="/assets/cloud-coach.png" alt="" aria-hidden className="absolute -right-3 -top-12 z-10 size-[84px] drop-shadow-[0_14px_22px_rgba(124,58,237,0.28)] sm:-right-6" />
              <div className="rounded-[26px] border border-[#EFE7DB] bg-white/95 p-6 shadow-[0_24px_60px_-28px_rgba(124,58,237,0.34)] backdrop-blur">
                <p className="mb-4 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#A8A2BC]">{tc("tutorTeamPanel")}</p>
                <div className="grid grid-cols-5 gap-2.5 sm:grid-cols-7">
                  {tutors.map((tu) => (
                    <span key={tu.slug} title={`${tu.name} · ${tu.subject}`} className="grid aspect-square place-items-center rounded-[12px] text-xl" style={{ background: tu.bg }}>
                      {tu.emoji}
                    </span>
                  ))}
                </div>
                <p className="mt-4 text-[12.5px] leading-snug text-[#5B5470]">{TUTOR_COUNT} subject tutors and a Cloud Coach, all teaching to one private Virtual Brain.</p>
              </div>
            </div>
          </div>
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

      {/* HOW THE TUTORS WORK TOGETHER */}
      <section aria-labelledby="how-h" className="bg-[#FBFAFE]">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="how-h" title={how.title} sub={how.sub} />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {how.items.map((it, i) => {
              const Icon = HOW_ICONS[i] ?? HOW_ICONS[0];
              return (
                <div key={it.title} className="rounded-[20px] border border-default bg-white p-6 shadow-card">
                  <span className="grid size-11 place-items-center rounded-2xl bg-[#F3EEFE] text-primary"><Icon className="size-[22px]" aria-hidden /></span>
                  <h3 className="mt-4 font-heading text-[16.5px] font-bold text-ink">{it.title}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted">{it.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* DIRECTORY */}
      <section aria-labelledby="dir-h" className="bg-white">
        <div className="mx-auto max-w-[1200px] px-6 py-16">
          <SectionHead id="dir-h" title={directory.title} sub={directory.sub} />
          <div className="mt-10 grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {tutors.map((tu) => <TutorCard key={tu.slug} tutor={tu} />)}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-h" className="bg-[#F4F1FB]">
        <div className="mx-auto max-w-[820px] px-6 py-16">
          <SectionHead id="faq-h" title={faq.title} sub={faq.sub} />
          <div className="mt-9 flex flex-col gap-3">
            {faq.items.map((item) => (
              <details key={item.q} className="group rounded-[16px] border border-[#EAE4F7] bg-white px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-[16.5px] font-bold text-[#1C1733]">
                  {item.q}
                  <ChevronDown className="size-5 shrink-0 text-primary transition group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-3 text-[15px] leading-[1.72] text-[#3A3553]">{item.a}</p>
              </details>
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

function SectionHead({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <div className="text-center">
      <h2 id={id} className="font-heading text-[30px] font-bold text-ink sm:text-[34px]">{title}</h2>
      <p className="mx-auto mt-3 max-w-xl text-[16px] leading-relaxed text-muted">{sub}</p>
    </div>
  );
}
