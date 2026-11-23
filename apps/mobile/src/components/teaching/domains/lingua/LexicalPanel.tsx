import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { LinguaState } from "./types";

export function LexicalPanel({ lexical, large }: { lexical: NonNullable<LinguaState["display"]["lexical"]>; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-lexical">
    <Text style={body}>{lexical.medium}</Text>
    <Text style={body} accessibilityLanguage="es" testID="lingua-lexical-word">{lexical.word}</Text>
    <Text style={body} accessibilityLanguage="es" testID="lingua-lexical-context">{lexical.context}</Text>
    {lexical.referents.map((r, i) => <View key={i} style={s.card} testID={`lingua-referent-${i}`}>
      <Text style={body} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{r.glyph}</Text>
      <Text style={body}>{r.meaning}</Text><Text style={body}>{r.description}</Text>
      <Text style={body}>{r.category}</Text>{!!r.quantity && <Text style={body}>{r.quantity}</Text>}
    </View>)}
    {lexical.family.length > 0 && <View style={s.root} testID="lingua-lexical-family">{lexical.family.map((f, i) => <View key={i} style={s.root}>
      <Text style={body} accessibilityLanguage="es">{f.word}</Text><Text style={body}>{f.meaning}</Text>
    </View>)}</View>}
    <Text style={body}>{t("evidence")}</Text>
    {lexical.evidence.map((e, i) => <View key={i} style={s.root}>
      <Text style={body} accessibilityLanguage={e.language}>{e.span}</Text><Text style={body}>{e.explanation}</Text>
    </View>)}
    {lexical.selected && <View style={s.card} testID="lingua-lexical-selected">
      <Text style={body}>{lexical.selected.meaning}</Text><Text style={body}>{lexical.selected.description}</Text>
      {lexical.selected.evidence.map((e, i) => <Text key={i} style={body}>{e}</Text>)}
    </View>}
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12 }, card: { minWidth: 0, gap: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 } });
