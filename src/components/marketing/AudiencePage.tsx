import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  Sparkles, ArrowRight, Check, ChevronDown, BrainCircuit, GraduationCap, HeartHandshake,
  LineChart, Target, Users, Ban, Lock, Smile, SlidersHorizontal, Building2, ClipboardList,
  LifeBuoy, ShieldCheck, KeyRound, Accessibility, Database,
} from "lucide-react";
import { JsonLd } from "./JsonLd";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema, softwareApplicationSchema,
  breadcrumbSchema, faqSchema, serviceSchema,
} from "@/lib/seo";

export type AudienceNs = "families" | "schools" | "districts" | "specialEducation" | "iepIntegration";

const ICONS: Record<AudienceNs, { features: React.ComponentType<{ className?: string }>[]; band: React.ComponentType<{ className?: string }>[] }> = {
  families: {
    features: [BrainCircuit, GraduationCap, HeartHandshake, LineChart, Target, Users],
    band: [Ban, Lock, Smile, SlidersHorizontal],
  },
  schools: {
    features: [Building2, ClipboardList, Users, LineChart, HeartHandshake, LifeBuoy],
    band: [ShieldCheck, Lock, KeyRound, Accessibility, Database, BrainCircuit],
  },
  districts: {
    features: [Building2, KeyRound, LineChart, ShieldCheck, LifeBuoy, HeartHandshake],
    band: [ShieldCheck, Lock, KeyRound, Accessibility, Database, BrainCircuit],
  },
  specialEducation: {
    features: [BrainCircuit, Target, Smile, SlidersHorizontal, LineChart, Users],
    band: [Accessibility, SlidersHorizontal, Smile, Lock],
  },
  iepIntegration: {
    features: [Target, LineChart, ClipboardList, Users, Accessibility, Lock],
    band: [Target, LineChart, ClipboardList, Lock],
  },
};
const TINTS = [
  "bg-[#F3EEFE] text-primary", "bg-[#E6F7F4] text-teal-600", "bg-[#FEF7E6] text-amber-600",
  "bg-[#FCE7F3] text-pink-600", "bg-[#E8F0FE] text-sky-600", "bg-[#EAF6EC] text-emerald-600",
];
const AUDIENCE_LABEL: Record<AudienceNs, string> = {
  families: "Parents and caregivers",
  schools: "Schools and school districts",
  districts: "School districts",
  specialEducation: "Special education teams",
  iepIntegration: "IEP teams and case managers",
};

/** Shared generateMetadata for the audience pages. */
export async function audienceMetadata(ns: AudienceNs, path: string): Promise<Metadata> {
  const t = await getTranslations(`marketing.${ns}.meta`);
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: { canonical: path },
    openGraph: { type: "website", url: `${SITE_URL}${path}`, siteName: SITE_NAME, title, description, images: [{ url: "/assets/aivo-logo-purple.png", width: 1200, height: 630, alt: SITE_NAME }] },
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
  };
}

/** Enterprise For Families / For Schools page, driven by marketing.<ns> content. */
export async function AudiencePage({ ns, path }: { ns: AudienceNs; path: string }) {
  const t = await getTranslations(`marketing.${ns}`);
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string; ctaPrimary: string; ctaPrimaryHref: string; ctaSecondary: string; ctaSecondaryHref: string; trust: string; panelTitle?: string; highlights: { value: string; label: string }[] };
  const answer = t.raw("answer") as { eyebrow: string; q: string; a: string; facts: string[] };
  const features = t.raw("features") as { title: string; sub: string; items: { title: string; body: string }[] };
  const band = t.raw("band") as { dark: boolean; eyebrow: string; title: string; sub: string; items: { title: string; body: string }[]; links: { label: string; href: string }[] };
  const faq = t.raw("faq") as { title: string; sub: string; items: { q: string; a: string }[] };
  const cta = t.raw("cta") as { title: string; body: string; primary: string; primaryHref: string; secondary: string; secondaryHref: string };
  const icons = ICONS[ns];

  const graph = [
    organizationSchema(), websiteSchema(), softwareApplicationSchema(),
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
    breadcrumbSchema([{ name: "Home", path: "/" }, { name: t("breadcrumb"), path }]),
    serviceSchema({ name: `AIVO ${t("breadcrumb")}`, description: t("meta.description"), path, audience: AUDIENCE_LABEL[ns] }),
    faqSchema(faq.items),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_75%_80%_at_82%_8%,#E7DDFB_0%,transparent_55%)]">
        <div className="mx-auto max-w-[1200px] px-6 pb-16 pt-10 lg:pb-20">
          <nav aria-label="Breadcrumb" className="mb-7 text-[12.5px] font-bold text-[#8A82A0]">
            <Link href="/" className="hover:text-primary">Home</Link><span className="px-1.5">/</span>
            <span className="text-[#5B5470]">{t("breadcrumb")}</span>
          </nav>
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary-dark"><Sparkles className="size-3.5" aria-hidden /> {hero.eyebrow}</span>
              <h1 className="mt-4 font-heading text-[38px] font-bold leading-[1.08] tracking-[-0.5px] text-[#1C1733] sm:text-[50px]">{hero.title}</h1>
              <p className="mt-5 max-w-xl text-[17.5px] leading-relaxed text-[#5B5470]">{hero.sub}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={hero.ctaPrimaryHref} className="inline-flex items-center gap-2 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{hero.ctaPrimary} <ArrowRight className="size-[18px]" aria-hidden /></Link>
                <Link href={hero.ctaSecondaryHref} className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-[#E3D9F7] bg-white px-6 py-3.5 font-heading text-base font-semibold text-primary hover:bg-primary/5">{hero.ctaSecondary}</Link>
              </div>
              <p className="mt-5 text-[13px] text-[#8A82A0]">{hero.trust}</p>
            </div>
            {/* hero visual: highlight card */}
            <div className="relative">
              <img src="/assets/cloud-coach.png" alt="" aria-hidden className="absolute -right-3 -top-12 z-10 size-[84px] drop-shadow-[0_14px_22px_rgba(124,58,237,0.28)] sm:-right-6" />
              <div className="rounded-[26px] border border-[#EFE7DB] bg-white/95 p-6 shadow-[0_24px_60px_-28px_rgba(124,58,237,0.34)] backdrop-blur sm:p-7">
                <p className="mb-4 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#A8A2BC]">{hero.panelTitle ?? "Why families and schools choose AIVO"}</p>
                <div className="flex flex-col gap-3">
                  {hero.highlights.map((h, i) => (
                    <div key={h.label} className="flex items-center gap-4 rounded-2xl border border-subtle bg-white px-4 py-3">
                      <span className="font-heading text-[26px] font-bold leading-none text-primary">{h.value}</span>
                      <span className="text-[13.5px] font-semibold text-[#5B5470]">{h.label}</span>
                      <span className={`ml-auto size-2.5 rounded-full ${["bg-primary", "bg-teal-500", "bg-pink-500"][i % 3]}`} aria-hidden />
                    </div>
                  ))}
                </div>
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

      {/* FEATURES */}
      <section aria-labelledby="features-h" className="bg-[#FBFAFE]">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="features-h" title={features.title} sub={features.sub} />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.items.map((f, i) => {
              const Icon = icons.features[i] ?? icons.features[0];
              return (
                <div key={f.title} className="rounded-[20px] border border-default bg-white p-7 shadow-card transition hover:-translate-y-0.5 hover:shadow-purple">
                  <span className={`grid size-12 place-items-center rounded-2xl ${TINTS[i % TINTS.length]}`}><Icon className="size-6" aria-hidden /></span>
                  <h3 className="mt-4 font-heading text-lg font-bold text-ink">{f.title}</h3>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{f.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* BAND (dark for schools, light for families) */}
      <section aria-labelledby="band-h" className={band.dark ? "bg-[#1C1733] text-white" : "bg-white"}>
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="mx-auto max-w-2xl text-center">
            <p className={`text-[11px] font-extrabold uppercase tracking-[0.1em] ${band.dark ? "text-[#C4B5FD]" : "text-primary"}`}>{band.eyebrow}</p>
            <h2 id="band-h" className={`mt-2 font-heading text-[30px] font-bold sm:text-[34px] ${band.dark ? "text-white" : "text-ink"}`}>{band.title}</h2>
            <p className={`mx-auto mt-3 max-w-xl text-[16px] leading-relaxed ${band.dark ? "text-white/65" : "text-muted"}`}>{band.sub}</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {band.items.map((e, i) => {
              const Icon = icons.band[i] ?? icons.band[0];
              return (
                <div key={e.title} className={`flex gap-3.5 rounded-[18px] p-5 ${band.dark ? "border border-white/10 bg-white/[0.04]" : "border border-[#EFEAF8] bg-[#FBFAFE]"}`}>
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${band.dark ? "bg-white/10 text-white" : "bg-white text-primary shadow-card"}`}><Icon className="size-5" aria-hidden /></span>
                  <div>
                    <h3 className={`font-heading text-[15.5px] font-bold ${band.dark ? "text-white" : "text-ink"}`}>{e.title}</h3>
                    <p className={`mt-1.5 text-[13.5px] leading-relaxed ${band.dark ? "text-white/65" : "text-muted"}`}>{e.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
          {band.links?.length ? (
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {band.links.map((l) => (
                <Link key={l.href} href={l.href} className={`inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-[13.5px] font-extrabold transition ${band.dark ? "border border-white/25 text-white hover:bg-white/10" : "border border-[#E3D9F7] bg-white text-primary hover:bg-primary/5"}`}>{l.label} <ArrowRight className="size-4" aria-hidden /></Link>
              ))}
            </div>
          ) : null}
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
                  {item.q}<ChevronDown className="size-5 shrink-0 text-primary transition group-open:rotate-180" aria-hidden />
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
