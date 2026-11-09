import * as React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { LinguaState } from "./types";

export function LinguaSceneView({ state, large }: { state: LinguaState; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-scene" accessibilityLabel={t("transcript")}>
    <Text style={body}>{t("transcript")}</Text>
    {state.lines.map((line, index) => <View key={index} style={s.line}>
      <Text style={body}>{t("speaker")}: {line.speaker}</Text>
      <Text style={body}>{t("target")}</Text><Text style={body} accessibilityLanguage="es">{line.text}</Text>
      <Text style={body}>{t("support")}: {line.purpose}</Text>
    </View>)}
    <Text style={body}>{state.display.register}</Text><Text style={body}>{state.display.message}</Text>
    <Text style={body}>{t("evidence")}: {state.display.evidence}</Text>
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 }, line: { minWidth: 0, gap: 4 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 } });
