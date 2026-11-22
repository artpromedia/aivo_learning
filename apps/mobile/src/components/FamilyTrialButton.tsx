import * as React from "react";
import { View } from "react-native";
import { FAMILY_TRIAL } from "@aivo/billing-entitlements";
import { useLocale, useTranslations } from "@mobile/i18n";
import { Text } from "./ApprovedType";
import { GradientButton } from "./ui";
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
  const { locale } = useLocale();
  const { start, busy, receipt, errorCode } = useFamilyTrial(learnerId, planId);
  const name = planId === "pro" ? "Pro" : "Premium";
  const days = FAMILY_TRIAL.durationDays;

  if (!canManagePlan) {
    return (
      <View style={{ gap: 8, marginVertical: 12 }}>
        <Text accessibilityLiveRegion="polite">{t("coParentNotice")}</Text>
      </View>
    );
  }

  if (hasSeparateCoverage) {
    return (
      <View style={{ gap: 8, marginVertical: 12 }}>
        <Text accessibilityLiveRegion="polite">{t("separateCoverageNotice")}</Text>
      </View>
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
  const disabled = busy || !learnerId || (serviceUnavailable && !receipt);

  return (
    <View style={{ gap: 8, marginVertical: 12 }}>
      <Text accessibilityLiveRegion="polite">
        {receipt
          ? t("confirmed", { plan: name, endsAt: endsAtLabel })
          : t("summary", { days })}
      </Text>
      <GradientButton
        label={receipt ? t("continue") : busy ? t("starting") : t("cta", { plan: name, days })}
        onPress={disabled ? undefined : receipt ? onContinue : start}
      />
      {localizedError ? <Text accessibilityRole="alert">{localizedError}</Text> : null}
    </View>
  );
}
