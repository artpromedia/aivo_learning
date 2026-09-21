import * as React from "react";
import { getTranslations } from "next-intl/server";
import type { FamilyPlanVM, FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { Cta } from "@/components/marketing/primitives/Cta";

/**
 * The plan-choice step, bound to the family-pricing view model: catalog name,
 * display price and one chip per plan — "real {price}, no card" for Free,
 * "{days}-day trial" (no card / card required, per the catalog) for paid
 * plans. Every figure is an ICU value; degraded ⇒ the copy plus a link to the
 * pricing page and no figure at all.
 */
const CHIP =
  "inline-flex shrink-0 items-center whitespace-nowrap rounded-pill border px-2.5 py-[3px] font-body text-[11px] font-extrabold";

export async function PlanChoiceStep({ vm }: { vm: FamilyPricingViewModel }) {
  const t = await getTranslations("marketing.gtm.getStarted.plan");

  if (vm.degraded) {
    return (
      <div className="mt-3 rounded-input border border-subtle bg-surface px-4 py-3" data-testid="get-started-plans-degraded">
        <p className="font-body text-[13.5px] leading-snug text-ink-2">{t("unavailable")}</p>
        <Cta href="/families/pricing" variant="tertiary">
          {t("compareCta")}
        </Cta>
      </div>
    );
  }

  // Free always gets its chip; a paid plan gets a trial chip only when the
  // catalog actually grants a trial — never a "0-day trial".
  const chip = (plan: FamilyPlanVM): string | null => {
    if (plan.amountCents === 0) return t("freeChip", { price: plan.displayPrice });
    if (plan.trialDays > 0) return t(plan.requiresCardForTrial ? "trialCardChip" : "trialNoCardChip", { days: plan.trialDays });
    return null;
  };
  // A trial that authorizes a card converts at its end unless cancelled; the
  // note describes the kind of trial the served catalog actually sells.
  const anyCardTrial = vm.plans.some((p) => p.amountCents > 0 && p.trialDays > 0 && p.requiresCardForTrial);

  return (
    <div className="mt-3" data-testid="get-started-plans" data-plan-catalog-version={vm.catalogVersion}>
      <ul className="flex flex-col gap-2.5">
        {vm.plans.map((plan) => (
          <li
            key={plan.id}
            data-plan={plan.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-input border border-default bg-card px-4 py-3"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-heading text-base font-bold text-ink">{plan.name}</span>
              {chip(plan) ? (
                <span
                  className={`${CHIP} ${
                    plan.amountCents === 0
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-violet-200 bg-violet-50 text-violet-800"
                  }`}
                >
                  {chip(plan)}
                </span>
              ) : null}
            </div>
            <span className="font-body text-[15px] font-extrabold text-ink">
              {plan.displayPrice}
              {plan.amountCents > 0 ? <span className="ms-1 text-xs font-semibold text-muted">{t("unit")}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 font-body text-[13px] leading-relaxed text-muted">{t(anyCardTrial ? "noteCard" : "note")}</p>
      <Cta href="/families/pricing" variant="tertiary">
        {t("compareCta")}
      </Cta>
    </div>
  );
}
