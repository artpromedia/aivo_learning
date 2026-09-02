"use client";

import * as React from "react";
import { ArrowRight, Check, Home, Sparkles, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import type { FamilyPlanId, FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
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
 * next-intl and every figure from the view model.
 */
const ICONS: Record<FamilyPlanId, React.ComponentType<{ className?: string }>> = {
  free: Home,
  pro: Users,
  premium: Sparkles,
};

export type BillingInterval = "monthly" | "annual";

export function FamilyPlanCards({
  plans,
  annualAvailable,
  discountLive,
}: {
  plans: readonly FamilyPlanVM[];
  annualAvailable: boolean;
  discountLive: boolean;
}) {
  const t = useTranslations("marketing.familyPricing");
  const th = useTranslations("marketing.pricing.household");
  const [interval, setInterval] = React.useState<BillingInterval>("monthly");
  const annual = annualAvailable && interval === "annual";
  const unit = annual ? t("perUnitYear") : t("perUnitMonth");
  const annualMonthsFree = React.useMemo(() => {
    const paid = plans.find((p) => p.amountCents > 0 && p.annualAmountCents);
    if (!paid || !paid.annualAmountCents) return null;
    const months = 12 - Math.round(paid.annualAmountCents / paid.amountCents);
    return months > 0 ? months : null;
  }, [plans]);

  const intervalBtn = (active: boolean) =>
    [
      "hit-target rounded-pill px-4 py-2 font-body text-[13px] font-bold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none",
      active ? "bg-surface-dark text-ink-inverse" : "text-muted-strong hover:bg-primary/5",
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

      <div className="grid items-stretch gap-[22px] md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => {
          const Icon = ICONS[plan.id];
          const price = annual && plan.annualAmountCents ? formatCents(plan.annualAmountCents) : plan.displayPrice;
          const points = t.raw(`plans.${plan.id}.points`) as string[];
          return (
            <div
              key={plan.id}
              data-plan={plan.id}
              className={`relative flex flex-col rounded-card bg-card p-7 sm:p-8 ${
                plan.featured ? "border-2 border-primary shadow-selected" : "border border-subtle shadow-card"
              }`}
            >
              <span className={`grid size-11 place-items-center rounded-2xl ${plan.featured ? "bg-gradient-primary text-ink-inverse" : "bg-primary/10 text-primary"}`}>
                <Icon className="size-[22px]" aria-hidden />
              </span>
              <h3 className="mt-4 font-heading text-[22px] font-bold text-ink">{plan.name}</h3>
              <p className="font-body text-sm text-muted">{t(`plans.${plan.id}.for`)}</p>
              <div className="mt-4 flex flex-wrap items-baseline gap-1.5">
                <span className="font-heading text-[40px] font-bold leading-none text-ink">{price}</span>
                {plan.amountCents > 0 ? <span className="font-body text-[15px] font-semibold text-muted">{unit}</span> : null}
              </div>
              <p className="mt-1 min-h-4 font-body text-[11.5px] font-bold text-muted-faint">
                {plan.amountCents > 0 && discountLive ? t("listNote") : null}
              </p>
              <div className="my-4 h-px bg-subtle" />
              <ul className="mb-6 flex flex-1 flex-col gap-2.5">
                {points.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 font-body text-[14.5px] text-muted-strong">
                    <Check className="mt-0.5 size-[18px] shrink-0 text-success" strokeWidth={2.4} aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              <a
                href={plan.signupHref}
                data-testid={`plan-cta-${plan.id}`}
                className={`hit-target flex items-center justify-center gap-2 rounded-input py-3.5 font-heading text-[15px] font-semibold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none ${
                  plan.featured
                    ? "bg-gradient-primary text-ink-inverse shadow-purple hover:shadow-purple-lg"
                    : "border-[1.5px] border-default bg-card text-primary hover:bg-primary/5"
                }`}
              >
                {plan.trialDays > 0 ? t("tryFree", { name: plan.name, days: plan.trialDays }) : t("startOn", { name: plan.name })}
                <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
              </a>
              <p className="mt-2.5 min-h-[15px] text-center font-body text-xs text-muted">
                {plan.trialDays > 0 ? (plan.requiresCardForTrial ? t("cardRequired") : t("noCardRequired")) : null}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
