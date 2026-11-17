import * as React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { FrameMode, FrameProps } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { StageLayoutContext } from "./StageLayoutContext";

export function LearnerStageFrame({ slots, preferences, onEvent }: FrameProps<React.ReactNode>) {
  const { width, height, fontScale } = useWindowDimensions();
  const setStageOnly = React.useContext(StageLayoutContext);
  React.useEffect(() => { setStageOnly(true); return () => setStageOnly(false); }, [setStageOnly]);
  const insets = React.useContext(SafeAreaInsetsContext);
  const mode: FrameMode = fontScale >= 2 || height < 400 ? "reflow"
    : width >= T.geometry.wide && height >= T.geometry.tall ? "landscape" : "stacked";
  const palette = T.themes[preferences.theme];
  React.useEffect(() => { onEvent({ type: "LOCAL_LAYOUT_CHANGED", mode }); }, [mode, onEvent]);
  const inset = mode === "landscape" ? T.geometry.inset : T.geometry.compactInset;
  const panel = { backgroundColor: palette.card, borderColor: palette.border, borderWidth: 1, padding: T.geometry.gap };
  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, minHeight: 0 }}>
    <View testID="learner-stage-frame"
    style={{ flex: 1, minHeight: 0, backgroundColor: palette.background, padding: inset,
      paddingTop: Math.max(inset, insets?.top ?? 0), paddingBottom: Math.max(inset, insets?.bottom ?? 0),
      paddingLeft: Math.max(inset, insets?.left ?? 0), paddingRight: Math.max(inset, insets?.right ?? 0),
      gap: T.geometry.gap, direction: preferences.dir }}>
    <View style={{ flexDirection: "row", minHeight: T.geometry.header, maxHeight: "30%", backgroundColor: palette.card, gap: T.geometry.gap }}>
      {slots.exit}
      <ScrollView style={{ flex: 1 }} accessibilityRole="header">{slots.prompt}</ScrollView>
    </View>
    <View style={{ flex: 1, minHeight: 0, flexDirection: mode === "landscape" ? "row" : "column", gap: T.geometry.gap }}>
      <ScrollView testID="learner-stage-workspace" keyboardShouldPersistTaps="handled" style={{ ...panel, flex: mode === "landscape" && slots.coach ? T.geometry.workspacePercent : 1 }}>{slots.workspace}</ScrollView>
      {slots.coach != null && <ScrollView style={{ ...panel, flex: mode === "landscape" ? T.geometry.coachPercent : 1 }}>{slots.coach}</ScrollView>}
    </View>
    <ScrollView testID="learner-stage-actions" style={{ flexGrow: 0, maxHeight: "35%", minHeight: T.geometry.actions, backgroundColor: palette.card }}
      contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap }} keyboardShouldPersistTaps="handled">{slots.actions}</ScrollView>
    </View>
  </KeyboardAvoidingView>;
}
