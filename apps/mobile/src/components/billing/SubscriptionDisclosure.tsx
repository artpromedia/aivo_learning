import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { LegalLinks } from "@mobile/components/LegalLinks";

export interface SubscriptionDisclosureProps {
  /** Store billing rail handling this purchase. */
  store: "apple" | "google";
  /** Display name of the selected plan (e.g. "Pro", "Premium"). */
  planName: string;
  /** Localized store price from StoreKit or Google Play, or null if not yet loaded. */
  storePrice: string | null;
  /** Billing period of the subscription. */
  billingPeriod?: "month" | "year";
  /** Free trial duration in days when a trial applies. */
  trialDays?: number;
  testID?: string;
}

/**
 * Store-compliant auto-renewing subscription disclosure rendered next to every
 * store-rail purchase CTA (Billing and onboarding PlanStep).
 *
 * Covers App Review 3.1.2(c) and Google Play Subscriptions policy: plan name,
 * billing period, localized store price, free-trial length and conversion
 * terms when applicable, auto-renewal + 24-hour cancellation notice, platform
 * account-settings management path, and tappable Terms of Use + Privacy Policy
 * links.
 */
export function SubscriptionDisclosure({
  store,
  planName,
  storePrice,
  billingPeriod = "month",
  trialDays = 0,
  testID = "subscription-disclosure",
}: SubscriptionDisclosureProps) {
  const t = useTranslations("mobile.pages.billing");
  const periodLabel = t(billingPeriod === "year" ? "disclosurePeriodYear" : "disclosurePeriodMonth");

  const summaryLine = storePrice
    ? t("disclosurePlanWithPrice", { plan: planName, price: storePrice, period: periodLabel })
    : t("disclosurePlanLoading", { plan: planName, period: periodLabel });

  const trialLine =
    trialDays > 0
      ? storePrice
        ? t("disclosureTrialWithPrice", { days: trialDays, price: storePrice, period: periodLabel })
        : t("disclosureTrialNoPrice", { days: trialDays, period: periodLabel })
      : null;

  const renewalLine =
    store === "apple" ? t("disclosureAutoRenewApple") : t("disclosureAutoRenewGoogle");

  return (
    <View style={s.box} testID={testID}>
      <Text style={s.summary}>{summaryLine}</Text>
      {trialLine ? <Text style={s.body}>{trialLine}</Text> : null}
      <Text style={s.body}>{renewalLine}</Text>
      <View style={s.links}>
        <LegalLinks align="left" testIDPrefix={`${testID}-legal`} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    marginTop: 12,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.slateBorder,
    gap: 6,
  },
  summary: {
    fontFamily: FONT.bodyBold,
    fontSize: 13,
    lineHeight: 18,
    color: C.slateInk,
  },
  body: {
    fontFamily: FONT.body,
    fontSize: 12.5,
    lineHeight: 18,
    color: C.slateMuted,
  },
  links: {
    marginTop: 2,
  },
});
