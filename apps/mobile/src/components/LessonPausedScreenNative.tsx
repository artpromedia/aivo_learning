import { View, Pressable } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { ScanTarget } from "./SwitchScan";

export function LessonPausedScreenNative({
  resume,
  onResume,
  onRetry,
  onBack,
}: {
  resume: { sessionId: string; lessonTitle: string } | null;
  onResume: (sessionId: string) => void;
  onRetry: () => void;
  onBack: () => void;
}) {
  const t = useTranslations();
  const button = (label: string, action: () => void, secondary = false) => (
    <ScanTarget onActivate={action} label={label} radius={16}>
      <Pressable
        onPress={action}
        accessibilityRole="button"
        style={{
          minHeight: 48,
          width: "100%",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 16,
          borderWidth: secondary ? 1 : 0,
          borderColor: C.border,
          backgroundColor: secondary ? "transparent" : C.primary,
          paddingHorizontal: 20,
          paddingVertical: 12,
        }}
      >
        <Text style={{ color: secondary ? C.primary : "#FFFFFF", fontFamily: FONT.adultBold }}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );

  return (
    <View testID="lesson-paused-screen" accessibilityRole="alert" style={{ gap: 16, alignItems: "center", padding: 24 }}>
      <Text style={{ color: C.ink, fontFamily: FONT.adultBold, fontSize: 22, textAlign: "center" }}>{t("learner.lesson.servingPaused.title")}</Text>
      <Text style={{ color: C.muted, textAlign: "center" }}>{t("learner.lesson.servingPaused.savedWork")}</Text>
      {resume ? button(t("learner.lesson.servingPaused.resume", { title: resume.lessonTitle }), () => onResume(resume.sessionId)) : null}
      {button(t("common.actions.tryAgain"), onRetry)}
      {button(t("learner.review.backToday"), onBack, true)}
    </View>
  );
}
