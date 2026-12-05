import * as React from "react";
import { Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, RADIUS, TARGET } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations } from "@mobile/i18n";
import { minTarget } from "@mobile/lib/minTarget";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { DirArrow } from "@mobile/components/DirArrow";

/**
 * "← Home" back affordance used by the learner sub-screens. Re-themes per age
 * tier. The default label resolves through the catalog (mobile.nav.home, the
 * same key the tab bar renders) instead of a hardcoded English default prop:
 * the copy audit cannot see default prop values, so this blind spot is closed
 * by never carrying copy there at all (D9).
 */
export function BackToHome({ label }: { label?: string }) {
  const { setScreen } = useApp();
  const { theme, a11y } = useLearnerProfile();
  const t = useTranslations("mobile.nav");
  const resolvedLabel = label ?? t("home");
  const targetHeight = minTarget(a11y);
  return (
    <ScanTarget onActivate={() => setScreen("home")} label={resolvedLabel} radius={RADIUS.pill}>
      <Pressable
        onPress={() => setScreen("home")}
        accessibilityRole="button"
        accessibilityLabel={resolvedLabel}
        style={[
          s.back,
          { backgroundColor: theme.card, borderColor: theme.cardBorder, minHeight: targetHeight },
        ]}
      >
        <Text style={[s.text, { color: theme.accentInk }]}><DirArrow dir="back" />{"  "}{resolvedLabel}</Text>
      </Pressable>
    </ScanTarget>
  );
}

const s = StyleSheet.create({
  back: { alignSelf: "flex-start", justifyContent: "center", minHeight: TARGET.min, backgroundColor: C.card, borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 8, marginBottom: 14 },
  text: { color: C.primary, fontWeight: "800", fontSize: 13.5 },
});
