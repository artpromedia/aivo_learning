"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { formatCents, ordinalFor } from "@/lib/billing/householdEstimator";

/**
 * First-purchase order summary + household ladder teaser (design 02).
 *
 * The discount row is ALWAYS rendered — "Additional learner discount —
 * 1st paid learner" at $0 for the first paid learner, never hidden — and
 * every amount comes from the SERVER price preview for this exact learner
 * (a parent whose household already has paid learners honestly sees their
 * real position and discount here). The ladder chips render from the served
 * discount policy; no percentage is embedded in this component. There is no
 * learner-quantity stepper anywhere: a subscription is always created for
 * one named learner.
 */
export function FirstPurchaseOrderSummary({
  learnerId,
  learnerName,
  planId,
  planName,
}: {
  learnerId: string;
  learnerName: string;
  planId: "pro" | "premium";
  planName: string;
}) {
  const t = useTranslations("onboarding.plan");
  const locale = useLocale();
  const catalog = useResult(() => api.getHouseholdBillingCatalog(), []);
  const preview = useResult(
    () =>
      learnerId
        ? // estimateOnly: same server-computed numbers, but browsing plans
          // never persists snapshot rows or emits preview audit events.
          api.getLearnerPricePreview(learnerId, { planId, billingInterval: "monthly", estimateOnly: true })
        : Promise.resolve({ status: "error" as const, error: { code: "NO_LEARNER", message: "" } }),
    [learnerId, planId],
  );

  const q = preview.status === "success" ? preview.data : undefined;
  const tiers = catalog.status === "success" ? (catalog.data?.policy?.tiers ?? []) : [];
  const name = learnerName || t("summaryYourLearner");

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="rounded-[14px] border border-default bg-white px-4 py-3.5">
        <div className="mb-2 font-heading text-[14px] font-bold text-ink">{t("summaryTitle")}</div>
        <dl className="flex flex-col gap-1.5 text-[13px] text-muted-strong">
          <div className="flex items-baseline justify-between">
            <dt>{t("summaryPlanLine", { name, plan: planName })}</dt>
            <dd className="font-bold">{q ? formatCents(q.listAmountCents) : "—"}</dd>
          </div>
          {/* The discount row renders in every state — never hidden. */}
          <div className="flex items-baseline justify-between text-muted">
            <dt>{t("summaryDiscountLabel")}</dt>
            <dd className={q && q.discountAmountCents > 0 ? "font-extrabold text-emerald-600" : undefined}>
              {q
                ? q.discountAmountCents > 0
                  ? `−${formatCents(q.discountAmountCents)} (${q.discountPercent}%)`
                  : t("summaryFirstPaidNote", { position: ordinalFor(locale, q.paidLearnerPosition) })
                : t("summaryDiscountAuto")}
            </dd>
          </div>
          {q && (
            <div className="flex items-baseline justify-between border-t border-subtle pt-1.5">
              <dt className="font-extrabold text-ink">{t("summaryTotalLabel")}</dt>
              <dd className="font-heading text-[18px] font-bold text-ink">
                {formatCents(q.projectedHouseholdTotalCents)}
                <span className="text-[11px] font-semibold text-muted-faint">/mo</span>
              </dd>
            </div>
          )}
        </dl>
      </div>

      {tiers.length > 0 && (
        <div className="rounded-[14px] border border-emerald-100 bg-emerald-50 px-4 py-3.5">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-emerald-600">
            {t("summaryDiscountLabel")}
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-strong">
            {t("ladderBody", { name })}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tiers
              .filter((tier) => tier.percentageOff > 0)
              .map((tier) => (
                <span
                  key={tier.paidLearnerPositionFrom}
                  className="rounded-pill border border-emerald-100 bg-white px-2.5 py-1 text-[11.5px] font-bold text-emerald-600"
                >
                  {ordinalFor(locale, tier.paidLearnerPositionFrom)}
                  {tier.paidLearnerPositionTo == null ? "+" : ""} −{tier.percentageOff}%
                </span>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
