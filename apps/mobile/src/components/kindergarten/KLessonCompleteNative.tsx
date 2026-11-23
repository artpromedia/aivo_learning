import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { completionSaveKey, independentCorrectCount, type KDeliveryState, type KOutcome } from "./kModel";
import { kStyles as s } from "./kStyles";

/** K-L9 — lesson done. "Saved" only once the completion receipt is delivered (B11). */
export interface KLessonCompleteNativeProps {
  outcomes: KOutcome[];
  delivery: KDeliveryState | null;
  nextLessonTitle?: string | null;
  onHome: () => void;
  onAgain: () => void;
}

export function KLessonCompleteNative({ outcomes, delivery, nextLessonTitle, onHome, onAgain }: KLessonCompleteNativeProps) {
  const t = useTranslations("learner.kindergarten");
  const save = completionSaveKey(delivery);
  return (
    <View style={s.page} testID="k-lesson-complete">
      <Text style={s.title} accessibilityRole="header">{t("complete.title")}</Text>
      <View style={s.ok}><Text style={s.noteText}>{t("complete.onYourOwn", { count: String(independentCorrectCount(outcomes)) })}</Text></View>
      <View style={s.info} testID={`k-save-${save}`} accessibilityLiveRegion="polite">
        <Text style={s.noteText}>{t(`complete.${save}`)}</Text>
      </View>
      {nextLessonTitle ? (
        <View style={s.card}>
          <Text style={s.h}>{t("complete.next")}</Text>
          <Text style={s.small}>{nextLessonTitle}</Text>
        </View>
      ) : null}
      <Pressable accessibilityRole="button" style={s.cta} onPress={onHome} testID="k-home"><Text style={s.ctaText}>{t("complete.home")}</Text></Pressable>
      <Pressable accessibilityRole="button" style={[s.cta, s.ctaSecondary]} onPress={onAgain}><Text style={s.ctaTextDark}>{t("complete.again")}</Text></Pressable>
    </View>
  );
}
