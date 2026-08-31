import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Check, ArrowRight, ChevronDown, Home, Users, Sparkles, Building2, Target } from "lucide-react";
import { PLAN_CATALOG_VERSION, ADDON_CATALOG_VERSION, isPlanId, isSelfServePlan } from "@aivo/billing-entitlements";
import { JsonLd } from "@/components/marketing/JsonLd";
import { HouseholdSavingsSection } from "@/components/marketing/HouseholdEstimator";
import { appHostUrl } from "@/lib/marketing-links";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema, softwareApplicationSchema,
  breadcrumbSchema, faqSchema, pricingProductSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/pricing";
const TIER_ICONS = [Home, Users, Sparkles, Building2];

interface Tier { name: string; plan?: string; for: string; price: string; per: string; features: string[]; cta: string; featured: boolean; contact?: boolean }

/**
 * The AIVO Focus add-on card. Rendered BELOW the plan tiers, never as a 4th
 * pricing column: add-ons are independent per-learner subscriptions, not
 * plans. The price string in every locale is pinned to
 * @aivo/billing-entitlements ADDON_CATALOG (amountCents) by
 * src/i18n/__tests__/pricing-catalog-drift.test.ts — never hardcode it here.
 */
interface AddOnCard { id: string; eyebrow: string; name: string; tagline: string; description: string; price: string; per: string; statements: string[]; cta: string; learnMore: string }

/**
 * CTA target for a tier. The i18n catalogs carry a locale-independent `plan`
 * id ("free" | "pro" | "premium") so signup preselects the plan the parent
 * clicked; anything unexpected falls back to a plain /signup. Prices shown in
 * the tier cards come from the message catalogs and are pinned to
 * @aivo/billing-entitlements PLAN_CATALOG by src/i18n/__tests__/pricing-catalog-drift.test.ts.
 */
function tierHref(tier: Tier): string {
  if (tier.contact) return "/contact";
  const plan = tier.plan ?? "";
  // Signup lives on the app host only (contract 02/D3): absolute links, not
  // relative paths that would 308 through the middleware.
  if (isPlanId(plan) && (plan === "free" || isSelfServePlan(plan))) {
    return appHostUrl(`/signup?plan=${plan}`);
  }
  return appHostUrl("/signup");
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.pricing.meta");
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

export default async function PricingPage() {
  const t = await getTranslations("marketing.pricing");
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const answer = t.raw("answer") as { eyebrow: string; q: string; a: string; facts: string[] };
  const tiers = t.raw("tiers") as Tier[];
  const addon = t.raw("addon") as AddOnCard;
  const includes = t.raw("includes") as { title: string; sub: string; items: string[] };
  const faq = t.raw("faq") as { title: string; sub: string; items: { q: string; a: string }[] };
  const finalCta = t.raw("finalCta") as { title: string; body: string; primary: string; primaryHref: string; secondary: string; secondaryHref: string };

  const graph = [
    organizationSchema(), websiteSchema(), softwareApplicationSchema(),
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
    pricingProductSchema({
      name: "AIVO Learning plans",
      description: t("meta.description"),
      path: PATH,
      // The Focus add-on rides along as one more subscription offer; its price
      // comes from the same drift-pinned catalogs as the tiers.
      tiers: [...tiers.map((x) => ({ name: x.name, price: x.price, per: x.per })), { name: addon.name, price: addon.price, per: addon.per }],
    }),
    faqSchema(faq.items),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_70%_70%_at_50%_0%,#EEE7FC_0%,transparent_60%)]">
        <div className="mx-auto max-w-[900px] px-6 pb-10 pt-10 text-center">
          <nav aria-label="Breadcrumb" className="mb-6 text-[12.5px] font-bold text-[#6B6383]">
            <Link href="/" className="hover:text-primary">{tc("home")}</Link><span className="px-1.5">/</span>
            <span className="text-[#5B5470]">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold text-primary-dark">{hero.eyebrow}</span>
          <h1 className="mx-auto mt-4 max-w-[640px] font-heading text-[40px] font-bold leading-[1.07] tracking-[-0.5px] text-[#1C1733] sm:text-[50px]">{hero.title}</h1>
          <p className="mx-auto mt-4 max-w-[560px] text-[17.5px] leading-relaxed text-[#5B5470]">{hero.sub}</p>
        </div>
      </section>

      {/* TIERS */}
      <section className="bg-white" data-plan-catalog-version={PLAN_CATALOG_VERSION}>
        <div className="mx-auto max-w-[1240px] px-6 pt-4">
          <div className="grid items-start gap-[22px] md:grid-cols-2 xl:grid-cols-4">
            {tiers.map((tier, i) => {
              const Icon = TIER_ICONS[i] ?? TIER_ICONS[0];
              // Branch on stable, locale-independent flags (not translated strings)
              // so every locale routes enterprise to /contact and paid tiers to
              // /signup?plan=… identically.
              const href = tierHref(tier);
              return (
                <div key={tier.name} className={`relative flex flex-col rounded-[24px] bg-white p-8 ${tier.featured ? "border-2 border-primary shadow-[0_22px_50px_-18px_rgba(124,58,237,0.4)] md:-mt-3 md:mb-3" : "border border-[#EFEAF8] shadow-card"}`}>
                  {tier.featured && (
                    <span className="absolute -top-3 left-8 inline-block rounded-pill bg-gradient-primary px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-white shadow-purple">{t("popular")}</span>
                  )}
                  <span className={`grid size-11 place-items-center rounded-2xl ${tier.featured ? "bg-gradient-primary text-white" : "bg-[#F3EEFE] text-primary"}`}><Icon className="size-[22px]" aria-hidden /></span>
                  <div className="mt-4 font-heading text-[22px] font-bold text-[#1C1733]">{tier.name}</div>
                  <div className="text-sm text-[#6B6383]">{tier.for}</div>
                  <div className="mt-4 font-heading text-[40px] font-bold leading-none text-[#1C1733]">{tier.price}<span className="text-base font-semibold text-[#6B6383]">{tier.per}</span></div>
                  <div className="my-5 h-px bg-[#EFEAF8]" />
                  <ul className="mb-7 flex flex-1 flex-col gap-2.5">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-[14.5px] text-[#3A3553]">
                        <Check className="mt-0.5 size-[18px] shrink-0 text-emerald-500" strokeWidth={2.4} aria-hidden />{f}
                      </li>
                    ))}
                  </ul>
                  <Link href={href} className={`flex items-center justify-center gap-2 rounded-input py-3.5 text-center font-heading text-[15px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${tier.featured ? "bg-gradient-primary text-white shadow-purple hover:shadow-purple-lg" : "border-[1.5px] border-[#E4DDF4] bg-white text-primary hover:bg-primary/5"}`}>{tier.cta} <ArrowRight className="size-4" aria-hidden /></Link>
                </div>
              );
            })}
          </div>
          <p className="mt-7 text-center text-sm text-[#6B6383]">{t("disclaimer")}</p>

          {/* ADD-ON — deliberately separate from the plan tiers (a full-width
              card below the columns, never a 4th column). AIVO Focus is an
              independent per-learner add-on that changes no learning content. */}
          <div className="mt-10" data-addon-catalog-version={ADDON_CATALOG_VERSION} data-addon-id={addon.id}>
            <div className="rounded-[24px] border border-[#EAE4F7] bg-gradient-to-br from-[#FBFAFE] to-[#F4F1FB] p-8 sm:p-9">
              <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-[400px]">
                  <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-primary-dark">{addon.eyebrow}</span>
                  <div className="mt-4 flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-primary text-white"><Target className="size-[22px]" aria-hidden /></span>
                    <div>
                      <div className="font-heading text-[22px] font-bold text-[#1C1733]">{addon.name}</div>
                      <div className="text-sm font-semibold text-[#6B6383]">{addon.tagline}</div>
                    </div>
                  </div>
                  <p className="mt-4 text-[14.5px] leading-relaxed text-[#5B5470]">{addon.description}</p>
                  <div className="mt-5 font-heading text-[34px] font-bold leading-none text-[#1C1733]">{addon.price}<span className="text-base font-semibold text-[#6B6383]">{addon.per}</span></div>
                  <div className="mt-6 flex flex-wrap items-center gap-4">
                    <Link href={appHostUrl("/signup")} className="inline-flex items-center gap-2 rounded-input bg-gradient-primary px-6 py-3 font-heading text-[15px] font-semibold text-white shadow-purple transition hover:shadow-purple-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{addon.cta} <ArrowRight className="size-4" aria-hidden /></Link>
                    <Link href="/focus" className="inline-flex items-center gap-1.5 font-heading text-[14.5px] font-semibold text-primary hover:text-primary-dark">{addon.learnMore} <ArrowRight className="size-4" aria-hidden /></Link>
                  </div>
                </div>
                <ul className="grid flex-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
                  {addon.statements.map((s) => (
                    <li key={s} className="flex items-start gap-2.5 text-[14.5px] text-[#3A3553]">
                      <Check className="mt-0.5 size-[18px] shrink-0 text-emerald-500" strokeWidth={2.4} aria-hidden />{s}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOUSEHOLD SAVINGS — graduated additional-learner discount ladder +
          interactive estimator. Percentages and prices render from SERVED
          billing configuration (householdDiscountPolicy + plan list prices),
          never values embedded here; there is deliberately no flat Family
          plan card anywhere on this page. */}
      <HouseholdSavingsSection />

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

      {/* EVERY PLAN INCLUDES */}
      <section aria-labelledby="incl-h" className="bg-[#FBFAFE]">
        <div className="mx-auto max-w-[1000px] px-6 py-16">
          <div className="text-center">
            <h2 id="incl-h" className="font-heading text-[30px] font-bold text-ink sm:text-[34px]">{includes.title}</h2>
            <p className="mx-auto mt-3 max-w-xl text-[16px] leading-relaxed text-muted">{includes.sub}</p>
          </div>
          <ul className="mx-auto mt-9 grid max-w-[820px] gap-3 sm:grid-cols-2">
            {includes.items.map((f) => (
              <li key={f} className="flex items-center gap-3 rounded-[14px] border border-[#EFEAF8] bg-white px-4 py-3 text-[14.5px] font-semibold text-[#3A3553] shadow-card">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="size-3.5 text-emerald-600" strokeWidth={2.6} aria-hidden /></span>{f}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-h" className="bg-white">
        <div className="mx-auto max-w-[820px] px-6 py-16">
          <div className="text-center">
            <h2 id="faq-h" className="font-heading text-[30px] font-bold text-ink sm:text-[34px]">{faq.title}</h2>
            <p className="mx-auto mt-3 max-w-xl text-[16px] leading-relaxed text-muted">{faq.sub}</p>
          </div>
          <div className="mt-9 flex flex-col gap-3">
            {faq.items.map((item) => (
              <details key={item.q} className="group rounded-[16px] border border-[#EAE4F7] bg-[#FBFAFE] px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-[16.5px] font-bold text-[#1C1733]">
                  {item.q}<ChevronDown className="size-5 shrink-0 text-primary transition group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-3 text-[15px] leading-[1.72] text-[#3A3553]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="bg-gradient-to-r from-primary to-primary-dark">
        <div className="mx-auto max-w-[900px] px-6 py-16 text-center text-white">
          <h2 className="font-heading text-[34px] font-bold leading-tight text-white sm:text-[38px]">{finalCta.title}</h2>
          <p className="mx-auto mt-3 max-w-xl text-[17px] leading-relaxed text-white/85">{finalCta.body}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href={finalCta.primaryHref} className="inline-flex items-center gap-2 rounded-pill bg-white px-7 py-3.5 font-heading text-[17px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary">{finalCta.primary} <ArrowRight className="size-[18px]" aria-hidden /></Link>
            <Link href={finalCta.secondaryHref} className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-white/40 px-7 py-3.5 font-heading text-[17px] font-semibold text-white hover:bg-white/10">{finalCta.secondary}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
