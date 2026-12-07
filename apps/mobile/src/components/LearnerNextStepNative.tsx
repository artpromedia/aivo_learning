import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import type { LearnerAction, LearnerOutcome } from "@/lib/lesson-shell/learnerOutcome";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { useReducedMotion } from "@mobile/features/activation-v2/accessibility/a11y";
import { DirArrow } from "@mobile/components/DirArrow";

export function LearnerNextStepNative({ outcome, availableActions, onAction, onReadAloud }: {
  outcome: LearnerOutcome;
  availableActions: readonly LearnerAction[];
  onAction: (action: LearnerAction) => void;
  onReadAloud?: (text: string) => void;
}) {
  const t = useTranslations();
  const reduced = useReducedMotion(false);
  const young = outcome.register === "prek" || outcome.register === "k2";
  const message = t(outcome.learner.messageKey, outcome.learner.values);
  const target = { minHeight: young ? 64 : 48, minWidth: young ? 64 : 48 };
  return <View testID="learner-next-step-native" style={s.card}>
    <Text accessibilityRole="header" accessibilityLabel={message} accessibilityLiveRegion="polite" style={[s.heading, young && { fontSize: 22 }]}>
      {young ? <Text accessible={false}><DirArrow dir="forward" />{" "}</Text> : null}{message}
    </Text>
    {[outcome.learner.primary, outcome.learner.secondary].map((item, index) => item && availableActions.includes(item.action) ? (
      <Pressable key={item.action} accessibilityRole="button" accessibilityLabel={t(item.labelKey)} testID={`learner-action-${item.action}`} onPress={() => onAction(item.action)}
        style={({ pressed }) => [s.button, target, (index > 0 || outcome.register === "g912") && s.quiet, !reduced && pressed && { opacity: 0.8 }]}>
        <Text style={s.label}>{t(item.labelKey)}</Text>
      </Pressable>
    ) : null)}
    {onReadAloud && <Pressable accessibilityRole="button" accessibilityLabel={t("learnerOutcome.hearIt")} style={[s.button, s.quiet, target]} onPress={() => onReadAloud(message)}><Text style={s.label}>{t("learnerOutcome.hearIt")}</Text></Pressable>}
  </View>;
}
const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: RADIUS.md, padding: 16, gap: 12 },
  heading: { color: C.ink, fontFamily: FONT.bodyBold, fontSize: 17 },
  button: { backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: 12, justifyContent: "center", alignItems: "center" },
  quiet: { backgroundColor: C.bg },
  label: { color: C.primaryDeeper, fontFamily: FONT.bodyBold, fontSize: 16 },
});
