import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { GradientButton, OutlineButton } from "@mobile/components/ui";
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
        <GradientButton
          label={busy ? t("opening") : origin === "apple" ? t("confirmApple") : t("confirmGoogle")}
          onPress={busy ? undefined : onConfirm}
          style={busy ? { opacity: 0.55 } : undefined}
        />
        <OutlineButton label={t("cancel")} tint={C.muted} onPress={onCancel} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.card, padding: 16, marginTop: 14, ...shadow(2) },
  title: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15.5, color: C.ink },
  line: { fontSize: 13, color: C.ink2, fontWeight: "600", marginTop: 6, lineHeight: 19 },
});
