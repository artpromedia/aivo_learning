import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { FamilyPlanVM, FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";

/**
 * Free-vs-paid block. Names, prices, tutor counts, minutes and the trial
 * length all arrive through the family-pricing view model; the copy carries
 * only ICU slots. Degraded ⇒ the honest line and the same two routes, no
 * figure at all. The school card routes to institutional discovery — a
 * separate conversation, never the parent signup.
 */
export async function FreeVsPaid({ vm }: { vm: FamilyPricingViewModel }) {
  const t = await getTranslations("marketing.start");
  const trialDays = vm.facts.trialDays;
  // One clause per fact that actually exists: the free row states its weekly
  // allowance (or "unlimited" when the catalog sets none), a paid row its
  // trial only when the catalog grants one. Nothing here prints a 0 or a null.
  const rowText = (plan: FamilyPlanVM) => {
    const parts = [t(`plans.rows.${plan.id}`, { tutors: plan.includedTutorCount })];
    if (plan.amountCents === 0) {
      parts.push(
        plan.weeklyMinutes === null ? t("plans.rows.unlimited") : t("plans.rows.minutes", { minutes: plan.weeklyMinutes }),
      );
    } else if (plan.trialDays > 0) {
      parts.push(t("plans.rows.trial", { days: plan.trialDays }));
    }
    return parts.join(" · ");
  };
  // A trial that authorizes a card converts at its end unless cancelled; the
  // footnote says which kind the served catalog actually sells.
  const anyCardTrial = vm.plans.some((p) => p.amountCents > 0 && p.trialDays > 0 && p.requiresCardForTrial);

  return (
    <section className="@container bg-surface">
      <div className="mx-auto grid max-w-marketing-page grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-4 px-6 py-9 sm:px-10">
        <div
          className="rounded-[18px] border border-default bg-card p-[22px] shadow-card"
          data-testid="start-plans"
          data-degraded-reason={vm.degradedReason ?? undefined}
        >
          <h2 className="font-heading text-xl font-bold text-ink">{t("plans.title")}</h2>
          {vm.degraded ? (
            <p className="mt-3 font-body text-sm leading-relaxed text-muted-strong">{t("plans.degraded")}</p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-subtle">
                {vm.plans.map((plan) => (
                  <li
                    key={plan.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-3"
                    data-testid={`start-plan-${plan.id}`}
                  >
                    <span className="min-w-0">
                      <span className="block font-body text-[15px] font-extrabold text-ink">{plan.name}</span>
                      <span className="block font-body text-[13px] text-muted">{rowText(plan)}</span>
                    </span>
                    <span className="font-heading text-lg font-bold text-ink">{plan.displayPrice}</span>
                  </li>
                ))}
              </ul>
              {trialDays ? (
                <p className="mt-3 font-body text-xs leading-relaxed text-muted">{t(anyCardTrial ? "plans.footnoteCard" : "plans.footnote", { days: trialDays })}</p>
              ) : null}
            </>
          )}
        </div>

        <div className="rounded-[18px] border border-default bg-card p-[22px] shadow-card">
          <h2 className="font-heading text-xl font-bold text-ink">{t("school.title")}</h2>
          <p className="mt-2.5 font-body text-sm leading-relaxed text-muted-strong">{t("school.body")}</p>
          <div className="mt-4">
            <Link
              href="/institutions/discovery"
              data-testid="start-discovery-cta"
              className="hit-target inline-flex items-center gap-1.5 rounded-pill border-[1.5px] border-default bg-card px-5 py-3 font-body text-[13.5px] font-bold text-primary transition hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
            >
              {t("school.cta")}
              <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
