import * as React from "react";
import { getLocale, getTranslations } from "next-intl/server";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { paidPlans, savingsRenderable } from "@/lib/marketing/family-pricing-types";
import { computeHouseholdEstimate, formatCents, ordinalFor } from "@/lib/billing/householdEstimator";

/**
 * Mixed-plan sample households (design board 1b) — server component.
 *
 * Rows are COMPUTED from the served policy and the canonical plan list cents
 * through the one shared estimator rule, so the samples can never disagree
 * with the interactive estimator or with checkout's half-up rounding. Two
 * examples: a same-plan pair and a mixed Pro/Premium pair — the mixed case is
 * what proves each learner's discount applies to that learner's OWN list
 * price. Renders null unless savings are renderable.
 */
export async function MixedPlanExamples({ vm }: { vm: FamilyPricingViewModel }) {
  if (!savingsRenderable(vm)) return null;
  const plans = paidPlans(vm);
  if (plans.length === 0) return null;
  const t = await getTranslations("marketing.pricing.household");
  const locale = await getLocale();
  const options = plans.map((p) => ({ id: p.id, name: p.name, amountCents: p.amountCents, annualAmountCents: p.annualAmountCents }));
  const [first, second] = [plans[0], plans[1] ?? plans[0]];
  const examples = [
    { key: "twoPro", title: t("exampleTwoPro", { plan: first.name }), rows: [first, first] },
    ...(plans.length > 1 ? [{ key: "mixed", title: t("exampleMixed", { planA: first.name, planB: second.name }), rows: [first, second] }] : []),
  ];

  return (
    <div className="mx-auto max-w-[1240px] px-6 pt-5" data-testid="mixed-plan-examples">
      <h3 className="font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">{t("examplesTitle")}</h3>
      <div className="mt-3 grid gap-3.5 md:grid-cols-2">
        {examples.map((ex) => {
          const est = computeHouseholdEstimate(
            ex.rows.map((p) => ({ planId: p.id })),
            "monthly",
            options,
            vm.policy.tiers,
          );
          return (
            <div key={ex.key} className="rounded-2xl border border-subtle bg-card px-5 py-[18px] shadow-card">
              <p className="font-body text-[15px] font-extrabold text-ink">{ex.title}</p>
              <ul className="mt-2.5 flex flex-col gap-1.5">
                {est.rows.map((r, i) => (
                  <li key={`${r.planId}-${i}`} className="flex justify-between gap-3 font-body text-[13px] text-muted-strong">
                    <span>
                      {t("positionRow", { position: ordinalFor(locale, r.paidLearnerPosition) })} · {ex.rows[i].name}
                      {r.percentOff > 0 ? ` (${t("percentOff", { percent: r.percentOff })})` : ""}
                    </span>
                    <span className="font-extrabold">
                      {formatCents(r.netAmountCents)}
                      {t("perMonth")}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap justify-between gap-3 border-t border-dashed border-subtle pt-2.5 font-body text-sm">
                <span className="font-extrabold text-ink">{t("familyTotal")}</span>
                <span>
                  <span className="font-extrabold text-ink">
                    {formatCents(est.totalCents)}
                    {t("perMonth")}
                  </span>{" "}
                  <span className="font-extrabold text-emerald-700">{t("saves", { amount: formatCents(est.savingsCents) })}</span>
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center font-body text-xs text-muted-faint">{t("examplesNote")}</p>
    </div>
  );
}
