import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { BackToHome } from "@mobile/components/LearnerBits";

const SUBJECTS = [
  { emoji: "📖", name: "Reading", level: "Building", pct: 65 },
  { emoji: "🔢", name: "Math", level: "On grade", pct: 78 },
  { emoji: "✏️", name: "Writing", level: "Emerging", pct: 52 },
  { emoji: "🔬", name: "Science", level: "On grade", pct: 80 },
];
const RECENT = [
  { emoji: "📖", title: "Main Idea quiz", score: "9/10", when: "Today" },
  { emoji: "🔢", title: "Addition facts", score: "8/10", when: "Yesterday" },
  { emoji: "🔬", title: "Life cycles", score: "10/10", when: "2 days ago" },
];
const color = (v: number) => (v >= 75 ? C.teal : v >= 60 ? C.blue : v >= 40 ? C.amber : C.pink);

export function Gradebook({ tablet }: { tablet?: boolean }) {
  const { theme } = useLearnerProfile();
  const card = { backgroundColor: theme.card, borderColor: theme.cardBorder };

  const masteryCard = (
    <View style={[s.listCard, card]}>
      <Text style={[s.head, { color: theme.text }]}>Mastery by subject</Text>
      {SUBJECTS.map((sub, i) => (
        <View key={sub.name} style={[s.row, i < SUBJECTS.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.cardBorder }]}>
          <Text style={{ fontSize: 22 }}>{sub.emoji}</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={[s.name, { color: theme.text }]}>{sub.name}</Text>
              <Text style={[s.pct, { color: color(sub.pct) }]}>{sub.pct}%</Text>
            </View>
            <Text style={[s.level, { color: theme.textMuted }]}>{sub.level}</Text>
            <View style={[s.track, { backgroundColor: theme.surface }]}><View style={[s.fill, { width: `${sub.pct}%`, backgroundColor: color(sub.pct) }]} /></View>
          </View>
        </View>
      ))}
    </View>
  );
  const recentCard = (
    <View style={[s.listCard, card]}>
      <Text style={[s.head, { color: theme.text }]}>Recent work</Text>
      {RECENT.map((r, i) => (
        <View key={i} style={[s.recentRow, i < RECENT.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.cardBorder }]}>
          <Text style={{ fontSize: 20 }}>{r.emoji}</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.name, { color: theme.text }]} numberOfLines={1}>{r.title}</Text>
            <Text style={[s.level, { color: theme.textMuted }]}>{r.when}</Text>
          </View>
          <View style={[s.scorePill, { backgroundColor: theme.surface }]}><Text style={[s.scoreText, { color: theme.accent }]}>{r.score}</Text></View>
        </View>
      ))}
    </View>
  );

  return (
    <View>
      <BackToHome />
      <Text style={[s.title, { color: theme.text }]}>My grades 📊</Text>
      <Text style={[s.sub, { color: theme.textMuted }]}>Look how you're growing in every subject.</Text>
      {tablet ? (
        <View style={{ flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
          <View style={{ flex: 1.3, minWidth: 0 }}>{masteryCard}</View>
          <View style={{ flex: 1, minWidth: 0 }}>{recentCard}</View>
        </View>
      ) : (
        <View style={{ gap: 14 }}>{masteryCard}{recentCard}</View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24 },
  sub: { fontSize: 13.5, marginTop: 3, marginBottom: 16, fontFamily: FONT.body, fontWeight: "600" },
  listCard: { borderWidth: 1, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  head: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  name: { fontWeight: "800", fontSize: 14.5 },
  level: { fontSize: 12, fontWeight: "600", marginTop: 1 },
  pct: { fontWeight: "800", fontSize: 14 },
  track: { height: 8, borderRadius: 999, marginTop: 8, overflow: "hidden" },
  fill: { height: 8, borderRadius: 999 },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  scorePill: { borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6 },
  scoreText: { fontWeight: "800", fontSize: 13.5 },
});
