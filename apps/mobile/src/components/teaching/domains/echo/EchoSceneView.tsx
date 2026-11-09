import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { aacMessage, type AacState } from "../../../../../../../packages/lesson-shell/src/teaching/domains/echo-engine";

export function EchoSceneView({ state, onPick, large }: { state: AacState; onPick?: (id: string) => void; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.echo");
  return <View style={s.board} testID="echo-scene" accessibilityLabel={t("board")}>
    <Text style={[s.text, large && s.large]}>{state.situation}</Text>
    <View style={s.grid}>{state.cells.map(cell => onPick ? <Pressable key={cell.id} style={s.cell} accessibilityRole="button" accessibilityLabel={cell.word} onPress={() => onPick(cell.id)}><Text style={[s.text, large && s.large]}>{cell.word}</Text></Pressable> : <View key={cell.id} style={s.cell}><Text style={[s.text, large && s.large]}>{cell.word}</Text></View>)}</View>
    <Text style={[s.text, large && s.large]} accessibilityLiveRegion="polite">{t("message")}: {aacMessage(state) || t("empty")}</Text>
  </View>;
}
const s = StyleSheet.create({
  board: { padding: 12, gap: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  text: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, cell: { minHeight: 48, minWidth: 64, flexGrow: 1, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
});
