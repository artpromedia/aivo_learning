"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import {
  computeHouseholdEstimate,
  discountCentsHalfUp,
  formatCents,
  listCentsForInterval,
  ordinal,
  type EstimatorInterval,
  type EstimatorPlanOption,
} from "@/lib/billing/householdEstimator";

/**
 * "Household savings" section for the public pricing page (design 01):
 * the graduated additional-learner ladder explainer plus the interactive
 * household estimator.
 *
 * Every price and percentage renders from SERVED billing configuration
 * (`GET /api/billing/plans` → plan list prices + `householdDiscountPolicy`)
 * — nothing is embedded here. The estimator is preview-only: each row
 * re-derives client-side for responsiveness, but real positions and prices
 * are always server-computed at checkout (signed price previews). While the
 * catalog loads — or when billing-svc is unreachable — the section renders
 * nothing rather than fabricated numbers.
 */
export function HouseholdSavingsSection() {
  const t = useTranslations("marketing.pricing.household");
  const catalog = useResult(() => api.getHouseholdBillingCatalog(), []);

  if (catalog.status !== "success" || !catalog.data) return null;
  const policy = catalog.data.policy;
  const paidPlans: EstimatorPlanOption[] = catalog.data.plans
    .filter((p) => p.selfServeCheckout && p.amountCents != null && p.amountCents > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      amountCents: p.amountCents as number,
      annualAmountCents: p.annualAmountCents,
    }));
  if (!policy || policy.tiers.length === 0 || paidPlans.length === 0) return null;

  return (
    <section aria-labelledby="household-h" className="bg-white">
      <div className="mx-auto max-w-[1240px] px-6 pb-4 pt-12">
        <LadderExplainer t={t} policy={policy} examplePlan={paidPlans[0]} />
        <Estimator t={t} policy={policy} plans={paidPlans} />
      </div>
    </section>
  );
}

type Translate = ReturnType<typeof useTranslations>;

/** Ladder rows from the served tiers: "1st learner · full list price", "2nd learner · save 15%", … */
function ladderEntries(policy: { tiers: api.HouseholdDiscountTierWire[] }, locale: string) {
  const entries: { key: string; label: string; percent: number }[] = [];
  for (const tier of policy.tiers) {
    if (tier.paidLearnerPositionTo == null) {
      entries.push({
        key: `p${tier.paidLearnerPositionFrom}plus`,
        label: `${ordinal(tier.paidLearnerPositionFrom, locale)}+`,
        percent: tier.percentageOff,
      });
    } else {
      for (let p = tier.paidLearnerPositionFrom; p <= tier.paidLearnerPositionTo; p += 1) {
        entries.push({ key: `p${p}`, label: ordinal(p, locale), percent: tier.percentageOff });
      }
    }
  }
  return entries;
}

function LadderExplainer({
  t,
  policy,
  examplePlan,
}: {
  t: Translate;
  policy: { version: string; tiers: api.HouseholdDiscountTierWire[] };
  examplePlan: EstimatorPlanOption;
}) {
  const locale = useLocale();
  const entries = ladderEntries(policy, locale);
  return (
    <div className="rounded-[24px] border border-emerald-100 bg-emerald-50 p-7 sm:p-8">
      <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-emerald-600">{t("eyebrow")}</p>
      <h2 id="household-h" className="mt-2 font-heading text-[24px] font-bold text-[#1C1733] sm:text-[27px]">
        {t("title")}
      </h2>
      <p className="mt-3 max-w-[640px] text-[14.5px] leading-relaxed text-[#3A3553]">{t("body")}</p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {entries.map((e) => {
          // Example net on the first paid plan's monthly list — served data,
          // priced by the ONE shared half-up rule.
          const list = examplePlan.amountCents;
          const net = list - discountCentsHalfUp(list, e.percent);
          return (
            <div
              key={e.key}
              className="flex flex-col gap-1 rounded-[14px] border border-emerald-100 bg-white px-4 py-3"
            >
              <span className="text-[13px] font-bold text-[#334155]">{t("positionRow", { position: e.label })}</span>
              <span className="text-[13px] font-extrabold text-emerald-600">
                {e.percent === 0 ? t("fullPrice") : t("save", { percent: e.percent })}
              </span>
              <span className="text-[12px] text-[#64748B]">
                {examplePlan.name} {formatCents(net)}
                {t("perMonth")}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-[#64748B]">{t("priceOnlyNote")}</p>
    </div>
  );
}

const MAX_ROWS = 10;

function Estimator({
  t,
  policy,
  plans,
}: {
  t: Translate;
  policy: { version: string; tiers: api.HouseholdDiscountTierWire[] };
  plans: EstimatorPlanOption[];
}) {
  const locale = useLocale();
  const [interval, setInterval] = React.useState<EstimatorInterval>("monthly");
  const [rows, setRows] = React.useState<{ key: number; planId: string }[]>([
    { key: 1, planId: plans[0].id },
    { key: 2, planId: plans[0].id },
  ]);
  const nextKey = React.useRef(3);

  const estimate = computeHouseholdEstimate(
    rows.map((r) => ({ planId: r.planId })),
    interval,
    plans,
    policy.tiers,
  );
  const per = interval === "annual" ? t("perYear") : t("perMonth");
  const totalLabel = interval === "annual" ? t("totalLabelAnnual") : t("totalLabelMonthly");

  const addRow = () =>
    setRows((r) =>
      r.length >= MAX_ROWS ? r : [...r, { key: nextKey.current++, planId: plans[0].id }],
    );
  const removeRow = (key: number) => setRows((r) => (r.length <= 1 ? r : r.filter((x) => x.key !== key)));
  const setPlan = (key: number, planId: string) =>
    setRows((r) => r.map((x) => (x.key === key ? { ...x, planId } : x)));

  const intervalBtn = (active: boolean) =>
    [
      "rounded-pill px-4 py-2 text-[13px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none",
      active ? "bg-[#0F172A] text-white" : "border border-[#E4DDF4] bg-white text-[#5B5470] hover:bg-primary/5",
    ].join(" ");

  return (
    <div className="mt-6 rounded-[24px] border border-[#EAE4F7] bg-[#FBFAFE] p-6 sm:p-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-heading text-[20px] font-bold text-[#1C1733]">{t("estimatorTitle")}</h3>
          <p className="mt-1 text-[13px] text-[#6B6383]">{t("estimatorSub")}</p>
        </div>
        <div className="flex items-center gap-2" role="group" aria-label={t("estimatorTitle")}>
          <button type="button" onClick={() => setInterval("monthly")} aria-pressed={interval === "monthly"} className={intervalBtn(interval === "monthly")}>
            {t("monthly")}
          </button>
          <button type="button" onClick={() => setInterval("annual")} aria-pressed={interval === "annual"} className={intervalBtn(interval === "annual")}>
            {t("annual")}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {rows.map((row, i) => {
          const computed = estimate.rows[i];
          if (!computed) return null;
          const label = t("learnerLabel", { index: i + 1 });
          const plan = plans.find((p) => p.id === row.planId) ?? plans[0];
          const rowAria = t("rowAria", {
            label,
            plan: plan.name,
            position: ordinal(computed.paidLearnerPosition, locale),
            list: formatCents(computed.listAmountCents),
            percent: computed.percentOff,
            amount: formatCents(computed.discountAmountCents),
            net: formatCents(computed.netAmountCents),
          });
          return (
            <div
              key={row.key}
              aria-label={rowAria}
              className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[#EFEAF8] bg-white px-4 py-3 shadow-card sm:gap-4 sm:px-5"
            >
              <span className="w-[86px] text-[14px] font-extrabold text-[#1C1733]">{label}</span>
              <div className="flex gap-2" role="group" aria-label={label}>
                {plans.map((p) => {
                  const active = row.planId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlan(row.key, p.id)}
                      aria-pressed={active}
                      className={[
                        "rounded-pill px-3.5 py-1.5 text-[12.5px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-reduce:transition-none",
                        active
                          ? "border-[1.5px] border-primary bg-primary/10 text-primary-dark"
                          : "border border-[#E4DDF4] bg-white text-[#5B5470] hover:bg-primary/5",
                      ].join(" ")}
                    >
                      {p.name} {formatCents(listCentsForInterval(p, interval))}
                    </button>
                  );
                })}
              </div>
              <span
                aria-label={t("positionNote", { position: ordinal(computed.paidLearnerPosition, locale) })}
                className="rounded-pill bg-[#F1F5F9] px-3 py-1 text-[11.5px] font-bold text-[#475569]"
              >
                {t("positionPill", { position: ordinal(computed.paidLearnerPosition, locale) })}
                {" · "}
                {computed.percentOff === 0 ? t("noDiscount") : t("percentOff", { percent: computed.percentOff })}
              </span>
              <span className="ml-auto text-right">
                <span className="font-heading text-[18px] font-bold text-[#1C1733]">{formatCents(computed.netAmountCents)}</span>
                <span className="text-[12px] text-[#94A3B8]">{per}</span>
              </span>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  aria-label={t("removeLearner", { index: i + 1 })}
                  className="grid size-7 place-items-center rounded-full border border-[#E4DDF4] bg-white text-[14px] text-[#94A3B8] transition hover:text-[#5B5470] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        {rows.length < MAX_ROWS ? (
          <button
            type="button"
            onClick={addRow}
            className="rounded-pill border-2 border-dashed border-[#C4B5FD] bg-[#FAF5FF] px-5 py-2.5 font-heading text-[14px] font-bold text-primary transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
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
            // Localized interval word — the aria sentence is already in the
            // interface language, so the interpolation must be too.
            interval: interval === "annual" ? t("intervalAnnual") : t("intervalMonthly"),
            total: formatCents(estimate.totalCents),
            savings: formatCents(estimate.savingsCents),
          })}
          className="flex items-center gap-5 rounded-[16px] bg-[#0F172A] px-5 py-3.5"
        >
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#94A3B8]">{totalLabel}</div>
            <div className="font-heading text-[24px] font-bold text-white">
              {formatCents(estimate.totalCents)}
              <span className="text-[12.5px] text-[#94A3B8]">{per}</span>
            </div>
          </div>
          <div className="border-l border-white/15 pl-5">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-emerald-300">{t("savingsLabel")}</div>
            <div className="font-heading text-[17px] font-bold text-emerald-400">
              {formatCents(estimate.savingsCents)}
              {per}
            </div>
          </div>
        </div>
      </div>
      <p className="mt-3 text-[11.5px] text-[#94A3B8]">
        {t("previewNote")} <span className="font-mono">{policy.version}</span>
      </p>
    </div>
  );
}
