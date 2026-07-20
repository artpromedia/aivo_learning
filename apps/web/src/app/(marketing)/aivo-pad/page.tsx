import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import {
  Lock, ShieldCheck, Accessibility, BatteryFull, EyeOff, ShieldHalf, ArrowRight,
  Building2, Boxes, BadgeDollarSign, LayoutDashboard, Sparkles,
} from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { SectionHead } from "@/components/marketing/SectionHead";
import { NewsletterForm } from "@/components/marketing/NewsletterForm";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema,
  breadcrumbSchema, faqSchema, localizedAlternates,
} from "@/lib/seo";
import { ogLocale } from "@/i18n/config";

/**
 * AIVO Pad product page. Honesty contract with the codebase: every behavior
 * promised here exists — Lesson Lock (apps/mobile Lock Task + lock_sessions
 * backend), teacher/parent override passcode, admin console unlock, session
 * time cap, MDM Single App Mode for managed iPads. Availability is
 * PRE-ORDER ONLY; no copy claims the Pad is shipping.
 */

const FEATURE_ICONS = [Lock, EyeOff, Accessibility, ShieldHalf, BatteryFull, ShieldCheck];
const SCHOOL_ICONS = [Boxes, Building2, BadgeDollarSign, LayoutDashboard];
const FEATURE_TINTS = [
  "bg-[#F3EEFE] text-primary", "bg-[#E6F7F4] text-teal-600", "bg-[#FEF7E6] text-amber-600",
  "bg-[#FCE7F3] text-pink-600", "bg-[#E8F0FE] text-sky-600", "bg-[#EAF6EC] text-emerald-600",
];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.aivoPad.meta");
  const locale = await getLocale();
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates("/aivo-pad"),
    openGraph: { type: "website", locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US", url: `${SITE_URL}/aivo-pad`, siteName: SITE_NAME, title, description, images: [{ url: "/assets/aivo-logo-purple.png", width: 1200, height: 630, alt: SITE_NAME }] },
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
  };
}

export default async function AivoPadPage() {
  const t = await getTranslations("marketing.aivoPad");
  const tc = await getTranslations("marketing.common");

  const features = t.raw("features.items") as { title: string; body: string }[];
  const specs = t.raw("specs.items") as { label: string; value: string }[];
  const schoolItems = t.raw("schools.items") as { title: string; body: string }[];
  const faq = t.raw("faq.items") as { q: string; a: string }[];
  const chips = t.raw("hero.chips") as string[];

  const graph = [
    organizationSchema(),
    websiteSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/aivo-pad#webpage`,
      url: `${SITE_URL}/aivo-pad`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/assets/aivo-logo-purple.png"),
    },
    // Product node — PreOrder availability, deliberately NOT InStock.
    {
      "@type": "Product",
      name: "AIVO Pad",
      description: t("meta.description"),
      url: `${SITE_URL}/aivo-pad`,
      brand: { "@id": `${SITE_URL}/#organization` },
      category: "Educational tablet",
      offers: {
        "@type": "Offer",
        price: "299",
        priceCurrency: "USD",
        availability: "https://schema.org/PreOrder",
        url: `${SITE_URL}/aivo-pad`,
        description: t("hero.preorderNote"),
      },
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: "/aivo-pad" }]),
    faqSchema(faq),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_80%_90%_at_85%_10%,#E5DBFB_0%,transparent_55%)]">
        <div aria-hidden className="pointer-events-none absolute inset-0 [background:radial-gradient(circle_at_12%_18%,#E3F5F0_0%,transparent_38%)]" />
        <div className="relative mx-auto grid max-w-[1200px] items-center gap-10 px-6 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary-dark ring-1 ring-primary/10">
              <Lock className="size-3.5" aria-hidden /> {t("hero.badge")}
            </span>
            <h1 className="mt-4 font-heading text-[42px] font-bold leading-[1.08] tracking-[-0.5px] text-[#1C1733] sm:text-[54px]">
              {t("hero.title")} <span className="text-primary">{t("hero.titleAccent")}</span>
            </h1>
            <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-[#5B5470]">{t("hero.sub")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#preorder" className="inline-flex items-center gap-2 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple transition hover:shadow-purple-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                {t("hero.preorder")} <ArrowRight className="size-[18px]" aria-hidden />
              </a>
              <a href="#features" className="inline-flex items-center gap-2 rounded-pill border border-[#D9D2EC] bg-white px-6 py-3.5 font-heading text-base font-semibold text-[#3D3564] transition hover:bg-[#F7F5FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                {t("hero.secondary")}
              </a>
            </div>
            <p className="mt-4 max-w-xl text-[13px] text-[#8A82A0]">{t("hero.preorderNote")}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {chips.map((c) => <span key={c} className="rounded-pill bg-[#F4F1FB] px-2.5 py-1 text-[10.5px] font-extrabold tracking-wide text-[#6B5E9E]">{c}</span>)}
            </div>
          </div>

          {/* Pad mockup — a stylized tablet running a locked lesson */}
          <div className="relative mx-auto w-full max-w-[440px]">
            <div className="pointer-events-none absolute -right-3 -top-6 z-20 inline-flex items-center gap-1.5 rounded-pill bg-[#0F172A] px-3.5 py-2 text-[12px] font-extrabold text-white shadow-[0_14px_30px_-12px_rgba(15,23,42,0.55)]">
              🔒 {t("hero.mock.lockPill")}
            </div>
            <div className="rounded-[30px] border-[10px] border-[#1C1733] bg-[#1C1733] shadow-[0_34px_80px_-32px_rgba(28,23,51,0.6)]">
              <div className="rounded-[20px] bg-white p-5">
                <div className="flex items-center gap-3">
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/12 font-heading text-base font-bold text-primary" aria-hidden>J</div>
                  <div>
                    <div className="font-heading text-[15.5px] font-bold text-ink">{t("hero.mock.greeting")}</div>
                    <div className="text-[12px] text-muted">{t("hero.mock.step")}</div>
                  </div>
                </div>
                <div className="mt-4 space-y-2.5">
                  {(["78%", "52%", "90%"] as const).map((w, i) => (
                    <div key={w} className="h-2.5 overflow-hidden rounded-full bg-[#EFEAF8]">
                      <div className={`h-full rounded-full ${i === 1 ? "bg-teal-500" : "bg-primary"}`} style={{ width: w }} />
                    </div>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  {["b l e n d", "s o u n d"].map((word) => (
                    <div key={word} className="rounded-xl border border-subtle bg-[#FBFAFE] px-3 py-4 text-center font-heading text-[15px] font-bold tracking-[0.2em] text-ink">{word}</div>
                  ))}
                </div>
                <p className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-[12.5px] leading-relaxed text-teal-800">{t("hero.mock.note")}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURE GRID — Lesson Lock first */}
      <section id="features" aria-labelledby="pad-features" className="bg-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="pad-features" eyebrow={t("features.eyebrow")} title={t("features.title")} sub={t("features.sub")} />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => {
              const Icon = FEATURE_ICONS[i] ?? Lock;
              return (
                <div key={f.title} className={`rounded-[22px] border border-[#EFEAF8] p-7 shadow-card ${i === 0 ? "bg-gradient-to-br from-[#F6F2FE] to-white ring-1 ring-primary/15 sm:col-span-2 lg:col-span-1" : "bg-white"}`}>
                  <span className={`grid size-12 place-items-center rounded-2xl ${FEATURE_TINTS[i % FEATURE_TINTS.length]}`}><Icon className="size-6" aria-hidden /></span>
                  <h3 className="mt-4 font-heading text-lg font-bold text-ink">{f.title}</h3>
                  <p className="mt-2 text-[14px] leading-relaxed text-muted">{f.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SPECS BAND */}
      <section aria-labelledby="pad-specs" className="bg-[#1C1733] text-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#C4B5FD]">{t("specs.eyebrow")}</p>
            <h2 id="pad-specs" className="mt-2 font-heading text-[30px] font-bold text-white sm:text-[34px]">{t("specs.title")}</h2>
          </div>
          <dl className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {specs.map((s) => (
              <div key={s.label} className="rounded-[18px] border border-white/10 bg-white/[0.04] p-5">
                <dt className="text-[11.5px] font-extrabold uppercase tracking-wide text-white/50">{s.label}</dt>
                <dd className="mt-1.5 font-heading text-[15.5px] font-bold text-white">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* FOR SCHOOLS */}
      <section aria-labelledby="pad-schools" className="bg-[#FBFAFE]">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="pad-schools" eyebrow={t("schools.eyebrow")} title={t("schools.title")} sub={t("schools.sub")} />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {schoolItems.map((item, i) => {
              const Icon = SCHOOL_ICONS[i] ?? Building2;
              return (
                <div key={item.title} className="rounded-[18px] border border-[#EFEAF8] bg-white p-5 shadow-card">
                  <span className="grid size-10 place-items-center rounded-xl bg-[#F3EEFE] text-primary"><Icon className="size-5" aria-hidden /></span>
                  <h3 className="mt-3 font-heading text-[15.5px] font-bold text-ink">{item.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{item.body}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-8 text-center">
            <Link href="/contact" className="inline-flex items-center gap-1.5 rounded-pill border border-[#D9D2EC] bg-white px-5 py-2.5 text-[14px] font-extrabold text-[#3D3564] transition hover:bg-[#F7F5FC]">
              {t("schools.cta")} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby="pad-faq" className="bg-white">
        <div className="mx-auto max-w-[860px] px-6 py-16">
          <SectionHead id="pad-faq" title={t("faq.title")} />
          <div className="mt-8 grid gap-3">
            {faq.map((item) => (
              <details key={item.q} className="group rounded-[16px] border border-[#EFEAF8] bg-[#FBFAFE] p-5 open:bg-white">
                <summary className="cursor-pointer list-none font-heading text-[15.5px] font-bold text-ink marker:content-none">
                  {item.q}
                </summary>
                <p className="mt-2.5 text-[14px] leading-relaxed text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* PRE-ORDER CTA */}
      <section id="preorder" aria-labelledby="pad-preorder" className="relative overflow-hidden bg-gradient-to-br from-primary to-primary-dark">
        <div className="mx-auto max-w-[720px] px-6 py-16 text-center">
          <span className="inline-flex items-center gap-2 rounded-pill bg-white/15 px-3.5 py-1.5 text-[12px] font-extrabold text-white">
            <Sparkles className="size-3.5" aria-hidden /> {t("hero.badge")}
          </span>
          <h2 id="pad-preorder" className="mt-4 font-heading text-[30px] font-bold text-white sm:text-[36px]">{t("cta.title")}</h2>
          <p className="mx-auto mt-3 max-w-xl text-[15.5px] leading-relaxed text-white/80">{t("cta.sub")}</p>
          <div className="mx-auto mt-6 max-w-md text-left">
            <NewsletterForm source="aivo-pad-preorder" />
          </div>
        </div>
      </section>
    </>
  );
}
