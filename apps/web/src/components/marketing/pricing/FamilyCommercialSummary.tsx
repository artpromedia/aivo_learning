import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { savingsRenderable } from "@/lib/marketing/family-pricing-types";
import { ordinalFor } from "@/lib/billing/householdEstimator";
import { appHostUrl } from "@/lib/marketing-links";
import { HouseholdSavingsCompact } from "./HouseholdSavingsCompact";

/**
 * Families column of the homepage "Choose a path" section (design board 1a).
 *
 * First message: one plan per learner, automatic savings as the family grows.
 * Every figure arrives through the shared FamilyPricingViewModel (canonical
 * PLAN_CATALOG + the served household policy) — nothing commercial is typed
 * here, and the compact ladder is derived from policy tiers. Degraded ⇒ copy
 * + "Compare family plans" only. Discount not live ⇒ no ladder, generic
 * support line, no gap. The full interactive estimator deliberately lives on
 * /families/pricing, not in this dense three-column section.
 */
export async function FamilyCommercialSummary({ vm }: { vm: FamilyPricingViewModel }) {
  const t = await getTranslations("marketing.home.paths.families");
  const th = await getTranslations("marketing.pricing.household");
  const tc = await getTranslations("marketing.cta");
  const locale = await getLocale();
  const showLadder = savingsRenderable(vm);

  const compareCta = (
    <Link
      href="/families/pricing"
      className="hit-target inline-flex items-center gap-1.5 rounded-pill border-[1.5px] border-default bg-card px-4 py-2 font-body text-[13.5px] font-bold text-primary transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
    >
      {t("ctaCompare")}
      <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
    </Link>
  );

  return (
    <div className="rounded-card border-[1.5px] border-violet-200 bg-card p-[22px] shadow-sm" data-testid="home-family-summary">
      <h3 className="mb-2.5 font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">{t("label")}</h3>
      {vm.degraded ? (
        <>
          <p className="font-body text-sm leading-relaxed text-muted">{t("degraded")}</p>
          <div className="mt-4">{compareCta}</div>
        </>
      ) : (
        <>
          <p className="font-heading text-[19px] font-semibold leading-snug text-ink text-pretty">{showLadder ? t("heading") : t("headingNoDiscount")}</p>
          <p className="mt-2 font-body text-[13px] leading-relaxed text-muted text-pretty">
            {showLadder ? t("support") : t("supportNoDiscount")}
          </p>
          <ul className="mt-3.5 flex flex-col gap-2">
            {vm.plans.map((plan) => (
              <li key={plan.id} className="rounded-2xl border border-subtle px-3.5 py-3">
                {/* flex-wrap: name + price exceed the card at 320px — the price drops below instead of overflowing. */}
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="font-body text-[15px] font-extrabold text-ink">{plan.name}</span>
                  <span className="inline-flex flex-wrap items-baseline gap-1.5">
                    <span className="font-heading text-lg font-semibold text-ink">{plan.displayPrice}</span>
                    {plan.amountCents > 0 ? (
                      <span className="font-body text-[10.5px] font-bold text-muted">{t("listPriceTag")}</span>
                    ) : null}
                  </span>
                </div>
                <p className="mt-1 font-body text-xs leading-relaxed text-muted">
                  {t(`inclusions.${plan.id}`, {
                    tutors: plan.includedTutorCount,
                    minutes: plan.weeklyMinutes ?? 0,
                    selectable: plan.selectableSubjectLimit,
                    seats:
                      (plan.seats.parent ?? 0) +
                      (plan.seats.caregiver ?? 0) +
                      (plan.seats.therapist ?? 0) +
                      (plan.seats.teacher ?? 0),
                  })}
                </p>
              </li>
            ))}
          </ul>
          {showLadder ? (
            <HouseholdSavingsCompact
              policy={vm.policy}
              labels={{
                title: t("ladderTitle"),
                trustNote: th("priceOnlyNote"),
                fullPrice: th("fullPrice"),
                save: (percent) => th("save", { percent }),
                position: (position, open) =>
                  th("positionRow", { position: open ? `${ordinalFor(locale, position)}+` : ordinalFor(locale, position) }),
              }}
            />
          ) : null}
          {vm.facts.trialDays ? (
            <p className="mt-3 font-body text-xs font-bold text-muted">{t("trial", { days: vm.facts.trialDays })}</p>
          ) : null}
          {/* Annual is not merely hidden — we say why, so the absence is not read as a missing feature. */}
          {!vm.annualAvailable ? <p className="mt-1 font-body text-[11px] text-muted">{t("annualPending")}</p> : null}
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <a
              href={appHostUrl("/signup")}
              className="hit-target inline-flex items-center gap-1.5 rounded-pill bg-gradient-primary-br px-5 py-2 font-heading text-[15px] font-semibold text-ink-inverse shadow-purple transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              {tc("startFree")}
            </a>
            {compareCta}
          </div>
        </>
      )}
    </div>
  );
}
