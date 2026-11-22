import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT } from "@mobile/theme";
import { MobileButton } from "@mobile/components/mobile-foundation";
import { useTranslations } from "@mobile/i18n";

/**
 * Pre-sheet proration interstitial (design F6, board 1e/1g).
 *
 * A store-origin subscription is changed on its OWN rail, and the user is
 * told the billing mechanics BEFORE the store sheet opens — one sentence
 * naming the mode and date:
 *   Play upgrade   → "{newPlan} starts now — Google Play credits your unused
 *                     {oldPlan} time." (CHARGE_PRORATED_PRICE)
 *   Play downgrade → "{newPlan} starts at your next renewal, {date}."
 *                     (DEFERRED)
 *   Apple          → Apple's fixed timing (upgrade now, downgrade at
 *                     renewal) — the App Store sheet decides, we state it.
 * Confirm opens the store sheet; Cancel returns to the plan list.
 */
export function ProrationExplainer({
  origin,
  mode,
  newPlanName,
  oldPlanName,
  renewalDate,
  busy,
  onConfirm,
  onCancel,
}: {
  origin: "google" | "apple";
  mode: "upgrade" | "downgrade";
  newPlanName: string;
  oldPlanName: string;
  /** Pre-formatted current-period-end date, or null when unknown. */
  renewalDate: string | null;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("mobile.components.proration");
  const line =
    origin === "apple"
      ? mode === "upgrade"
        ? t("appleUpgrade", { newPlan: newPlanName })
        : renewalDate
          ? t("appleDowngrade", { newPlan: newPlanName, date: renewalDate })
          : t("appleDowngradeNoDate", { newPlan: newPlanName })
      : mode === "upgrade"
        ? t("googleUpgrade", { newPlan: newPlanName, oldPlan: oldPlanName })
        : renewalDate
          ? t("googleDowngrade", { newPlan: newPlanName, date: renewalDate })
          : t("googleDowngradeNoDate", { newPlan: newPlanName });

  return (
    <View style={s.card} accessibilityLiveRegion="polite" testID="proration-explainer">
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.line}>{line}</Text>
      <View style={{ marginTop: 14, gap: 10 }}>
        <MobileButton
          label={busy ? t("opening") : origin === "apple" ? t("confirmApple") : t("confirmGoogle")}
          onPress={onConfirm}
          disabled={busy}
          loading={busy}
        />
        <MobileButton variant="outline" label={t("cancel")} onPress={onCancel} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 16, marginTop: 14 },
  title: { fontFamily: FONT.headingMd, fontSize: 16, color: C.ink },
  line: { fontFamily: FONT.adultRegular, fontSize: 14, color: C.ink2, marginTop: 6, lineHeight: 19 },
});
