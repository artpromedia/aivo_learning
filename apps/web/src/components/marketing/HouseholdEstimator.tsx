"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { HouseholdPolicyVM } from "@/lib/marketing/family-pricing-types";
import {
  computeHouseholdEstimate,
  discountCentsHalfUp,
  formatCents,
  listCentsForInterval,
  ordinalFor,
  type EstimatorInterval,
  type EstimatorPlanOption,
} from "@/lib/billing/householdEstimator";

/**
 * "Household savings" section for the public family-pricing experience
 * (design 01 / board 1b): the graduated additional-learner ladder explainer
 * plus the interactive household estimator.
 *
 * Props-driven: the SERVED household policy and the canonical paid-plan list
 * arrive from the shared FamilyPricingViewModel (server-resolved, validated,
 * fail-closed), so this island never fetches, never flashes a loading state,
 * and can never disagree with the plan cards above it. Nothing commercial is
 * embedded here; the estimator is preview-only and re-derives with the same
 * round-half-up rule the server prices with. Real positions and prices are
 * always server-computed at checkout. Renders null with no wrapper when the
 * policy is absent or grants no discount.
 */
export function HouseholdSavingsSection({
  policy,
  plans,
  annualAvailable,
}: {
  policy: HouseholdPolicyVM | null;
  plans: readonly EstimatorPlanOption[];
  annualAvailable: boolean;
}) {
  const t = useTranslations("marketing.pricing.household");
  const locale = useLocale();
  if (!policy || policy.tiers.length === 0 || plans.length === 0) return null;
  if (!policy.tiers.some((tier) => tier.percentageOff > 0)) return null;

  return (
    <section aria-labelledby="household-h" className="bg-card" data-testid="household-savings" data-policy-version={policy.version}>
      <div className="mx-auto max-w-[1240px] px-6 pb-4 pt-12">
        <LadderExplainer t={t} locale={locale} policy={policy} examplePlan={plans[0]} />
        <Estimator t={t} locale={locale} policy={policy} plans={plans} annualAvailable={annualAvailable} />
      </div>
    </section>
  );
}

type Translate = ReturnType<typeof useTranslations>;

/** Ladder rows from the served tiers: "1st learner · full list price", "2nd learner · save 15%", … */
function ladderEntries(policy: HouseholdPolicyVM, locale: string) {
  const entries: { key: string; label: string; percent: number }[] = [];
  for (const tier of policy.tiers) {
    if (tier.paidLearnerPositionTo == null) {
      entries.push({
        key: `p${tier.paidLearnerPositionFrom}plus`,
        label: `${ordinalFor(locale, tier.paidLearnerPositionFrom)}+`,
        percent: tier.percentageOff,
      });
    } else {
      for (let p = tier.paidLearnerPositionFrom; p <= tier.paidLearnerPositionTo; p += 1) {
        entries.push({ key: `p${p}`, label: ordinalFor(locale, p), percent: tier.percentageOff });
      }
    }
  }
  return entries;
}

function LadderExplainer({
  t,
  locale,
  policy,
  examplePlan,
}: {
  t: Translate;
  locale: string;
  policy: HouseholdPolicyVM;
  examplePlan: EstimatorPlanOption;
}) {
  const entries = ladderEntries(policy, locale);
  return (
    <div className="rounded-card border border-emerald-100 bg-emerald-50 p-7 sm:p-8">
      <p className="font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-emerald-700">{t("eyebrow")}</p>
      <h2 id="household-h" className="mt-2 font-heading text-[24px] font-bold text-ink sm:text-[27px]">
        {t("title")}
      </h2>
      <p className="mt-3 max-w-[640px] font-body text-[14.5px] leading-relaxed text-muted-strong">{t("body")}</p>
      <ul className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
        {entries.map((e) => {
          // Example net on the first paid plan's monthly list — served data,
          // priced by the ONE shared half-up rule.
          const list = examplePlan.amountCents;
          const net = list - discountCentsHalfUp(list, e.percent);
          return (
            <li key={e.key} className="flex flex-col gap-1 rounded-2xl border border-emerald-100 bg-card px-4 py-3">
              <span className="font-body text-[13px] font-bold text-slate-700">{t("positionRow", { position: e.label })}</span>
              <span className="font-body text-[13px] font-extrabold text-emerald-700">
                {e.percent === 0 ? t("fullPrice") : t("save", { percent: e.percent })}
              </span>
              <span className="font-body text-[12px] text-slate-600">
                {examplePlan.name} {formatCents(net)}
                {t("perMonth")}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 font-body text-[12px] leading-relaxed text-slate-600">{t("priceOnlyNote")}</p>
    </div>
  );
}

const MAX_ROWS = 10;

function Estimator({
  t,
  locale,
  policy,
  plans,
  annualAvailable,
}: {
  t: Translate;
  locale: string;
  policy: HouseholdPolicyVM;
  plans: readonly EstimatorPlanOption[];
  annualAvailable: boolean;
}) {
  const [interval, setInterval] = React.useState<EstimatorInterval>("monthly");
  const [rows, setRows] = React.useState<{ key: number; planId: string }[]>([
    { key: 1, planId: plans[0].id },
    { key: 2, planId: plans[0].id },
  ]);
  const nextKey = React.useRef(3);
  const effectiveInterval: EstimatorInterval = annualAvailable ? interval : "monthly";

  const estimate = computeHouseholdEstimate(
    rows.map((r) => ({ planId: r.planId })),
    effectiveInterval,
    plans,
    policy.tiers,
  );
  const per = effectiveInterval === "annual" ? t("perYear") : t("perMonth");
  const totalLabel = effectiveInterval === "annual" ? t("totalLabelAnnual") : t("totalLabelMonthly");

  const addRow = () =>
    setRows((r) => (r.length >= MAX_ROWS ? r : [...r, { key: nextKey.current++, planId: plans[0].id }]));
  const removeRow = (key: number) => setRows((r) => (r.length <= 1 ? r : r.filter((x) => x.key !== key)));
  const setPlan = (key: number, planId: string) => setRows((r) => r.map((x) => (x.key === key ? { ...x, planId } : x)));

  const intervalBtn = (active: boolean) =>
    [
      "hit-target rounded-pill px-4 py-2 font-body text-[13px] font-bold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none",
      active ? "bg-surface-dark text-ink-inverse" : "border border-subtle bg-card text-muted-strong hover:bg-primary/5",
    ].join(" ");

  return (
    <div className="mt-6 rounded-card border border-subtle bg-footer p-6 sm:p-8" data-testid="household-estimator">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-heading text-[20px] font-bold text-ink">{t("estimatorTitle")}</h3>
          <p className="mt-1 font-body text-[13px] text-muted">{t("estimatorSub")}</p>
        </div>
        {annualAvailable ? (
          <div className="flex items-center gap-2" role="group" aria-label={t("intervalAria")}>
            <button type="button" onClick={() => setInterval("monthly")} aria-pressed={interval === "monthly"} className={intervalBtn(interval === "monthly")}>
              {t("monthly")}
            </button>
            <button type="button" onClick={() => setInterval("annual")} aria-pressed={interval === "annual"} className={intervalBtn(interval === "annual")}>
              {t("annual")}
            </button>
          </div>
        ) : null}
      </div>

      <ul className="flex flex-col gap-2.5">
        {rows.map((row, i) => {
          const computed = estimate.rows[i];
          if (!computed) return null;
          const label = t("learnerLabel", { index: i + 1 });
          const plan = plans.find((p) => p.id === row.planId) ?? plans[0];
          const rowAria = t("rowAria", {
            label,
            plan: plan.name,
            position: ordinalFor(locale, computed.paidLearnerPosition),
            list: formatCents(computed.listAmountCents),
            percent: computed.percentOff,
            amount: formatCents(computed.discountAmountCents),
            net: formatCents(computed.netAmountCents),
          });
          return (
            <li
              key={row.key}
              aria-label={rowAria}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-subtle bg-card px-4 py-3 shadow-card sm:gap-4 sm:px-5"
            >
              <span className="w-[86px] font-body text-[14px] font-extrabold text-ink">{label}</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
                {plans.map((p) => {
                  const active = row.planId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlan(row.key, p.id)}
                      aria-pressed={active}
                      className={[
                        "hit-target rounded-pill px-3.5 py-1.5 font-body text-[12.5px] font-bold transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-1 motion-reduce:transition-none",
                        active
                          ? "border-[1.5px] border-primary bg-primary/10 text-primary-dark"
                          : "border border-subtle bg-card text-muted-strong hover:bg-primary/5",
                      ].join(" ")}
                    >
                      {p.name} {formatCents(listCentsForInterval(p, effectiveInterval))}
                    </button>
                  );
                })}
              </div>
              <span
                aria-label={t("positionNote", { position: ordinalFor(locale, computed.paidLearnerPosition) })}
                className="rounded-pill bg-slate-100 px-3 py-1 font-body text-[11.5px] font-bold text-slate-700"
              >
                {t("positionPill", { position: ordinalFor(locale, computed.paidLearnerPosition) })}
                {" · "}
                {computed.percentOff === 0 ? t("noDiscount") : t("percentOff", { percent: computed.percentOff })}
              </span>
              <span className="ms-auto text-end">
                <span className="font-heading text-[18px] font-bold text-ink">{formatCents(computed.netAmountCents)}</span>
                <span className="font-body text-[12px] text-muted-faint">{per}</span>
              </span>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  aria-label={t("removeLearner", { index: i + 1 })}
                  className="hit-target grid place-items-center rounded-full border border-subtle bg-card font-body text-[14px] text-muted-faint transition hover:text-muted-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary motion-reduce:transition-none"
                >
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        {rows.length < MAX_ROWS ? (
          <button
            type="button"
            onClick={addRow}
            className="hit-target rounded-pill border-2 border-dashed border-primary-light bg-primary/5 px-5 py-2.5 font-heading text-[14px] font-bold text-primary transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            {t("addLearner")}
          </button>
        ) : (
          <span />
        )}
        <div
          role="status"
          aria-live="polite"
          aria-label={t("totalAria", {
            interval: effectiveInterval === "annual" ? "annual" : "monthly",
            total: formatCents(estimate.totalCents),
            savings: formatCents(estimate.savingsCents),
          })}
          className="flex flex-wrap items-center gap-5 rounded-2xl bg-surface-dark px-5 py-3.5"
        >
          <div>
            <div className="font-body text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-glass-fg-muted">{totalLabel}</div>
            <div className="font-heading text-[24px] font-bold text-ink-inverse">
              {formatCents(estimate.totalCents)}
              <span className="font-body text-[12.5px] text-glass-fg-muted">{per}</span>
            </div>
          </div>
          <div className="border-s border-glass-weak ps-5">
            <div className="font-body text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-emerald-300">{t("savingsLabel")}</div>
            <div className="font-heading text-[17px] font-bold text-emerald-400">
              {formatCents(estimate.savingsCents)}
              {per}
            </div>
          </div>
        </div>
      </div>
      <p className="mt-3 font-body text-[11.5px] text-muted-faint">
        {t("previewNote")} <span className="font-mono">{policy.version}</span>
      </p>
    </div>
  );
}
