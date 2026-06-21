import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { BackToHome } from "@mobile/components/LearnerBits";

const STATS = [
  { emoji: "⭐", value: "24", label: "Stars", color: "#F59E0B" },
  { emoji: "🔥", value: "5", label: "Day streak", color: "#0D9488" },
  { emoji: "🏅", value: "7", label: "Badges", color: "#7C3AED" },
  { emoji: "🎮", value: "7", label: "Stages", color: "#0EA5E9" },
];
const BADGES = [
  { emoji: "🌟", title: "Star Collector", sub: "100 stars earned", bg: "#FEF7E6", earned: true },
  { emoji: "🔥", title: "5-Day Streak", sub: "Keep it going!", bg: "#FEECEB", earned: true },
  { emoji: "📚", title: "Bookworm", sub: "10 reading wins", bg: "#EFF6FF", earned: true },
  { emoji: "🧠", title: "Brain Builder", sub: "50 lessons done", bg: "#F3EEFE", earned: true },
  { emoji: "🔒", title: "Math Whiz", sub: "Locked", bg: "#F1ECF7", earned: false },
  { emoji: "🔒", title: "Explorer", sub: "Locked", bg: "#F1ECF7", earned: false },
  { emoji: "🔒", title: "Helper", sub: "Locked", bg: "#F1ECF7", earned: false },
  { emoji: "🔒", title: "Champion", sub: "Locked", bg: "#F1ECF7", earned: false },
];

export function Rewards({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const { theme } = useLearnerProfile();
  const statCols = tablet ? 4 : 2;
  const badgeCols = tablet ? 4 : 2;
  const cardStyle = { backgroundColor: theme.card, borderColor: theme.cardBorder };
  return (
    <View>
      <BackToHome />
      <View style={s.coach}>
        <Text style={{ fontSize: 26 }}>☁️</Text>
        <Text style={s.coachText}>Look how much you've earned! 🎉</Text>
      </View>

      <View style={s.quickRow}>
        <Pressable onPress={() => setScreen("badges")} accessibilityRole="button" style={[s.quick, cardStyle]}>
          <Text style={{ fontSize: 18 }}>🏅</Text><Text style={[s.quickText, { color: theme.text }]}>All badges</Text>
        </Pressable>
        <Pressable onPress={() => setScreen("gradebook")} accessibilityRole="button" style={[s.quick, cardStyle]}>
          <Text style={{ fontSize: 18 }}>📊</Text><Text style={[s.quickText, { color: theme.text }]}>My grades</Text>
        </Pressable>
      </View>

      <View style={s.grid}>
        {STATS.map((st) => (
          <View key={st.label} style={[s.stat, cardStyle, { width: `${100 / statCols - 3}%` }]}>
            <Text style={{ fontSize: 24 }}>{st.emoji}</Text>
            <Text style={[s.statValue, { color: st.color }]}>{st.value}</Text>
            <Text style={[s.statLabel, { color: theme.textMuted }]}>{st.label}</Text>
          </View>
        ))}
      </View>

      <Text style={[s.section, { color: theme.text }]}>My badges</Text>
      <View style={s.grid}>
        {BADGES.map((b, i) => (
          <View key={i} style={[s.badge, cardStyle, { width: `${100 / badgeCols - 3}%` }, !b.earned && { opacity: 0.5 }]}>
            <View style={[s.badgeChip, { backgroundColor: b.bg }]}><Text style={{ fontSize: 22 }}>{b.emoji}</Text></View>
            <Text style={[s.badgeTitle, { color: theme.text }]}>{b.title}</Text>
            <Text style={[s.badgeSub, { color: theme.textMuted }]}>{b.sub}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  coach: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.primaryWash, borderRadius: RADIUS.lg, padding: 14, marginBottom: 12 },
  coachText: { flex: 1, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  quickRow: { flexDirection: "row", gap: 11, marginBottom: 16 },
  quick: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderRadius: RADIUS.lg, paddingVertical: 13, ...shadow(2) },
  quickText: { fontWeight: "800", fontSize: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  stat: { flexGrow: 1, alignItems: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, paddingVertical: 16, ...shadow(3) },
  statValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 26, marginTop: 4 },
  statLabel: { fontSize: 12, color: C.muted, fontWeight: "700", fontFamily: FONT.body },
  section: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink, marginTop: 22, marginBottom: 12 },
  badge: { flexGrow: 1, alignItems: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.tile, paddingVertical: 16, paddingHorizontal: 8, ...shadow(3) },
  badgeChip: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  badgeTitle: { fontWeight: "800", fontSize: 13.5, color: C.ink, textAlign: "center" },
  badgeSub: { fontSize: 11.5, color: C.muted, textAlign: "center", fontFamily: FONT.body },
});
