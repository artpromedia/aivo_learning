"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SignupPlanView } from "@/lib/api/signupPlan";

/** "$39.99" from catalog cents — never a hardcoded literal. */
export function formatMonthlyPrice(amountCents: number | null): string {
  return `$${((amountCents ?? 0) / 100).toFixed(2)}`;
}

/**
 * One selectable plan card in the onboarding "Choose your plan" step.
 * Everything shown (price, trial, learner limit, minutes, tutors) comes from
 * the SignupPlanView (live GET /api/billing/plans or the canonical
 * @aivo/billing-entitlements PLAN_CATALOG fallback) — no hardcoded prices.
 */
export function PlanCard({
  plan,
  selected,
  carried,
  disabled = false,
  priceUnavailable = false,
  onSelect,
}: {
  plan: SignupPlanView;
  selected: boolean;
  /** True when this plan was chosen on /signup — shows the "Chosen at signup" hint. */
  carried: boolean;
  disabled?: boolean;
  priceUnavailable?: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations("onboarding.plan");
  const isFree = plan.id === "free";
  const paidTrial = plan.trialDays > 0;

  const bullets: string[] = [];
  // learnerLimit is null for every consumer plan: pricing is strictly per
  // learner (one subscription ↔ one learner) and a parent may add any number
  // of learners — never render null as a "0 learners" cap.
  bullets.push(
    plan.learnerLimit == null
      ? isFree
        ? t("learnerUncappedFree")
        : t("learnerPerLearnerPaid")
      : plan.learnerLimit === 1
        ? t("learnerLimitOne")
        : t("learnerLimitUpTo", { count: plan.learnerLimit }),
  );
  if (plan.id === "free") bullets.push(t("freeTutors"));
  else if (plan.id === "pro") bullets.push(t("proSubjects"));
  else bullets.push(t("premiumSubjects"));
  bullets.push(
    plan.weeklyInstructionMinutes != null
      ? t("weeklyMinutes", { minutes: plan.weeklyInstructionMinutes })
      : t("unlimitedTime"),
  );

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "relative flex w-full flex-col rounded-2xl border-[1.5px] bg-white p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        selected ? "border-primary bg-primary/5 shadow-[0_10px_30px_-12px_rgb(var(--brand-600-rgb)/0.35)]" : "border-default hover:border-primary-light",
        disabled && "cursor-not-allowed opacity-60 hover:border-default",
      )}
    >
      {carried && (
        <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-pill bg-gradient-primary px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-white">
          <Sparkles className="size-3" aria-hidden />
          {t("fromSignup")}
        </span>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-heading text-[17px] font-bold text-ink">{plan.name}</span>
        <span
          className={cn(
            "grid size-[22px] shrink-0 place-items-center rounded-full border-2",
            selected ? "border-primary bg-primary text-white" : "border-[#E0DAEE] bg-white",
          )}
          aria-hidden
        >
          {selected && <Check className="size-3" strokeWidth={3.5} />}
        </span>
      </div>
      <div className="mt-1">
        {isFree ? (
          <>
            <span className="font-heading text-[26px] font-bold leading-none text-ink">$0</span>
            <span className="ml-1.5 text-[12.5px] font-bold text-muted">{t("freeForever")}</span>
          </>
        ) : priceUnavailable ? null : (
          <>
            <span className="font-heading text-[26px] font-bold leading-none text-ink">
              {formatMonthlyPrice(plan.amountCents)}
            </span>
            <span className="text-[13px] font-semibold text-muted">{t("perLearnerMonth")}</span>
          </>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {paidTrial && (
          <span className="rounded-pill bg-teal-50 px-2.5 py-0.5 text-[11.5px] font-extrabold text-teal-700">
            {t("trialBadge")}
          </span>
        )}
        <span
          className={cn(
            "rounded-pill px-2.5 py-0.5 text-[11.5px] font-extrabold",
            paidTrial && plan.requiresPaymentMethodForTrial ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700",
          )}
        >
          {paidTrial && plan.requiresPaymentMethodForTrial ? t("cardRequiredNote") : t("noCardNote")}
        </span>
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {bullets.map((b) => (
          <li key={b} className="flex items-start gap-2 text-[13px] leading-snug text-muted-strong">
            <Check className="mt-0.5 size-[15px] shrink-0 text-emerald-500" strokeWidth={2.6} aria-hidden />
            {b}
          </li>
        ))}
      </ul>
    </button>
  );
}
