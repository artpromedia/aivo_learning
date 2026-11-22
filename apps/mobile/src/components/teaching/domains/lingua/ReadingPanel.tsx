import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT } from "@mobile/theme";
import type { LinguaState } from "./types";

export function ReadingPanel({ reading, large }: { reading: NonNullable<LinguaState["display"]["reading"]>; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const [glosses, setGlosses] = React.useState(false);
  const [selected, setSelected] = React.useState(reading.selectedEvidence);
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-reading">
    <Text style={body}>{t("originalText")}</Text><Text style={body} accessibilityLanguage="es">{reading.title}</Text>
    {reading.spans.map(span => <Pressable key={span.number} style={s.button} accessibilityRole="button" accessibilityLabel={span.label + ". " + span.text} accessibilityState={{ selected: selected.includes(span.number) }} onPress={() => setSelected(current => current.includes(span.number) ? current.filter(n => n !== span.number) : [...current, span.number])} testID={`lingua-span-${span.number}`}>
      <Text style={body}>{span.label}</Text><Text style={body} accessibilityLanguage="es">{span.text}</Text>
    </Pressable>)}
    {reading.glosses.length > 0 && <Pressable style={s.button} accessibilityRole="button" accessibilityLabel={t(glosses ? "hideGlosses" : "showGlosses")} accessibilityState={{ expanded: glosses }} onPress={() => setGlosses(!glosses)}><Text style={body}>{t(glosses ? "hideGlosses" : "showGlosses")}</Text></Pressable>}
    {glosses && <View testID="lingua-glosses"><Text style={body}>{t("glosses")}</Text>{reading.glosses.map(g => <View key={g.word}><Text style={body} accessibilityLanguage="es">{g.word}</Text><Text style={body}>{g.gloss}</Text></View>)}</View>}
    <Text style={body}>{t("structureMap")}</Text>{reading.structure.map((part, i) => <Text style={body} key={i}>{part.label}: {part.spans}</Text>)}
    <Text style={body} testID="lingua-selected-evidence">{t("selectedEvidence")}: {reading.spans.filter(span => selected.includes(span.number)).map(span => span.label).join(", ")}</Text>
    <Text style={body}>{reading.claim}</Text><Text style={body}>{reading.support}</Text>
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 }, button: { minHeight: 48, minWidth: 0, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: 8 } });
