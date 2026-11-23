import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";

/**
 * One-time ask for an existing child (web LearnerDetailsCard parity): add a
 * date of birth and/or confirm the grade from the contract flags
 * `needsDateOfBirth` / `needsGradeConfirmation`. Never blocks lessons; a
 * successful edit clears the flags server-side, "Not now" hides it until the
 * app restarts.
 */
export function LearnerDetailsCardNative({ learnerId, name, onOpen }: { learnerId: string; name: string; onOpen: () => void }) {
  const t = useTranslations("parent.home.learnerDetails");
  const ctx = useData(() => api.getParentOnboardingContext(), [learnerId], undefined);
  const [dismissed, setDismissed] = React.useState(false);
  const row = ctx.status === "success" ? ctx.data?.learners?.find((l) => l.id === learnerId) : undefined;
  if (dismissed || !row || (!row.needsDateOfBirth && !row.needsGradeConfirmation)) return null;
  const dob = !!row.needsDateOfBirth;
  return (
    <View style={s.card} testID="learner-details-card">
      <Text style={s.title} accessibilityRole="header">{dob ? t("dobTitle", { name }) : t("gradeTitle", { name })}</Text>
      <Text style={s.body}>{dob ? t("dobBody") : t("gradeBody", { name })}</Text>
      <View style={s.row}>
        <Pressable onPress={onOpen} accessibilityRole="button" style={s.cta} testID="learner-details-open">
          <Text style={s.ctaText}>{dob ? t("dobCta") : t("gradeCta")}</Text>
        </Pressable>
        <Pressable onPress={() => setDismissed(true)} accessibilityRole="button" style={s.later} testID="learner-details-later">
          <Text style={s.laterText}>{t("later")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, padding: SPACE.md, marginTop: SPACE.sm },
  title: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  body: { fontFamily: FONT.adultRegular, fontSize: 13, color: C.muted, marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.md, marginTop: SPACE.sm },
  cta: { minHeight: TARGET.min, justifyContent: "center", paddingHorizontal: 16, borderRadius: RADIUS.md, backgroundColor: C.actionBg },
  ctaText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.actionFg },
  later: { minHeight: TARGET.min, justifyContent: "center" },
  laterText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.muted },
});
