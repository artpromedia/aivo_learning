import * as React from "react";
import { View } from "react-native";
import { Text } from "./ApprovedType";
import { resolveLearnerOutcome, type LearnerOutcomeInput } from "@/lib/lesson-shell/learnerOutcome";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

export function LessonPhaseStripNative({ step, answer, lessonGoal, register, bridgeShown = false }: Pick<LearnerOutcomeInput, "step" | "answer" | "lessonGoal" | "register"> & { bridgeShown?: boolean }) {
  const t = useTranslations("learnerOutcome");
  const outcome = resolveLearnerOutcome({ step, answer, lessonGoal, register });
  const bridge = outcome.kind === "bridge" && !bridgeShown && typeof outcome.learner.values.goal === "string";
  const evidence = answer?.validity === "unscored" ? null : outcome.adult.evidence === "independent" && outcome.adult.countsTowardMastery ? "independent" : outcome.adult.evidence === "supported" || outcome.adult.evidence === "guided" ? "supported" : outcome.adult.evidence === "access_barrier" ? "access_barrier" : null;
  if (!step?.purpose && !bridge && !evidence) return null;
  return <View testID="lesson-phase-strip-native" accessibilityLabel={t("phaseLabel")} accessibilityLiveRegion="polite" style={{ backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: RADIUS.md, padding: 12, gap: 6 }}>
    {step?.purpose && <Text accessibilityRole="header" style={{ color: C.ink, fontFamily: FONT.bodyBold }}>{t(`phase.${step.purpose}`)}</Text>}
    {bridge && <Text style={{ color: C.ink }}>{t("bridgeLine", outcome.learner.values)}</Text>}
    {evidence && <Text testID="lesson-evidence-line-native" style={{ color: C.ink }}>{t(`evidence.${evidence}`)}</Text>}
  </View>;
}
