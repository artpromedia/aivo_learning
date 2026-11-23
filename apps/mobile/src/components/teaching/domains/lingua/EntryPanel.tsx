import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { LinguaState } from "./types";

export function EntryPanel({ entry, large }: { entry: NonNullable<LinguaState["display"]["entry"]>; large?: boolean }) {
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-entry">
    <Text style={body}>{entry.target}</Text><Text style={body}>{entry.instruction}</Text><Text style={body}>{entry.home}</Text>
    {entry.cards.map((card, i) => <View key={i} style={s.card}>
      <Text style={body}>{card.label}</Text><Text style={body} accessibilityLanguage={card.language}>{card.text}</Text><Text style={body}>{card.context}</Text>
    </View>)}
    <Text style={body} testID="lingua-comparison">{entry.comparison}</Text>
    <Text style={body} testID="lingua-practice">{entry.practice}</Text>
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12 }, card: { minWidth: 0, gap: 4, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 } });
