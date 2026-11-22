import * as React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Text } from "../ApprovedType";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { FrameMode, FrameProps } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { StageLayoutContext } from "./StageLayoutContext";
import { useTranslations } from "@mobile/i18n";

export function LearnerStageFrame({ slots, preferences, onEvent, minimumTarget = 0 }: FrameProps<React.ReactNode> & { minimumTarget?: number }) {
  const t = useTranslations("common.actions");
  const { width, height, fontScale } = useWindowDimensions();
  const setStageOnly = React.useContext(StageLayoutContext);
  const scrollRef = React.useRef<ScrollView>(null);
  const [coachY, setCoachY] = React.useState(0);
  React.useEffect(() => { setStageOnly(true); return () => setStageOnly(false); }, [setStageOnly]);
  const insets = React.useContext(SafeAreaInsetsContext);
  const mode: FrameMode = fontScale >= 2 || height < 400 ? "reflow"
    : width >= T.geometry.wide && height >= T.geometry.tall ? "landscape" : "stacked";
  const palette = T.themes[preferences.theme];
  React.useEffect(() => { onEvent({ type: "LOCAL_LAYOUT_CHANGED", mode }); }, [mode, onEvent]);
  const inset = mode === "landscape" ? T.geometry.inset : T.geometry.compactInset;
  const highContrast = preferences.theme === "high-contrast";
  const workspaceCard = {
    backgroundColor: palette.card,
    borderColor: highContrast ? palette.border : palette.line,
    borderWidth: highContrast ? 2 : 1,
    borderRadius: 22,
    padding: inset,
  };
  const coachCard = {
    backgroundColor: palette.coach,
    borderColor: highContrast ? palette.border : palette.coachBorder,
    borderWidth: highContrast ? 2 : 1,
    borderRadius: 22,
    padding: inset,
  };
  const targetMin = Math.max(T.geometry.target, minimumTarget);
  const promptBlock = (
    <View testID="learner-stage-prompt" style={{ gap: 6 }}>
      {slots.breadcrumb != null && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{slots.breadcrumb}</View>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 200 }}>
          {typeof slots.prompt === "string" ? (
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: "Manrope_700Bold",
                fontSize: preferences.band === "early" ? T.type.earlyPrompt : T.type.prompt,
                lineHeight: preferences.band === "early" ? T.type.earlyPromptLine : T.type.promptLine,
                color: palette.ink,
              }}
            >
              {slots.prompt}
            </Text>
          ) : (
            slots.prompt
          )}
        </View>
        {mode !== "landscape" && slots.coach != null && (
          <Pressable
            testID="stage-jump-help"
            accessibilityRole="button"
            accessibilityLabel={t("getHelp")}
            onPress={() => {
              if (coachY > 0) {
                scrollRef.current?.scrollTo({ y: coachY, animated: !preferences.reducedMotion && !preferences.quiet });
              } else {
                onEvent({ type: "HELP_REQUESTED", actionId: "stage-jump-help" });
              }
            }}
            style={{
              minHeight: targetMin,
              minWidth: targetMin,
              paddingHorizontal: 16,
              borderRadius: 999,
              borderWidth: 1.5,
              borderColor: highContrast ? palette.border : palette.coachBorder,
              backgroundColor: palette.coach,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontFamily: "DMSans_700Bold", fontSize: 15, color: palette.accentDeep }}>{t("getHelp")}</Text>
          </Pressable>
        )}
      </View>
      {slots.instruction != null && <View>{slots.instruction}</View>}
    </View>
  );

  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, minHeight: 0 }}>
    <View testID="learner-stage-frame"
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: palette.background,
        paddingTop: Math.max(8, insets?.top ?? 0),
        paddingBottom: Math.max(8, insets?.bottom ?? 0),
        paddingLeft: Math.max(0, insets?.left ?? 0),
        paddingRight: Math.max(0, insets?.right ?? 0),
        direction: preferences.dir,
      }}>
      <View
        style={{
          paddingHorizontal: inset,
          paddingVertical: 10,
          borderBottomWidth: highContrast ? 2 : 1,
          borderBottomColor: highContrast ? palette.border : palette.line,
          backgroundColor: palette.background,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: T.geometry.gap, minHeight: T.geometry.header }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{slots.exit}</View>
          {mode === "landscape" && slots.phaseTrack != null && (
            <View style={{ flex: 1, alignItems: "center" }}>{slots.phaseTrack}</View>
          )}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {slots.progress}
            {slots.utilities}
            {slots.promptAudio}
          </View>
        </View>
        {mode !== "landscape" && slots.phaseTrack != null && (
          <View style={{ alignItems: "center", paddingTop: 6, borderTopWidth: 1, borderTopColor: highContrast ? palette.border : palette.line }}>
            {slots.phaseTrack}
          </View>
        )}
      </View>

      {mode === "landscape" ? (
        <View style={{ flex: 1, minHeight: 0, padding: inset, gap: T.geometry.gap }}>
          {promptBlock}
          <View style={{ flex: 1, minHeight: 0, flexDirection: "row", gap: 18 }}>
            <ScrollView testID="learner-stage-workspace" keyboardShouldPersistTaps="handled" style={{ ...workspaceCard, flex: slots.coach ? T.geometry.workspacePercent : 1 }}>{slots.workspace}</ScrollView>
            {slots.coach != null && <ScrollView style={{ ...coachCard, flex: T.geometry.coachPercent }}>{slots.coach}</ScrollView>}
          </View>
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          testID="learner-stage-workspace"
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1, minHeight: 0 }}
          contentContainerStyle={{ padding: inset, gap: 16 }}
        >
          {promptBlock}
          <View style={workspaceCard}>{slots.workspace}</View>
          {slots.coach != null && (
            <View onLayout={(e) => setCoachY(e.nativeEvent.layout.y)} style={coachCard}>
              {slots.coach}
            </View>
          )}
        </ScrollView>
      )}

      <ScrollView
        testID="learner-stage-actions"
        style={{
          flexGrow: 0,
          maxHeight: "35%",
          minHeight: T.geometry.actions,
          backgroundColor: palette.card,
          borderTopWidth: highContrast ? 2 : 1,
          borderTopColor: highContrast ? palette.border : palette.line,
        }}
        contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", paddingHorizontal: inset, paddingVertical: 10, gap: T.geometry.gap }}
        keyboardShouldPersistTaps="handled"
      >
        {slots.actions}
      </ScrollView>
    </View>
  </KeyboardAvoidingView>;
}
