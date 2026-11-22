"use client";
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { FAMILY_TRIAL } from "@aivo/billing-entitlements";
import type { TrialPlan } from "@/lib/api/familyTrial";
import { useFamilyTrial } from "@/lib/api/useFamilyTrial";

function formatLocalDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function FamilyTrialButton({
  learnerId,
  planId,
  onContinue,
  canManagePlan = true,
  hasSeparateCoverage = false,
  serviceUnavailable = false,
}: {
  learnerId: string;
  planId: TrialPlan;
  onContinue: () => void;
  canManagePlan?: boolean;
  hasSeparateCoverage?: boolean;
  serviceUnavailable?: boolean;
}) {
  const t = useTranslations("billing.familyTrial");
  const locale = useLocale();
  const { start, busy, receipt, errorCode } = useFamilyTrial(learnerId, planId);
  const name = planId === "pro" ? "Pro" : "Premium";
  const days = FAMILY_TRIAL.durationDays;

  if (!canManagePlan) {
    return (
      <div className="my-3 rounded-xl border border-default bg-surface/60 px-4 py-3 text-sm text-muted">
        <p role="status">{t("coParentNotice")}</p>
      </div>
    );
  }

  if (hasSeparateCoverage) {
    return (
      <div className="my-3 rounded-xl border border-default bg-surface/60 px-4 py-3 text-sm text-muted">
        <p role="status">{t("separateCoverageNotice")}</p>
      </div>
    );
  }

  const localizedError =
    errorCode === "trial_used" || errorCode === "ineligible"
      ? t("trialUsedError")
      : errorCode === "owner_required"
        ? t("ownerRequiredError")
        : errorCode === "unavailable" || serviceUnavailable
          ? t("unavailableError")
          : "";

  const endsAtLabel = receipt ? formatLocalDateTime(receipt.endsAt, locale) : "";

  return (
    <div className="my-3 space-y-2 text-sm text-ink">
      <p role="status">
        {receipt
          ? t("confirmed", { plan: name, endsAt: endsAtLabel })
          : t("summary", { days })}
      </p>
      <button
        type="button"
        disabled={busy || !learnerId || (serviceUnavailable && !receipt)}
        className="min-h-11 rounded-pill bg-primary px-5 font-bold text-white disabled:opacity-60"
        onClick={receipt ? onContinue : start}
      >
        {receipt ? t("continue") : busy ? t("starting") : t("cta", { plan: name, days })}
      </button>
      {localizedError && <p role="alert" className="text-sm font-semibold text-red-700">{localizedError}</p>}
    </div>
  );
}
