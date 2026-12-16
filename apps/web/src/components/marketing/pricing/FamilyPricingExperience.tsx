import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { localePath, type Locale } from "@/i18n/config";
import familyLabels from "@/components/gate3/familyMessages.json";
import familyCopy from "@/components/public-site/Families.messages.json";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { paidPlans, savingsRenderable } from "@/lib/marketing/family-pricing-types";
import { planFeatureRows, type FeatureRowKey } from "@/lib/marketing/plan-feature-rows";
import { HouseholdSavingsSection } from "@/components/marketing/HouseholdEstimator";
import { Cta } from "@/components/marketing/primitives/Cta";
import { FamilyPlanCards } from "./FamilyPlanCards";
import { FocusAddOnCard } from "./FocusAddOnCard";
import { MixedPlanExamples } from "./MixedPlanExamples";
import { SupportCostComparisonTable } from "./SupportCostComparisonTable";

/**
 * The ONE canonical family-pricing composition (design board 1b).
 *
 * Rendered in full by /families/pricing and as the family portion of
 * /pricing, from the same FamilyPricingViewModel, so the two routes cannot
 * tell different commercial stories (a repository test asserts both routes
 * import this component and the shared adapter). Order:
 *
 *   plan cards (+ interval selector only when annual is served)
 *   → per-learner note (+ annual-pending note + family experiences link)
 *   → household savings ladder + estimator      (only when savings are live)
 *   → mixed-plan examples                       (only when savings are live)
 *   → U.S. monthly support cost comparison table
 *   → AIVO Focus add-on card                    (only when approved/served)
 *
 * Degraded ⇒ explanatory copy + safe CTAs, no figures anywhere.
 */
export async function FamilyPricingExperience({
  vm: input,
  retryHref,
  appearance,
  publicLocale,
}: {
  vm: FamilyPricingViewModel;
  retryHref: string;
  appearance?: "approved";
  publicLocale?: Locale;
}) {
  const t = await getTranslations("marketing.familyPricing");
  const publicCopy = publicLocale && familyCopy[publicLocale];
  // Use the sample’s short plan labels without modifying the billing response.
  const vm = publicCopy ? {
    ...input,
    plans: input.plans.map(plan => ({ ...plan, name: plan.name.replace(/^aivo(?: learning)?\s+/i, "") })),
  } : input;

  if (vm.degraded) {
    return (
      <section id={appearance === "approved" || publicLocale ? "seats" : undefined} className="@container bg-surface" data-testid="family-pricing-degraded" data-degraded-reason={vm.degradedReason ?? undefined}>
        <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub text-center">
          <p className="font-body text-base text-muted-strong">{t("degraded")}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Cta href={publicLocale ? localePath(publicLocale, "/contact") : "/contact"} variant="secondary">
              {t("degradedCta")}
            </Cta>
            <Cta href={publicLocale ? localePath(publicLocale, retryHref) : retryHref} variant="tertiary">
              {t("degradedRetry")}
            </Cta>
          </div>
        </div>
      </section>
    );
  }

  const savings = savingsRenderable(vm);
  const estimatorPlans = paidPlans(vm).map((p) => ({
    id: p.id,
    name: p.name,
    amountCents: p.amountCents,
    annualAmountCents: p.annualAmountCents,
  }));
  const comparisonRows: { key: FeatureRowKey; heading: string }[] = [
    { key: "homework", heading: "Homework Helper" },
    { key: "iepReports", heading: "Parent IEP reports" },
    { key: "subjects", heading: "Subjects" },
    { key: "weeklyTime", heading: "Regular learning" },
    { key: "careTeam", heading: "Care team" },
  ];

  return (
    <section id={appearance === "approved" || publicLocale ? "seats" : undefined} className={`@container bg-card${appearance === "approved" ? " approved-family-pricing" : ""}`} data-testid="family-pricing" data-plan-catalog-version={vm.catalogVersion}>
      <div className="mx-auto max-w-[1240px] px-6 pt-6">
        <FamilyPlanCards
          plans={vm.plans}
          annualAvailable={vm.annualAvailable}
          discountLive={savings}
          publicCopy={publicCopy && { allSubjects: publicCopy.allSubjects }}
        />
        {!publicCopy && <p className="mx-auto mt-5 max-w-[640px] text-center font-body text-sm leading-relaxed text-muted">{t("perLearnerNote")}</p>}
        {!vm.annualAvailable ? <p className="mt-1.5 text-center font-body text-xs text-muted">{t("annualPending")}</p> : null}
        {!publicCopy && <p className="mt-3 text-center font-body text-sm">
          <Link href="/testimonials" className="font-bold text-ink underline decoration-subtle underline-offset-4 hover:text-primary">
            {t("readExperiencesLink")}
          </Link>
        </p>}
      </div>

      {appearance === "approved" && (
        <section className="section bglav">
          <div className="wrap">
            <h2>Compare family plans</h2>
            <div className="family-comparison" role="region" aria-label="Family plan comparison" tabIndex={0}>
              <table className="compare">
                <thead>
                  <tr>
                    <th scope="col">Included per learner</th>
                    {vm.plans.map((plan) => <th scope="col" key={plan.id}>{plan.name}</th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Monthly price per learner</th>
                    {vm.plans.map((plan) => <td key={plan.id}>{plan.displayPrice}</td>)}
                  </tr>
                  {comparisonRows.map(({ key, heading }) => (
                    <tr key={key}>
                      <th scope="row">{heading}</th>
                      {vm.plans.map((plan) => {
                        const row = planFeatureRows(plan, vm.facts).find((feature) => feature.key === key);
                        if (!row) throw new Error(`Missing ${key} feature for ${plan.id}`);
                        return <td key={plan.id}>{t(row.labelKey, row.params)}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {savings ? (
        <>
          <HouseholdSavingsSection policy={vm.policy} plans={estimatorPlans} annualAvailable={vm.annualAvailable} />
          <MixedPlanExamples vm={vm} />
        </>
      ) : null}

      {publicLocale && publicCopy ? (
        vm.focus && (
          <div data-testid="focus-addon" data-addon-id={vm.focus.id} data-addon-catalog-version={vm.focus.catalogVersion}>
            <h2>{vm.focus.name.replace(/^aivo(?: learning)?\s+/i, "")}</h2>
            <p>{t("focus.eyebrow")} · <bdi>{vm.focus.displayPrice}</bdi> {t("perUnitMonth")}</p>
            <Link href={localePath(publicLocale, vm.focus.learnMoreHref)}>{familyLabels[publicLocale].library}</Link>
            <a href={vm.focus.ctaHref}>{publicCopy.focus}</a>
          </div>
        )
      ) : (
        <>
          <SupportCostComparisonTable plans={vm.plans} />
          <FocusAddOnCard focus={vm.focus} />
        </>
      )}
    </section>
  );
}
