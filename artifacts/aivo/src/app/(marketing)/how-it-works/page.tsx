import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  ClipboardList, BrainCircuit, GraduationCap, LineChart, Eye, Target, ShieldCheck,
  Lock, KeyRound, Accessibility, Users, Database, Building2, ClipboardCheck,
  Sparkles, ArrowRight, Check, ChevronDown,
} from "lucide-react";
import { GovernedClaim } from "@/components/marketing/GovernedClaim";
import { JsonLd } from "@/components/marketing/JsonLd";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema,
  softwareApplicationSchema, breadcrumbSchema, faqSchema, howToSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/how-it-works";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.how.meta");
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

// Icon sets, kept parallel to the ordered content arrays in messages/en.json.
const STEP_ICONS = [ClipboardList, BrainCircuit, GraduationCap, LineChart];
const PILLAR_ICONS = [BrainCircuit, GraduationCap, Eye, Target, LineChart, ShieldCheck];
const FLOW_ICONS = [ClipboardCheck, Sparkles, Lock, ShieldCheck];
const ENTERPRISE_ICONS = [ShieldCheck, Lock, KeyRound, Accessibility, Users, Database];
const AUDIENCE_ICONS = [Users, GraduationCap, Building2];
const TINTS = [
  "bg-brand-wash text-primary",
  "bg-[#E6F7F4] text-teal-600",
  "bg-[#FEF7E6] text-amber-600",
  "bg-[#FCE7F3] text-pink-600",
  "bg-[#E8F0FE] text-sky-600",
  "bg-[#EAF6EC] text-emerald-600",
];

export default async function HowItWorksPage() {
  const t = await getTranslations("marketing.how");
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as {
    eyebrow: string; title: string; sub: string; ctaPrimary: string; ctaPrimaryHref: string;
    ctaSecondary: string; ctaSecondaryHref: string; trust: string; chips: string[];
    flow: { label: string; note: string }[];
  };
  const answer = t.raw("answer") as { eyebrow: string; q: string; a: string; facts: string[] };
  const stats = t.raw("stats") as { value: string; label: string }[];
  const steps = t.raw("steps") as { title: string; sub: string; items: { title: string; body: string; detail: string; outcome: string }[] };
  const pillars = t.raw("pillars") as { title: string; sub: string; items: { title: string; body: string }[] };
  const flow = t.raw("flow") as { title: string; sub: string; steps: { title: string; body: string }[] };
  const enterprise = t.raw("enterprise") as { eyebrow: string; title: string; sub: string; items: { title: string; body: string }[]; links: { label: string; href: string }[] };
  const audiences = t.raw("audiences") as { title: string; sub: string; items: { title: string; body: string; href: string; cta: string }[] };
  const faq = t.raw("faq") as { title: string; sub: string; items: { q: string; a: string }[] };
  const cta = t.raw("cta") as { title: string; body: string; primary: string; primaryHref: string; secondary: string; secondaryHref: string };

  const graph = [
    organizationSchema(),
    websiteSchema(),
    softwareApplicationSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/assets/aivo-logo-purple.png"),
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
    howToSchema({
      name: steps.title,
      description: steps.sub,
      steps: steps.items.map((s) => ({ title: s.title, text: `${s.body} ${s.detail}` })),
    }),
    faqSchema(faq.items),
  ];

  return (
    <MarketingSurface variant="editorial">
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-canvas">
        <div className="mx-auto max-w-[1200px] px-6 pb-16 pt-10 lg:pb-20">
          <nav aria-label="Breadcrumb" className="mb-7 text-xs font-bold text-muted-strong">
            <Link href="/" className="hover:text-ink">{tc("home")}</Link>
            <span className="px-1.5">/</span>
            <span aria-current="page" className="text-muted">{t("breadcrumb")}</span>
          </nav>

          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-pill bg-surface px-3.5 py-1.5 text-xs font-extrabold text-muted-strong">
                <Sparkles className="size-3.5" aria-hidden /> {hero.eyebrow}
              </span>
              <h1 className="mt-4 font-heading text-4xl font-bold leading-[1.08] tracking-[-0.5px] text-ink sm:text-5xl">
                {hero.title}
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">{hero.sub}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={hero.ctaPrimaryHref} className="inline-flex items-center gap-2 rounded-pill bg-ink px-6 py-3.5 font-heading text-base font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2">{hero.ctaPrimary} <ArrowRight className="size-[18px]" aria-hidden /></Link>
                <Link href={hero.ctaSecondaryHref} className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-default bg-white px-6 py-3.5 font-heading text-base font-semibold text-ink hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">{hero.ctaSecondary}</Link>
              </div>
              <p className="mt-5 flex items-start gap-2 text-sm text-muted-strong"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {hero.trust}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {hero.chips.map((c) => <span key={c} className="rounded-pill bg-surface px-2.5 py-1 text-xs font-extrabold tracking-wide text-muted-strong">{c}</span>)}
              </div>
            </div>

            {/* Hero visual: the adaptation pipeline */}
            <div className="relative">
              <img src="/assets/cloud-coach.png" alt="" aria-hidden className="absolute -right-3 -top-12 z-10 size-[84px] drop-shadow-[0_14px_22px_rgb(var(--brand-600-rgb)/0.28)] sm:-right-6" />
              <div className="rounded-lg border border-[#EFE7DB] bg-white/95 p-6 shadow-[0_24px_60px_-28px_rgb(var(--brand-600-rgb)/0.34)] backdrop-blur sm:p-7">
                <p className="mb-5 text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">{tc("sessionAdaptsPanel")}</p>
                <ol className="relative flex flex-col gap-3.5">
                  <span aria-hidden className="absolute left-[23px] top-6 bottom-6 w-px bg-gradient-to-b from-primary/30 via-primary/20 to-transparent" />
                  {hero.flow.map((f, i) => {
                    const Icon = STEP_ICONS[i] ?? STEP_ICONS[0];
                    return (
                      <li key={f.label} className="relative flex items-center gap-3.5">
                        <span className={`grid size-12 shrink-0 place-items-center rounded-lg ${TINTS[i % TINTS.length]} ring-4 ring-white`}><Icon className="size-[22px]" aria-hidden /></span>
                        <div className="min-w-0 flex-1 rounded-lg border border-subtle bg-white px-4 py-2.5">
                          <div className="font-heading text-base font-bold text-ink">{f.label}</div>
                          <div className="text-xs text-muted">{f.note}</div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* GEO ANSWER BLOCK */}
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

          {/* STAT BAND */}
          <dl className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="rounded-lg border border-subtle bg-white p-5 text-center">
                <dt className="sr-only">{s.label}</dt>
                <dd>
                  <div className="font-heading text-2xl font-bold leading-none text-primary">{s.value}</div>
                  <div className="mt-2 text-xs leading-snug text-muted">{s.label}</div>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* STEPS — the HowTo timeline */}
      <section aria-labelledby="steps-h" className="bg-canvas">
        <div className="mx-auto max-w-[1000px] px-6 py-16">
          <SectionHead id="steps-h" title={steps.title} sub={steps.sub} />
          <ol className="relative mt-10 flex flex-col gap-5">
            <span aria-hidden className="absolute left-[27px] top-8 bottom-8 hidden w-px bg-[#E3D9F7] sm:block" />
            {steps.items.map((s, i) => {
              const Icon = STEP_ICONS[i] ?? STEP_ICONS[0];
              return (
                <li key={s.title} className="relative flex flex-col gap-4 sm:flex-row sm:gap-6">
                  <div className="flex items-center gap-3 sm:flex-col">
                    <span className="relative z-10 grid size-14 shrink-0 place-items-center rounded-lg bg-gradient-primary-br font-heading text-xl font-bold text-white shadow-purple ring-4 ring-[#FBFAFE]">{i + 1}</span>
                  </div>
                  <div className="flex-1 rounded-lg border border-default bg-white p-6 sm:p-7">
                    <div className="flex items-start gap-3">
                      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${TINTS[i % TINTS.length]}`}><Icon className="size-5" aria-hidden /></span>
                      <h3 className="mt-0.5 font-heading text-xl font-bold text-ink">{s.title}</h3>
                    </div>
                    <p className="mt-3 text-base leading-[1.7] text-[#3A3553]">{s.body}</p>
                    <p className="mt-2 text-sm leading-[1.7] text-[#6B6383]">{s.detail}</p>
                    <span className="mt-4 inline-flex items-center gap-1.5 rounded-pill bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-700"><Check className="size-3.5" strokeWidth={2.6} aria-hidden /> {s.outcome}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* PILLARS */}
      <section aria-labelledby="pillars-h" className="bg-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="pillars-h" title={pillars.title} sub={pillars.sub} />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {pillars.items.map((p, i) => {
              const Icon = PILLAR_ICONS[i] ?? PILLAR_ICONS[0];
              return (
                <div key={p.title} className="rounded-lg border border-default bg-card p-7 transition hover:-translate-y-0.5 hover:shadow-card">
                  <span className={`grid size-12 place-items-center rounded-lg ${TINTS[i % TINTS.length]}`}><Icon className="size-6" aria-hidden /></span>
                  <h3 className="mt-4 font-heading text-lg font-bold text-ink">{p.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{p.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* DATA FLOW */}
      <section aria-labelledby="flow-h" className="bg-ink text-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="text-center">
            <h2 id="flow-h" className="font-heading text-2xl font-bold text-white sm:text-3xl">{flow.title}</h2>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-white/65">{flow.sub}</p>
          </div>
          <ol className="mt-10 grid gap-5 md:grid-cols-4">
            {flow.steps.map((f, i) => {
              const Icon = FLOW_ICONS[i] ?? FLOW_ICONS[0];
              return (
                <li key={f.title} className="relative rounded-lg border border-white/10 bg-white/[0.04] p-6">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white/10 text-white"><Icon className="size-[22px]" aria-hidden /></span>
                    <span className="font-heading text-sm font-bold text-white/50">0{i + 1}</span>
                  </div>
                  <h3 className="mt-4 font-heading text-base font-bold text-white">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/65">{f.body}</p>
                </li>
              );
            })}
          </ol>
          <div className="mx-auto mt-10 max-w-2xl rounded-lg border border-white/15 bg-white/[0.05] p-5 text-center">
            <GovernedClaim claimId="model-disclosure" className="text-sm leading-relaxed text-white/80" />
            <GovernedClaim claimId="no-emotion-inference" className="mt-3 text-sm leading-relaxed text-white/80" />
          </div>
        </div>
      </section>

      {/* ENTERPRISE */}
      <section aria-labelledby="ent-h" className="bg-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">{enterprise.eyebrow}</p>
            <h2 id="ent-h" className="mt-2 font-heading text-2xl font-bold text-ink sm:text-3xl">{enterprise.title}</h2>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted">{enterprise.sub}</p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {enterprise.items.map((e, i) => {
              const Icon = ENTERPRISE_ICONS[i] ?? ENTERPRISE_ICONS[0];
              return (
                <div key={e.title} className="flex gap-4 rounded-lg border border-default bg-canvas p-6">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-primary"><Icon className="size-[22px]" aria-hidden /></span>
                  <div>
                    <h3 className="font-heading text-base font-bold text-ink">{e.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">{e.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {enterprise.links.map((l) => (
              <Link key={l.href} href={l.href} className="inline-flex items-center gap-1.5 rounded-pill border border-default bg-white px-4 py-2 text-sm font-extrabold text-ink transition hover:bg-surface-hover">{l.label} <ArrowRight className="size-4" aria-hidden /></Link>
            ))}
          </div>
        </div>
      </section>

      {/* AUDIENCES */}
      <section aria-labelledby="aud-h" className="bg-surface">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="aud-h" title={audiences.title} sub={audiences.sub} />
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {audiences.items.map((a, i) => {
              const Icon = AUDIENCE_ICONS[i] ?? AUDIENCE_ICONS[0];
              return (
                <Link key={a.title} href={a.href} className="group rounded-lg border border-default bg-white p-7 transition hover:-translate-y-0.5 hover:shadow-card">
                  <span className={`grid size-12 place-items-center rounded-lg ${TINTS[i % TINTS.length]}`}><Icon className="size-6" aria-hidden /></span>
                  <h3 className="mt-4 font-heading text-lg font-bold text-ink">{a.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{a.body}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-extrabold text-ink group-hover:underline">{a.cta} <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden /></span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-h" className="bg-white">
        <div className="mx-auto max-w-[820px] px-6 py-16">
          <SectionHead id="faq-h" title={faq.title} sub={faq.sub} />
          <div className="mt-9 flex flex-col gap-3">
            {faq.items.map((item) => (
              <details key={item.q} className="group rounded-lg border border-default bg-canvas px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-base font-bold text-ink">
                  {item.q}
                  <ChevronDown className="size-5 shrink-0 text-ink transition group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-3 text-base leading-[1.72] text-[#3A3553]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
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

function SectionHead({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <div className="text-center">
      <h2 id={id} className="font-heading text-2xl font-bold text-ink sm:text-3xl">{title}</h2>
      <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted">{sub}</p>
    </div>
  );
}
