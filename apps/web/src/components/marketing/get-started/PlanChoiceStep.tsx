import * as React from "react";
import { getTranslations } from "next-intl/server";
import type { FamilyPlanVM, FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { Cta } from "@/components/marketing/primitives/Cta";

/** Plan choice bound to the family-pricing view model. */
const CHIP =
  "inline-flex shrink-0 items-center whitespace-nowrap rounded-pill border px-2.5 py-[3px] font-body text-xs font-extrabold";

export async function PlanChoiceStep({ vm }: { vm: FamilyPricingViewModel }) {
  const t = await getTranslations("marketing.gtm.getStarted.plan");

  if (vm.degraded) {
    return (
      <div className="mt-3 rounded-input border border-subtle bg-surface px-4 py-3" data-testid="get-started-plans-degraded">
        <p className="font-body text-sm leading-snug text-ink-2">{t("unavailable")}</p>
        <Cta href="/families/pricing" variant="tertiary">
          {t("compareCta")}
        </Cta>
      </div>
    );
  }

  const chip = (plan: FamilyPlanVM): string | null => {
    if (plan.amountCents === 0) return t("freeChip", { price: plan.displayPrice });
    return null;
  };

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
                      : "border-subtle bg-surface text-muted-strong"
                  }`}
                >
                  {chip(plan)}
                </span>
              ) : null}
            </div>
            <span className="font-body text-base font-extrabold text-ink">
              {plan.displayPrice}
              {plan.amountCents > 0 ? <span className="ms-1 text-xs font-semibold text-muted">{t("unit")}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 font-body text-sm leading-relaxed text-muted">{t("note")}</p>
      <Cta href="/families/pricing" variant="tertiary">
        {t("compareCta")}
      </Cta>
    </div>
  );
}
