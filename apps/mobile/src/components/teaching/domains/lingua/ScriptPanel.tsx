import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { LinguaState } from "./types";

const unitTestId = "lingua-script-unit";

export function ScriptPanel({ script, large }: { script: NonNullable<LinguaState["display"]["script"]>; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-script">
    <Text style={body}>{script.notice}</Text>
    <Text style={body} accessibilityLanguage="es" testID="lingua-script-text">{script.text}</Text>
    {script.samples.map((sample, i) => <View key={i} style={s.card}>
      <Text style={body} accessible accessibilityLabel={sample.word} accessibilityLanguage="es" testID={`lingua-script-word-${i}`}>{sample.parts.map((part, j) => part.highlighted ? <Text key={j} style={s.highlight} accessibilityLanguage="es" testID={unitTestId}>{part.text}</Text> : <Text key={j} accessibilityLanguage="es">{part.text}</Text>)}</Text>
      {sample.syllables.length > 0 && <Text style={body} accessibilityLanguage="es" testID={`lingua-script-syllables-${i}`}>{sample.syllables.join(" · ")}</Text>}
    </View>)}
    <Text style={body} testID="lingua-script-convention">{script.convention}</Text>
    {!!script.transcript && <View style={s.root}><Text style={body}>{t("transcript")}</Text><Text style={body} accessibilityLanguage="es" testID="lingua-script-transcript">{script.transcript}</Text></View>}
    {script.dictionary.length > 0 && <View style={s.root} testID="lingua-script-dictionary">{script.dictionary.map((word, i) => <Text key={i} style={body} accessibilityLanguage="es">{word}</Text>)}</View>}
    {!!script.selected && <Text style={body} accessibilityLanguage="es" testID="lingua-script-selected">{script.selected}</Text>}
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12, direction: "ltr" }, card: { minWidth: 0, gap: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink, writingDirection: "ltr", textAlign: "left" }, large: { fontSize: 22, lineHeight: 32 }, highlight: { fontWeight: "700", textDecorationLine: "underline" } });
