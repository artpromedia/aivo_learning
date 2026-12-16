"use client";

import * as React from "react";
import { ArrowRight, BookOpen, Check, ClipboardCheck, Clock, FileText, Home, Sparkles, Users, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CatalogFacts, FamilyPlanId, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import { catalogFactsFromPlans, planFeatureRows, type FeatureRowKey } from "@/lib/marketing/plan-feature-rows";
import { formatCents } from "@/lib/billing/householdEstimator";

/**
 * The three family plan cards (design board 1b) — shared by /families/pricing
 * and the family portion of /pricing through FamilyPricingExperience.
 *
 * Per-learner language throughout; list prices labelled as list prices when a
 * household discount is live; plan-intent CTAs (`/signup?plan=<id>` on the app
 * host, validated ids only — built by the adapter). The monthly/annual
 * selector is a real pressed-button group and renders ONLY when the view
 * model says annual checkout is available; otherwise there is no control and
 * the pending note explains why.
 *
 * Client island because of the interval state; every string comes from
 * next-intl and every figure from the view model — the "what is included"
 * rows above each plan's points are derived by planFeatureRows and bound
 * through ICU, never typed.
 */
const ICONS: Record<FamilyPlanId, React.ComponentType<{ className?: string }>> = {
  free: Home,
  pro: Users,
  premium: Sparkles,
};

const ROW_ICONS: Record<FeatureRowKey, React.ComponentType<{ className?: string }>> = {
  homework: ClipboardCheck,
  iepReports: FileText,
  subjects: BookOpen,
  weeklyTime: Clock,
  careTeam: UsersRound,
};

export type BillingInterval = "monthly" | "annual";

export function FamilyPlanCards({
  plans,
  annualAvailable,
  discountLive,
  facts,
  publicCopy,
}: {
  plans: readonly FamilyPlanVM[];
  annualAvailable: boolean;
  discountLive: boolean;
  /** The view model's cross-plan facts; when a caller passes only plans, the same facts are rebuilt from them. */
  facts?: CatalogFacts;
  publicCopy?: { allSubjects: string };
}) {
  const t = useTranslations("marketing.familyPricing");
  const th = useTranslations("marketing.pricing.household");
  const [interval, setInterval] = React.useState<BillingInterval>("monthly");
  const rowFacts = React.useMemo(() => facts ?? catalogFactsFromPlans(plans), [facts, plans]);
  const annual = annualAvailable && interval === "annual";
  const unit = annual ? t("perUnitYear") : t("perUnitMonth");
  const annualMonthsFree = React.useMemo(() => {
    const paid = plans.find((p) => p.amountCents > 0 && p.annualAmountCents);
    if (!paid || !paid.annualAmountCents) return null;
    const months = 12 - Math.round(paid.annualAmountCents / paid.amountCents);
    return months > 0 ? months : null;
  }, [plans]);

  const proPremiumDiff = React.useMemo(() => {
    const pro = plans.find((p) => p.id === "pro" && p.amountCents > 0);
    const premium = plans.find((p) => p.id === "premium" && p.amountCents > 0);
    if (!pro || !premium || premium.amountCents <= pro.amountCents) return null;
    return formatCents(premium.amountCents - pro.amountCents);
  }, [plans]);

  const intervalBtn = (active: boolean) =>
    [
      "hit-target rounded-pill px-4 py-2 font-body text-sm font-bold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink focus-visible:ring-offset-2 motion-reduce:transition-none",
      active ? "bg-surface-dark text-ink-inverse" : "text-muted-strong hover:bg-surface-hover",
    ].join(" ");

  return (
    <div data-testid="family-plan-cards" data-interval={annualAvailable ? interval : "monthly"}>
      {annualAvailable ? (
        <div className="flex flex-col items-center gap-2 pb-6">
          <div role="group" aria-label={th("intervalAria")} className="inline-flex gap-1.5 rounded-pill border border-subtle bg-surface p-[5px]">
            <button type="button" aria-pressed={interval === "monthly"} onClick={() => setInterval("monthly")} className={intervalBtn(interval === "monthly")}>
              {th("monthly")}
            </button>
            <button type="button" aria-pressed={interval === "annual"} onClick={() => setInterval("annual")} className={intervalBtn(interval === "annual")}>
              {th("annual")}
            </button>
          </div>
          {annualMonthsFree ? <p className="font-body text-xs text-muted">{th("annualRule", { months: annualMonthsFree })}</p> : null}
        </div>
      ) : null}

      {proPremiumDiff && !publicCopy ? (
        <div
          data-testid="pro-premium-diff-banner"
          className="mb-6 rounded-2xl border border-subtle bg-surface px-5 py-3.5 text-center font-body text-sm font-semibold text-ink-2"
        >
          {t("proPremiumDiffBanner", { diff: proPremiumDiff })}
        </div>
      ) : null}

      <div className="grid items-stretch gap-[22px] md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => {
          const Icon = ICONS[plan.id];
          const price = annual && plan.annualAmountCents ? formatCents(plan.annualAmountCents) : plan.displayPrice;
          const points = publicCopy ? [] : t.raw(`plans.${plan.id}.points`) as string[];
          const rows = planFeatureRows(plan, rowFacts);
          const renderRows = () =>
            rows.map((row) => {
              const RowIcon = ROW_ICONS[row.key];
              return (
                <li key={row.key} data-feature-row={row.key} className="flex items-start gap-2.5 font-body text-sm font-semibold leading-snug text-ink">
                  <RowIcon className="mt-px size-4 shrink-0 text-primary" aria-hidden />
                  <span>{publicCopy && row.labelKey === "featureRows.subjectsAll" ? publicCopy.allSubjects : t(row.labelKey, row.params)}</span>
                </li>
              );
            });
          return (
            <div
              key={plan.id}
              data-aivo-plan-card data-plan={plan.id}
              className={`relative flex flex-col rounded-card bg-card p-7 sm:p-8 ${
                plan.featured ? "border-2 border-primary shadow-selected" : "border border-subtle shadow-card"
              }`}
            >
              {publicCopy ? <h2>{plan.name}</h2> : (
                <>
                  <span className={`grid size-11 place-items-center rounded-2xl ${plan.featured ? "bg-gradient-primary text-ink-inverse" : "bg-primary/10 text-primary"}`}>
                    <Icon className="size-[22px]" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-heading text-xl font-bold text-ink">{plan.name}</h3>
                  <p className="font-body text-sm text-muted">{t(`plans.${plan.id}.for`)}</p>
                </>
              )}
              <div className="mt-4 flex flex-wrap items-baseline gap-1.5">
                <span className="font-heading text-4xl font-bold leading-none text-ink">{price}</span>
                {plan.amountCents > 0 ? <span className="font-body text-base font-semibold text-muted">{unit}</span> : null}
              </div>
              <p className="mt-1 min-h-4 font-body text-xs font-bold text-muted">
                {plan.amountCents > 0 && discountLive ? t("listNote") : null}
              </p>
              <div className="my-4 h-px bg-subtle" />
              <div className="mb-4 hidden rounded-2xl bg-surface px-4 py-3 sm:block" data-testid={`plan-feature-rows-${plan.id}`}>
                <p className="font-body text-xs font-extrabold uppercase tracking-[0.1em] text-muted">{t("featureRows.heading")}</p>
                <ul className="mt-2 flex flex-col gap-2">{renderRows()}</ul>
              </div>
              <details className="mb-4 rounded-2xl bg-surface px-4 py-3 sm:hidden">
                <summary className="cursor-pointer font-body text-sm font-bold text-ink">
                  {t("featureRows.mobileDetails")}
                </summary>
                <ul className="mt-3 flex flex-col gap-2">{renderRows()}</ul>
              </details>
              {publicCopy ? <div className="flex-1" /> : <ul className="mb-6 flex flex-1 flex-col gap-2.5">
                {points.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 font-body text-sm text-muted-strong">
                    <Check className="mt-0.5 size-[18px] shrink-0 text-success" strokeWidth={2.4} aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>}
              {plan.familyTrial && plan.trialHref ? (
                <div className="flex flex-col gap-2">
                  <a
                    href={plan.trialHref}
                    data-testid={`plan-trial-cta-${plan.id}`}
                    className={`hit-target flex items-center justify-center gap-2 rounded-input py-3.5 font-heading text-base font-semibold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink focus-visible:ring-offset-2 motion-reduce:transition-none ${
                      plan.featured
                        ? "bg-ink text-ink-inverse shadow-card hover:shadow-card"
                        : "border-[1.5px] border-default bg-card text-ink hover:bg-surface-hover"
                    }`}
                  >
                    {t("tryPlanFree", { name: plan.name.replace(/^AIVO\s+/i, ""), days: plan.familyTrial.durationDays })}
                    <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
                  </a>
                  <a
                    href={plan.signupHref}
                    data-testid={`plan-cta-${plan.id}`}
                    className="hit-target flex items-center justify-center gap-1.5 rounded-input py-2 font-body text-xs font-bold text-muted-strong underline underline-offset-4 hover:text-ink"
                  >
                    {t("startOn", { name: plan.name })}
                  </a>
                </div>
              ) : (
                <a
                  href={plan.signupHref}
                  data-testid={`plan-cta-${plan.id}`}
                  className={`hit-target flex items-center justify-center gap-2 rounded-input py-3.5 font-heading text-base font-semibold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ink focus-visible:ring-offset-2 motion-reduce:transition-none ${
                    plan.featured
                      ? "bg-ink text-ink-inverse shadow-card hover:shadow-card"
                      : "border-[1.5px] border-default bg-card text-ink hover:bg-surface-hover"
                  }`}
                >
                  {t("startOn", { name: plan.name })}
                  <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
                </a>
              )}
              <p className="mt-2.5 min-h-[15px] text-center font-body text-xs text-muted">
                {plan.familyTrial ? t("trialCardNote", { days: plan.familyTrial.durationDays }) : null}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
