import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LearnerEngagement, MasteryMap } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { Card } from "@mobile/components/ui";

const CHEERS = [
  { label: "Great job!", emoji: "👏", bg: "#FEF3C7" },
  { label: "Keep going!", emoji: "💪", bg: "#E0E7FF" },
  { label: "So proud!", emoji: "🥹", bg: "#FCE7F3" },
  { label: "Love you!", emoji: "❤️", bg: "#FEE2E2" },
];
const UPDATES = [
  { icon: "📖", text: "Liam finished Reading: Main Idea", when: "15 min ago" },
  { icon: "⭐", text: "Earned 5 stars in Math with Nova", when: "1 hour ago" },
  { icon: "🔥", text: "Reached a 5-day learning streak", when: "Today" },
];

/** Caregiver home — a read-only, encouragement-focused view of the learner (CaregiverApp.dc.html). */
export function CaregiverHome({ tablet }: { tablet?: boolean }) {
  const lr = useData<Learner | undefined>(() => api.getLearner("liam"), [], undefined);
  const eng = useData<LearnerEngagement>(() => api.getLearnerEngagement("liam"), [], undefined as never);
  const mas = useData<MasteryMap>(() => api.getMasteryMap("liam"), [], undefined as never);
  const name = lr.data ? lr.data.firstName : "Liam";
  const e = eng.data;
  const kpis = [
    { label: "Day streak", value: String(e?.currentStreakDays ?? 5), color: C.primary },
    { label: "Lessons today", value: String(e?.lessonsToday ?? 2), color: C.teal },
    { label: "Stars earned", value: String(e?.stars ?? 128), color: C.amber },
    { label: "Reading mastery", value: `${mas.data?.overallPct ?? 71}%`, color: C.blue },
  ];

  // Optimistic "sent" state: tapping a cheer flips it to a checkmark, then resets after a moment.
  const [sent, setSent] = React.useState<Set<string>>(new Set());
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  React.useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);
  const cheer = (label: string) => {
    if (sent.has(label)) return;
    setSent((s) => new Set(s).add(label));
    timers.current.push(setTimeout(() => setSent((s) => { const n = new Set(s); n.delete(label); return n; }), 2000));
  };

  return (
    <View>
      <LinearGradient colors={["#FFF7ED", "#FAF5FF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <Text style={s.hi}>Hi, {lr.data ? "Grandma Lee" : "there"} 💛</Text>
        <Text style={s.heroTitle}>Here's how {name} is doing.</Text>
        <Text style={s.heroSub}>You can follow {name}'s progress and cheer him on. Sarah has shared the things below with you.</Text>
      </LinearGradient>

      <Text style={s.section}>{name.toUpperCase()} AT A GLANCE</Text>
      <View style={s.kpiRow}>
        {kpis.map((k) => (
          <View key={k.label} style={[s.kpi, tablet && { flexBasis: "22%" }]}>
            <Text style={s.kpiLabel}>{k.label}</Text>
            <Text style={[s.kpiValue, { color: k.color }]}>{k.value}</Text>
          </View>
        ))}
      </View>

      <Card style={{ marginTop: 14 }}>
        <View style={s.liveHead}>
          <Text style={s.cardHead}>Live updates</Text>
          <View style={s.liveDot}><View style={s.dot} /><Text style={s.liveText}>Live</Text></View>
        </View>
        {UPDATES.map((u, i) => (
          <View key={i} style={[s.update, i < UPDATES.length - 1 && s.divider]}>
            <Text style={{ fontSize: 18 }}>{u.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.updateText}>{u.text}</Text>
              <Text style={s.updateWhen}>{u.when}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>Send encouragement</Text>
        <Text style={s.cardSub}>A little cheer goes a long way.</Text>
        <View style={s.cheers}>
          {CHEERS.map((c) => {
            const isSent = sent.has(c.label);
            return (
              <Pressable key={c.label} onPress={() => cheer(c.label)} disabled={isSent}
                style={[s.cheer, { backgroundColor: c.bg }, isSent && s.cheerSent]}
                accessibilityRole="button" accessibilityState={{ disabled: isSent }}
                accessibilityLabel={isSent ? `${c.label} sent` : `Send ${c.label}`}>
                <Text style={{ fontSize: 16 }}>{isSent ? "✅" : c.emoji}</Text>
                <Text style={s.cheerText}>{isSent ? "Sent!" : c.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <View style={s.note}>
        <Text style={s.noteText}>🔒 Caregiver access — Sarah shares {name}'s progress and messages with you. Account & billing stay with the parent.</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: RADIUS.card, padding: 20, marginBottom: 18 },
  hi: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15, color: C.ink2 },
  heroTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink, marginTop: 4 },
  heroSub: { fontSize: 13.5, color: C.muted, marginTop: 6, lineHeight: 19, fontFamily: FONT.body },
  section: { fontSize: 11, fontWeight: "800", color: C.slateMutedLight, letterSpacing: 0.8, marginBottom: 10 },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "47%", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14, ...shadow(2) },
  kpiLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted },
  kpiValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, marginTop: 3 },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  cardSub: { fontSize: 13, color: C.muted, marginTop: 2, marginBottom: 10, fontFamily: FONT.body },
  liveHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  liveDot: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.teal },
  liveText: { fontSize: 12, fontWeight: "800", color: C.teal },
  update: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  updateText: { fontSize: 14, color: C.ink2, fontWeight: "700" },
  updateWhen: { fontSize: 11.5, color: C.muted, marginTop: 1 },
  cheers: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cheer: { flexGrow: 1, flexBasis: "45%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: RADIUS.md, paddingVertical: 14 },
  cheerSent: { opacity: 0.65 },
  cheerText: { fontWeight: "800", fontSize: 14, color: C.ink2 },
  note: { backgroundColor: "#FFF7ED", borderRadius: RADIUS.md, padding: 13, marginTop: 16 },
  noteText: { fontSize: 12.5, color: "#B45309", fontWeight: "600", lineHeight: 18 },
});
