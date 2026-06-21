import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { BackToHome } from "@mobile/components/LearnerBits";

const BADGES = [
  { emoji: "🌟", title: "Star Collector", sub: "100 stars earned", bg: "#FEF7E6", earned: true },
  { emoji: "🔥", title: "5-Day Streak", sub: "5 days in a row", bg: "#FEECEB", earned: true },
  { emoji: "📚", title: "Bookworm", sub: "10 reading wins", bg: "#EFF6FF", earned: true },
  { emoji: "🧠", title: "Brain Builder", sub: "50 lessons done", bg: "#F3EEFE", earned: true },
  { emoji: "🎯", title: "Sharpshooter", sub: "20 correct in a row", bg: "#ECFDF5", earned: true },
  { emoji: "🌅", title: "Early Bird", sub: "Learn before 9am", bg: "#FFF7E6", earned: true },
  { emoji: "🔢", title: "Math Whiz", sub: "8/10 math lessons", bg: "#F1ECF7", earned: false, prog: 80 },
  { emoji: "🧭", title: "Explorer", sub: "3/5 worlds visited", bg: "#F1ECF7", earned: false, prog: 60 },
  { emoji: "🤝", title: "Helper", sub: "Help 5 friends", bg: "#F1ECF7", earned: false, prog: 20 },
  { emoji: "🏆", title: "Champion", sub: "Finish every world", bg: "#F1ECF7", earned: false, prog: 35 },
];

export function Badges({ tablet }: { tablet?: boolean }) {
  const { theme } = useLearnerProfile();
  const cols = tablet ? 4 : 2;
  const earned = BADGES.filter((b) => b.earned).length;

  return (
    <View>
      <BackToHome />
      <Text style={[s.title, { color: theme.text }]}>My badges 🏅</Text>
      <Text style={[s.sub, { color: theme.textMuted }]}>{earned} earned · {BADGES.length - earned} to unlock — keep going!</Text>

      <View style={s.grid}>
        {BADGES.map((b, i) => (
          <View key={i} style={[s.badge, { backgroundColor: theme.card, borderColor: theme.cardBorder, width: `${100 / cols - 3}%` }, !b.earned && { opacity: 0.85 }]}>
            <View style={[s.chip, { backgroundColor: b.bg }]}><Text style={{ fontSize: 26 }}>{b.earned ? b.emoji : "🔒"}</Text></View>
            <Text style={[s.bTitle, { color: theme.text }]} numberOfLines={1}>{b.title}</Text>
            <Text style={[s.bSub, { color: theme.textMuted }]} numberOfLines={1}>{b.sub}</Text>
            {b.earned ? (
              <View style={[s.earnedPill, { backgroundColor: theme.surface }]}><Text style={[s.earnedText, { color: C.teal }]}>✓ Earned</Text></View>
            ) : (
              <View style={[s.track, { backgroundColor: theme.surface }]}><View style={[s.fill, { width: `${b.prog ?? 0}%`, backgroundColor: theme.accent }]} /></View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24 },
  sub: { fontSize: 13.5, marginTop: 3, marginBottom: 16, fontFamily: FONT.body, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  badge: { flexGrow: 1, alignItems: "center", borderWidth: 1, borderRadius: RADIUS.tile, paddingVertical: 16, paddingHorizontal: 10, ...shadow(2) },
  chip: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: 9 },
  bTitle: { fontWeight: "800", fontSize: 14, textAlign: "center" },
  bSub: { fontSize: 11.5, textAlign: "center", marginTop: 1, fontWeight: "600" },
  earnedPill: { borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 5, marginTop: 9 },
  earnedText: { fontWeight: "800", fontSize: 11.5 },
  track: { height: 7, borderRadius: 999, width: "80%", marginTop: 11, overflow: "hidden" },
  fill: { height: 7, borderRadius: 999 },
});
