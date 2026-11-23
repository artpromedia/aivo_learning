import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { SageState } from "./sage-types";

export function SageSceneViewNative({ kind, state, large, mini = false }: { kind: string; state: SageState; large: boolean; mini?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.sage");
  if (state.board) {
    const board = state.board;
    return <View style={s.card} testID="sage-scene-view" accessibilityLabel={board.heading}>
      <Text style={[s.text, large && s.large]} accessibilityRole="header">{board.heading}</Text>
      <Text style={[s.text, large && s.large]}>{board.goal}</Text>
      {board.strokes ? <View style={s.letter} accessibilityRole="image" accessibilityLabel={board.heading} testID="sage-letter-strokes">
        {board.strokes.map((stroke, i) => <View key={i} style={[StyleSheet.absoluteFillObject, { opacity: state.reveal || i === 0 ? 1 : 0.2 }]}>
          {stroke.points.slice(1).map((point, j) => { const start = stroke.points[j]!; const dx = (point[0] - start[0]) * 2, dy = (point[1] - start[1]) * 2; return <View key={j} style={{ position: "absolute", left: (start[0] + point[0]) - Math.hypot(dx, dy) / 2, top: start[1] + point[1], width: Math.hypot(dx, dy), height: 2, backgroundColor: C.ink, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }} />; })}
          <Text style={[s.start, { left: stroke.start[0] * 2 - 7, top: stroke.start[1] * 2 - 7 }]}>{i + 1}</Text>
        </View>)}
      </View> : null}
      <View style={s.passage} testID="sage-writing-plan">{board.rows.map((row, i) => <View key={i} style={s.note}><Text style={[s.text, large && s.large]}>{row.label}</Text><Text style={[s.text, large && s.large]}>{row.text}</Text></View>)}</View>
      {board.source ? <View style={s.note}><Text style={s.meta}>{t("sourceLabel")}: {board.source.title}</Text><Text style={[s.text, large && s.large]}>{board.source.quote}</Text></View> : null}
      {board.before ? <Text style={[s.text, large && s.large]}>{t("beforeLabel")}: {board.before}</Text> : null}
      {state.reveal && board.after ? <Text style={[s.text, large && s.large]} testID="sage-writing-result">{t("afterLabel")}: {board.after}</Text> : null}
      {state.reveal && board.changes ? <View style={s.passage} testID="sage-revision-diff">{board.changes.map((change, i) => <View key={i}><Text style={[s.text, s.removed]}>{t("beforeLabel")}: {change.from}</Text><Text style={s.text}>{t("afterLabel")}: {change.to}</Text></View>)}</View> : null}
    </View>;
  }
  if (state.passages) return <View style={s.card} testID="sage-scene-view" accessibilityLabel={t("englishStudy")}>
    <Text style={s.meta}>{t("englishStudy")}</Text>
    {state.passages.map((passage, p) => <View key={`${p}-${passage.title}`} style={s.passage} testID={`sage-passage-${p}`}>
      <Text style={[s.text, large && s.large]} accessibilityRole="header">{p + 1}. {passage.title}</Text>
      {passage.sentences.map((sentence, index) => {
        const span = state.highlights?.find((item) => item.passage === p && item.sentence === index);
        let wordIndex = -1;
        return <View key={index} style={[s.line, span && s.focused]}>
          <Text style={s.meta}>{state.sentenceNumbers?.[index] ?? index + 1}.</Text>
          <Text style={[s.text, s.sentence, large && s.large]}>{sentence.split(/(\s+)/).map((part, i) => {
            if (!part.trim()) return part;
            wordIndex++;
            return <Text key={i} style={span && (!span.words || span.words.includes(wordIndex)) ? s.highlight : undefined}>{part}</Text>;
          })}</Text>
        </View>;
      })}
    </View>)}
    {kind === "phrase_reader" && state.reveal && state.mode !== "expression_dialogue" ? <Text style={[s.text, large && s.large]} testID="sage-phrase-groups">{state.units?.join(" | ")}</Text> : null}
  </View>;
  const concealed = !state.reveal && (state.oral || state.mode.startsWith("encode"));
  const units = concealed ? [] : (state.units ?? []).slice(0, state.visibleUnits);
  return <View style={s.card} testID="sage-scene-view" accessibilityLabel={t("englishStudy")}>
    <Text style={s.meta}>{t("englishStudy")}</Text>
    {!state.oral && !state.mode.startsWith("encode") ? <Text style={[s.text, large && s.large]}>{state.content}</Text> : null}
    <View style={s.row} accessibilityLabel={t("units")}>
      {units.map((unit, index) => <View key={index} accessibilityState={{ selected: index === state.focusIndex }} style={[s.tile, index === state.focusIndex && s.focused]}><Text style={[s.text, large && s.large]}>{unit}</Text></View>)}
    </View>
    {state.reveal && !state.oral && state.sounds && !mini ? <Text style={s.text}>{state.sounds.map((sound, index) => `/${sound}/ (${state.units?.[index]}: ${state.content})`).join(" • ")}</Text> : null}
  </View>;
}
const s = StyleSheet.create({
  card: { padding: 16, gap: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { minHeight: 44, minWidth: 44, padding: 8, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", alignItems: "center" },
  focused: { borderColor: C.ink, borderWidth: 3 },
  text: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24 },
  large: { fontSize: 20, lineHeight: 30 },
  meta: { color: C.muted, fontFamily: FONT.body, fontSize: 14 },
  passage: { gap: 8 },
  line: { flexDirection: "row", gap: 8, padding: 8, borderLeftWidth: 3, borderColor: C.bg },
  sentence: { flex: 1, minWidth: 0 },
  highlight: { backgroundColor: C.primary, color: C.bg, fontWeight: "700" },
  note: { padding: 12, gap: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md },
  letter: { width: 120, height: 120 },
  start: { position: "absolute", width: 16, height: 16, borderRadius: 8, textAlign: "center", backgroundColor: C.primary, color: C.bg, fontFamily: FONT.body, fontSize: 12 },
  removed: { textDecorationLine: "line-through" },
});
