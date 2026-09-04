import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Check, ArrowRight, ChevronDown, Building2 } from "lucide-react";
import { ALL_SUBJECT_IDS, PLAN_CATALOG } from "@aivo/billing-entitlements";
import { JsonLd } from "@/components/marketing/JsonLd";
import { FamilyPricingExperience } from "@/components/marketing/pricing/FamilyPricingExperience";
import { getFamilyPricingViewModel } from "@/lib/marketing/family-pricing";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { appHostUrl } from "@/lib/marketing-links";
import {
  SITE_URL, abs, organizationSchema, websiteSchema, softwareApplicationSchema,
  breadcrumbSchema, faqSchema, pricingProductSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/pricing";

/**
 * Public pricing hub.
 *
 * The family portion (Free / Pro / Premium cards, household savings ladder +
 * estimator, mixed-plan examples, AIVO Focus add-on) is the SAME
 * FamilyPricingExperience that /families/pricing renders, from the SAME
 * FamilyPricingViewModel — so the two routes cannot tell different commercial
 * stories. Enterprise stays a separate, contract-priced card. Every figure in
 * the prose (tutor counts, minutes, prices, trial length, subject counts) is
 * an ICU parameter bound to that view model; the message catalogs carry no
 * price, percentage, or trial length in any locale.
 */

/** ICU values for the figure-bearing prose. Null when the surface is degraded. */
function proseValues(vm: FamilyPricingViewModel) {
  if (vm.degraded) return null;
  const free = vm.plans.find((p) => p.id === "free");
  const pro = vm.plans.find((p) => p.id === "pro");
  const premium = vm.plans.find((p) => p.id === "premium");
  if (!free || !pro || !premium || vm.facts.trialDays == null) return null;
  return {
    freePrice: free.displayPrice,
    freeTutors: vm.facts.freeTutors ?? free.includedTutorCount,
    minutes: vm.facts.freeWeeklyMinutes ?? free.weeklyMinutes ?? 0,
    proPrice: pro.displayPrice,
    proSelectable: vm.facts.proSelectableSubjects ?? pro.selectableSubjectLimit,
    premiumPrice: premium.displayPrice,
    subjects: ALL_SUBJECT_IDS.length,
    tutors: vm.facts.totalTutors ?? premium.includedTutorCount,
    days: vm.facts.trialDays,
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.pricing.meta");
  const tg = await getTranslations("marketing.gtm.familyPricing.meta");
  const vm = await getFamilyPricingViewModel();
  const values = proseValues(vm);
  const title = t("title");
  // Degraded ⇒ the figure-free family description, never a description with blanks.
  const description = values ? t("description", values) : tg("description");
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
  const tf = await getTranslations("marketing.familyPricing");
  const tc = await getTranslations("marketing.common");
  const vm = await getFamilyPricingViewModel();
  const values = proseValues(vm);

  const includes = t.raw("includes") as { title: string; sub: string; items: string[] };
  const faqItems = t.raw("faq.items") as { q: string; a: string }[];
  const finalCta = t.raw("finalCta") as { title: string; primaryHref: string; secondaryHref: string };
  const enterpriseFeatures = tf.raw("enterprise.features") as string[];
  const enterpriseName = PLAN_CATALOG.enterprise.displayName;

  // FAQ answers carry ICU figures (trial length); resolve each through `t`.
  const faq = values
    ? faqItems.map((_, i) => ({ q: t(`faq.items.${i}.q`, values), a: t(`faq.items.${i}.a`, values) }))
    : [];

  const graph = [
    organizationSchema(), websiteSchema(), softwareApplicationSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: t("meta.title"),
      description: values ? t("meta.description", values) : undefined,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/assets/aivo-logo-purple.png"),
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
    ...(values
      ? [
          pricingProductSchema({
            name: "AIVO Learning plans",
            description: t("meta.description", values),
            path: PATH,
            // Offers come from the same view model as the cards — the Focus
            // add-on rides along as one more subscription offer when served.
            tiers: [
              ...vm.plans.map((p) => ({ name: p.name, price: p.displayPrice, per: tf("perUnitMonth") })),
              ...(vm.focus ? [{ name: vm.focus.name, price: vm.focus.displayPrice, per: tf("perUnitMonth") }] : []),
              { name: enterpriseName, price: tf("enterprise.priceLabel"), per: "" },
            ],
          }),
        ]
      : []),
    ...(faq.length ? [faqSchema(faq)] : []),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_70%_70%_at_50%_0%,var(--aivo-primary-light-wash,#EEE7FC)_0%,transparent_60%)]">
        <div className="mx-auto max-w-[900px] px-6 pb-10 pt-10 text-center">
          <nav aria-label="Breadcrumb" className="mb-6 font-body text-[12.5px] font-bold text-muted">
            <Link href="/" className="hover:text-primary">{tc("home")}</Link><span className="px-1.5">/</span>
            <span className="text-muted-strong">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 font-body text-[12.5px] font-extrabold text-primary-dark">{t("hero.eyebrow")}</span>
          <h1 className="mx-auto mt-4 max-w-[640px] font-heading text-[40px] font-bold leading-[1.07] tracking-[-0.5px] text-ink sm:text-[50px]">{t("hero.title")}</h1>
          {values ? (
            <p className="mx-auto mt-4 max-w-[560px] font-body text-[17.5px] leading-relaxed text-muted-strong">{t("hero.sub", values)}</p>
          ) : null}
        </div>
      </section>

      {/* FAMILY PLANS — the shared experience (same component + view model as /families/pricing) */}
      <FamilyPricingExperience vm={vm} retryHref={PATH} />

      {/* ENTERPRISE — contract-priced, deliberately separate from the family self-serve motion */}
      <section aria-labelledby="enterprise-h" className="bg-surface" data-testid="enterprise-plan">
        <div className="mx-auto max-w-[1240px] px-6 py-12">
          <div className="flex flex-col gap-6 rounded-card border border-subtle bg-card p-7 shadow-card sm:p-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-[420px]">
              <span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary"><Building2 className="size-[22px]" aria-hidden /></span>
              <h2 id="enterprise-h" className="mt-4 font-heading text-[22px] font-bold text-ink">{enterpriseName}</h2>
              <p className="font-body text-sm text-muted">{tf("enterprise.for")}</p>
              <p className="mt-4 font-heading text-[34px] font-bold leading-none text-ink">{tf("enterprise.priceLabel")}</p>
              <div className="mt-5">
                <Link
                  href="/contact"
                  className="hit-target inline-flex items-center justify-center gap-2 rounded-input border-[1.5px] border-default bg-card px-6 py-3 font-heading text-[15px] font-semibold text-primary transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
                >
                  {tf("enterprise.cta")} <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
                </Link>
              </div>
            </div>
            <ul className="grid flex-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {enterpriseFeatures.map((f) => (
                <li key={f} className="flex items-start gap-2.5 font-body text-[14.5px] text-muted-strong">
                  <Check className="mt-0.5 size-[18px] shrink-0 text-success" strokeWidth={2.4} aria-hidden />{f}
                </li>
              ))}
            </ul>
          </div>
          {values ? <p className="mt-7 text-center font-body text-sm text-muted">{t("disclaimer", values)}</p> : null}
        </div>
      </section>

      {/* GEO ANSWER — every figure is an ICU value from the view model */}
      {values ? (
        <section aria-labelledby="answer-h" className="bg-card">
          <div className="mx-auto max-w-[1000px] px-6 py-14">
            <div className="rounded-card border border-subtle bg-gradient-to-br from-footer to-surface p-7 sm:p-9">
              <p className="font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-primary">{t("answer.eyebrow")}</p>
              <h2 id="answer-h" className="mt-2 font-heading text-[24px] font-bold text-ink sm:text-[27px]">{t("answer.q")}</h2>
              <p className="mt-3 font-body text-[16.5px] leading-[1.75] text-muted-strong">{t("answer.a", values)}</p>
              <ul className="mt-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {(t.raw("answer.facts") as string[]).map((_, i) => (
                  <li key={i} className="flex items-start gap-2.5 font-body text-[14.5px] font-semibold text-muted-strong">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="size-3 text-emerald-700" strokeWidth={2.6} aria-hidden /></span>
                    {t(`answer.facts.${i}`, values)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {/* EVERY PLAN INCLUDES */}
      <section aria-labelledby="incl-h" className="bg-footer">
        <div className="mx-auto max-w-[1000px] px-6 py-16">
          <div className="text-center">
            <h2 id="incl-h" className="font-heading text-[30px] font-bold text-ink sm:text-[34px]">{includes.title}</h2>
            <p className="mx-auto mt-3 max-w-xl font-body text-[16px] leading-relaxed text-muted">{includes.sub}</p>
          </div>
          <ul className="mx-auto mt-9 grid max-w-[820px] gap-3 sm:grid-cols-2">
            {includes.items.map((f) => (
              <li key={f} className="flex items-center gap-3 rounded-2xl border border-subtle bg-card px-4 py-3 font-body text-[14.5px] font-semibold text-muted-strong shadow-card">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="size-3.5 text-emerald-700" strokeWidth={2.6} aria-hidden /></span>{f}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* FAQ */}
      {faq.length ? (
        <section aria-labelledby="faq-h" className="bg-card">
          <div className="mx-auto max-w-[820px] px-6 py-16">
            <div className="text-center">
              <h2 id="faq-h" className="font-heading text-[30px] font-bold text-ink sm:text-[34px]">{t("faq.title")}</h2>
              <p className="mx-auto mt-3 max-w-xl font-body text-[16px] leading-relaxed text-muted">{t("faq.sub")}</p>
            </div>
            <div className="mt-9 flex flex-col gap-3">
              {faq.map((item) => (
                <details key={item.q} className="group rounded-2xl border border-subtle bg-footer px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-[16.5px] font-bold text-ink">
                    {item.q}<ChevronDown className="size-5 shrink-0 text-primary transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                  </summary>
                  <p className="mt-3 font-body text-[15px] leading-[1.72] text-muted-strong">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* FINAL CTA */}
      <section className="bg-gradient-to-r from-primary to-primary-dark">
        <div className="mx-auto max-w-[900px] px-6 py-16 text-center text-ink-inverse">
          <h2 className="font-heading text-[34px] font-bold leading-tight text-ink-inverse sm:text-[38px]">{finalCta.title}</h2>
          {values ? <p className="mx-auto mt-3 max-w-xl font-body text-[17px] leading-relaxed text-glass-fg-muted">{t("finalCta.body", values)}</p> : null}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <a
              href={appHostUrl(finalCta.primaryHref)}
              className="hit-target inline-flex items-center gap-2 rounded-pill bg-card px-7 py-3.5 font-heading text-[17px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
            >
              {t("finalCta.primary")} <ArrowRight className="size-[18px] rtl:-scale-x-100" aria-hidden />
            </a>
            <Link
              href={finalCta.secondaryHref}
              className="hit-target inline-flex items-center gap-2 rounded-pill border-[1.5px] border-glass-cta px-7 py-3.5 font-heading text-[17px] font-semibold text-ink-inverse hover:bg-glass-weak focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
            >
              {t("finalCta.secondary")}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
