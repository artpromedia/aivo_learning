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
  breadcrumbSchema, faqSchema, familyPlanSoftwareOffers,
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
 * the prose (tutor counts, minutes, prices, subject counts) is
 * an ICU parameter bound to that view model; the message catalogs carry no
 * price, or percentage in any locale.
 */

/** ICU values for the figure-bearing prose. Null when the surface is degraded. */
function proseValues(vm: FamilyPricingViewModel) {
  if (vm.degraded) return null;
  const free = vm.plans.find((p) => p.id === "free");
  const pro = vm.plans.find((p) => p.id === "pro");
  const premium = vm.plans.find((p) => p.id === "premium");
  if (!free || !pro || !premium) return null;
  return {
    freePrice: free.displayPrice,
    freeTutors: vm.facts.freeTutors ?? free.includedTutorCount,
    minutes: vm.facts.freeWeeklyMinutes ?? free.weeklyMinutes ?? 0,
    proPrice: pro.displayPrice,
    proSelectable: vm.facts.proSelectableSubjects ?? pro.selectableSubjectLimit,
    premiumPrice: premium.displayPrice,
    subjects: ALL_SUBJECT_IDS.length,
    tutors: vm.facts.totalTutors ?? premium.includedTutorCount,
  };
}

export async function generateMetadata({ searchParams }: { searchParams?: Promise<{ for?: string }> }): Promise<Metadata> {
  const t = await getTranslations("marketing.pricing.meta");
  const tg = await getTranslations("marketing.gtm.familyPricing.meta");
  const audienceText = await getTranslations("marketing.pricing.audienceSplit");
  const query = await searchParams;
  const audience = query?.for === "schools" ? "schools" : "families";
  const vm = await getFamilyPricingViewModel();
  const values = proseValues(vm);
  const title = audienceText(audience === "schools" ? "schoolsTitle" : "familyTitle");
  // Degraded ⇒ the figure-free family description, never a description with blanks.
  const description = audience === "schools"
    ? audienceText("schoolsSubtitle")
    : values
      ? t("description", values)
      : tg("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PricingPage({ searchParams }: { searchParams?: Promise<{ for?: string }> }) {
  const t = await getTranslations("marketing.pricing");
  const audienceText = await getTranslations("marketing.pricing.audienceSplit");
  const tf = await getTranslations("marketing.familyPricing");
  const tc = await getTranslations("marketing.common");
  const query = await searchParams;
  const audience = query?.for === "schools" ? "schools" : "families";
  const vm = await getFamilyPricingViewModel();
  const values = proseValues(vm);

  const includes = t.raw("includes") as { title: string; sub: string; items: string[] };
  const faqItems = t.raw("faq.items") as { q: string; a: string }[];
  const finalCta = t.raw("finalCta") as { title: string; primaryHref: string; secondaryHref: string };
  const enterpriseFeatures = tf.raw("enterprise.features") as string[];
  const enterpriseName = PLAN_CATALOG.enterprise.displayName;

  // Resolve each FAQ answer through the active locale.
  const faq = audience === "families" && values
    ? faqItems.map((_, i) => ({ q: t(`faq.items.${i}.q`, values), a: t(`faq.items.${i}.a`, values) }))
    : [];

  // Structured pricing lives on the ONE SoftwareApplication node, with offers
  // from the SAME view model as the visible cards (amountCents, never display
  // strings). Subscriptions are not merchant-listing content, so no Product /
  // ProductGroup node is emitted for the plans; Enterprise stays quote-only
  // and out of structured data entirely. Degraded → null → the plain
  // application node, mirroring the figure-free page.
  const graph = [
    organizationSchema(), websiteSchema(),
    softwareApplicationSchema({ offers: audience === "families" ? familyPlanSoftwareOffers(vm, PATH) ?? undefined : undefined }),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: audienceText(audience === "schools" ? "schoolsTitle" : "familyTitle"),
      description: audience === "schools" ? audienceText("schoolsSubtitle") : values ? t("meta.description", values) : undefined,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      primaryImageOfPage: abs("/assets/aivo-logo-purple.png"),
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
    ...(faq.length ? [faqSchema(faq)] : []),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_70%_70%_at_50%_0%,var(--aivo-primary-light-wash,#EEE7FC)_0%,transparent_60%)]">
        <div className="mx-auto max-w-[900px] px-6 pb-10 pt-10 text-center">
          <nav aria-label="Breadcrumb" className="mb-6 font-body text-xs font-bold text-muted">
            <Link href="/" className="hover:text-ink">{tc("home")}</Link><span className="px-1.5">/</span>
            <span className="text-muted-strong">{t("breadcrumb")}</span>
          </nav>
          <form method="get" action={PATH} aria-label={audienceText("switchLabel")} className="mb-7 inline-flex rounded-input border border-subtle bg-card p-1">
            <button
              type="submit"
              name="for"
              value="families"
              aria-pressed={audience === "families"}
              className={`rounded-sm px-4 py-2 font-body text-sm font-bold ${audience === "families" ? "bg-surface text-ink" : "text-muted"}`}
            >
              {audienceText("families")}
            </button>
            <button
              type="submit"
              name="for"
              value="schools"
              aria-pressed={audience === "schools"}
              className={`rounded-sm px-4 py-2 font-body text-sm font-bold ${audience === "schools" ? "bg-surface text-ink" : "text-muted"}`}
            >
              {audienceText("schools")}
            </button>
          </form>
          <h1 className="mx-auto mt-4 max-w-[640px] font-heading text-4xl font-bold leading-[1.07] tracking-[-0.5px] text-ink sm:text-5xl">
            {audienceText(audience === "schools" ? "schoolsTitle" : "familyTitle")}
          </h1>
          <p className="mx-auto mt-4 max-w-[560px] font-body text-lg leading-relaxed text-muted-strong">
            {audienceText(audience === "schools" ? "schoolsSubtitle" : "familySubtitle")}
          </p>
        </div>
      </section>

      {/* FAMILY PLANS — the shared experience (same component + view model as /families/pricing) */}
      {audience === "families" ? <FamilyPricingExperience vm={vm} retryHref={PATH} /> : null}

      {/* ENTERPRISE — contract-priced, deliberately separate from the family self-serve motion */}
      <section aria-labelledby="enterprise-h" className="bg-surface" data-testid="enterprise-plan">
        <div className="mx-auto max-w-[1240px] px-6 py-12">
          <div className="flex flex-col gap-6 rounded-card border border-subtle bg-card p-7 shadow-card sm:p-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-[420px]">
              <span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary"><Building2 className="size-[22px]" aria-hidden /></span>
              <h2 id="enterprise-h" className="mt-4 font-heading text-xl font-bold text-ink">{enterpriseName}</h2>
              <p className="font-body text-sm text-muted">{tf("enterprise.for")}</p>
              <p className="mt-4 font-heading text-3xl font-bold leading-none text-ink">
                {audience === "schools" ? audienceText("schoolsQuoted") : tf("enterprise.priceLabel")}
              </p>
              <div className="mt-5">
                <Link
                  href={audience === "schools" ? "/institutions/discovery" : "/contact"}
                  className="hit-target inline-flex items-center justify-center gap-2 rounded-input border-[1.5px] border-default bg-card px-6 py-3 font-heading text-base font-semibold text-ink transition hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink focus-visible:ring-offset-2 motion-reduce:transition-none"
                >
                  {audience === "schools" ? audienceText("discoveryCta") : tf("enterprise.cta")} <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
                </Link>
              </div>
            </div>
            <ul className="grid flex-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {enterpriseFeatures.map((f) => (
                <li key={f} className="flex items-start gap-2.5 font-body text-sm text-muted-strong">
                  <Check className="mt-0.5 size-[18px] shrink-0 text-success" strokeWidth={2.4} aria-hidden />{f}
                </li>
              ))}
            </ul>
          </div>
          {audience === "families" && values ? <p className="mt-7 text-center font-body text-sm text-muted">{t("disclaimer", values)}</p> : null}
        </div>
      </section>

      {/* GEO ANSWER — every figure is an ICU value from the view model */}
      {audience === "families" && values ? (
        <section aria-labelledby="answer-h" className="bg-card">
          <div className="mx-auto max-w-[1000px] px-6 py-14">
            <div className="rounded-card border border-subtle bg-gradient-to-br from-footer to-surface p-7 sm:p-9">
              <p className="font-body text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">{t("answer.eyebrow")}</p>
              <h2 id="answer-h" className="mt-2 font-heading text-2xl font-bold text-ink">{t("answer.q")}</h2>
              <p className="mt-3 font-body text-base leading-[1.75] text-muted-strong">{t("answer.a", values)}</p>
              <ul className="mt-5 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {(t.raw("answer.facts") as string[]).map((_, i) => (
                  <li key={i} className="flex items-start gap-2.5 font-body text-sm font-semibold text-muted-strong">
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
      {audience === "families" ? (
      <section aria-labelledby="incl-h" className="bg-footer">
        <div className="mx-auto max-w-[1000px] px-6 py-16">
          <div className="text-center">
            <h2 id="incl-h" className="font-heading text-2xl font-bold text-ink sm:text-3xl">{includes.title}</h2>
            <p className="mx-auto mt-3 max-w-xl font-body text-base leading-relaxed text-muted">{includes.sub}</p>
          </div>
          <ul className="mx-auto mt-9 grid max-w-[820px] gap-3 sm:grid-cols-2">
            {includes.items.map((f) => (
              <li key={f} className="flex items-center gap-3 rounded-2xl border border-subtle bg-card px-4 py-3 font-body text-sm font-semibold text-muted-strong shadow-card">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100"><Check className="size-3.5 text-emerald-700" strokeWidth={2.6} aria-hidden /></span>{f}
              </li>
            ))}
          </ul>
        </div>
      </section>
      ) : null}

      {/* FAQ */}
      {faq.length ? (
        <section aria-labelledby="faq-h" className="bg-card">
          <div className="mx-auto max-w-[820px] px-6 py-16">
            <div className="text-center">
              <h2 id="faq-h" className="font-heading text-2xl font-bold text-ink sm:text-3xl">{t("faq.title")}</h2>
              <p className="mx-auto mt-3 max-w-xl font-body text-base leading-relaxed text-muted">{t("faq.sub")}</p>
            </div>
            <div className="mt-9 flex flex-col gap-3">
              {faq.map((item) => (
                <details key={item.q} className="group rounded-2xl border border-subtle bg-footer px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-base font-bold text-ink">
                    {item.q}<ChevronDown className="size-5 shrink-0 text-muted-strong transition group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                  </summary>
                  <p className="mt-3 font-body text-base leading-[1.72] text-muted-strong">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* FINAL CTA */}
      {audience === "families" ? (
      <section className="bg-ink">
        <div className="mx-auto max-w-[900px] px-6 py-16 text-center text-ink-inverse">
          <h2 className="font-heading text-3xl font-bold leading-tight text-ink-inverse sm:text-4xl">{finalCta.title}</h2>
          {values ? <p className="mx-auto mt-3 max-w-xl font-body text-lg leading-relaxed text-glass-fg-muted">{t("finalCta.body", values)}</p> : null}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <a
              href={appHostUrl(finalCta.primaryHref)}
              className="hit-target inline-flex items-center gap-2 rounded-pill bg-card px-7 py-3.5 font-heading text-lg font-semibold text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink
            ">
              {t("finalCta.primary")} <ArrowRight className="size-[18px] rtl:-scale-x-100" aria-hidden />
            </a>
            <Link
              href={finalCta.secondaryHref}
              className="hit-target inline-flex items-center gap-2 rounded-pill border-[1.5px] border-glass-cta px-7 py-3.5 font-heading text-lg font-semibold text-ink-inverse hover:bg-glass-weak focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
            >
              {t("finalCta.secondary")}
            </Link>
          </div>
        </div>
      </section>
      ) : null}
    </>
  );
}
