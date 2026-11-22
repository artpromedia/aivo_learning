import * as React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { FrameMode, FrameProps } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { StageLayoutContext } from "./StageLayoutContext";
import { C, FONT, RADIUS } from "@mobile/theme";

export function LearnerStageFrame({ slots, preferences, onEvent, minimumTarget = 0 }: FrameProps<React.ReactNode> & { minimumTarget?: number }) {
  const { width, height, fontScale } = useWindowDimensions();
  const setStageOnly = React.useContext(StageLayoutContext);
  const [promptExpanded, setPromptExpanded] = React.useState(false);
  React.useEffect(() => { setStageOnly(true); return () => setStageOnly(false); }, [setStageOnly]);
  const insets = React.useContext(SafeAreaInsetsContext);
  const mode: FrameMode = fontScale >= 2 || height < 400 ? "reflow"
    : width >= T.geometry.wide && height >= T.geometry.tall ? "landscape" : "stacked";
  const palette = T.themes[preferences.theme];
  React.useEffect(() => { onEvent({ type: "LOCAL_LAYOUT_CHANGED", mode }); }, [mode, onEvent]);
  const inset = mode === "landscape" ? T.geometry.inset : T.geometry.compactInset;
  const panel = { backgroundColor: palette.card, borderColor: preferences.theme === "high-contrast" ? palette.border : C.divider, borderWidth: 1, borderRadius: RADIUS.card, padding: T.geometry.gap };
  const promptStyle = { fontFamily: FONT.heading, color: palette.ink, fontSize: preferences.band === "early" ? T.type.earlyPrompt : T.type.prompt, lineHeight: preferences.band === "early" ? T.type.earlyPromptLine : T.type.promptLine, textAlign: "center" as const };
  const promptTrigger = (
    <Pressable testID="learner-stage-heading-trigger" accessibilityRole="button" accessibilityState={{ expanded: promptExpanded }} onPress={() => setPromptExpanded((value) => !value)} style={{ flex: mode === "landscape" ? 0 : 1, maxWidth: mode === "landscape" ? "58%" : "100%", minWidth: Math.max(T.geometry.target, minimumTarget), minHeight: Math.max(T.geometry.target, minimumTarget), justifyContent: "center", alignItems: "center", paddingHorizontal: T.geometry.gap }}>
      <Text numberOfLines={mode === "landscape" ? 1 : 2} style={promptStyle}>{slots.prompt}</Text>
    </Pressable>
  );
  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, minHeight: 0 }}>
    <View testID="learner-stage-frame"
    style={{ flex: 1, minHeight: 0, backgroundColor: palette.background, padding: inset,
      paddingTop: Math.max(inset, insets?.top ?? 0), paddingBottom: Math.max(inset, insets?.bottom ?? 0),
      paddingLeft: Math.max(inset, insets?.left ?? 0), paddingRight: Math.max(inset, insets?.right ?? 0),
      gap: T.geometry.gap, direction: preferences.dir }}>
    {mode === "landscape" ? (
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: T.geometry.header, backgroundColor: palette.card, borderRadius: RADIUS.card, gap: T.geometry.gap }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: T.geometry.gap }}>{slots.exit}{slots.promptAudio}</View>
        {promptTrigger}
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>{slots.progress}</View>
      </View>
    ) : (
      <View style={{ backgroundColor: palette.card, borderRadius: RADIUS.card, paddingBottom: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: T.geometry.header, gap: T.geometry.gap }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: T.geometry.gap }}>{slots.exit}{slots.promptAudio}</View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end" }}>{slots.progress}</View>
        </View>
        <View testID="learner-stage-phone-heading-row" style={{ width: "100%", alignItems: "center", justifyContent: "center" }}>
          {promptTrigger}
        </View>
      </View>
    )}
    {promptExpanded && <ScrollView style={{ flexGrow: 0, maxHeight: "30%", backgroundColor: palette.card }}>{slots.prompt}</ScrollView>}
    <View style={{ flex: 1, minHeight: 0, flexDirection: mode === "landscape" ? "row" : "column", gap: T.geometry.gap }}>
      <ScrollView testID="learner-stage-workspace" keyboardShouldPersistTaps="handled" style={{ ...panel, flex: mode === "landscape" && slots.coach ? T.geometry.workspacePercent : 1 }}>{slots.workspace}</ScrollView>
      {slots.coach != null && <ScrollView style={{ ...panel, flex: mode === "landscape" ? T.geometry.coachPercent : 1 }}>{slots.coach}</ScrollView>}
    </View>
    <ScrollView testID="learner-stage-actions" style={{ flexGrow: 0, maxHeight: "35%", minHeight: T.geometry.actions, backgroundColor: palette.card }}
      contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap }} keyboardShouldPersistTaps="handled">{slots.actions}</ScrollView>
    </View>
  </KeyboardAvoidingView>;
}
