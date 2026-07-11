import * as React from "react";
import { View, Text, Pressable, StyleSheet, Alert } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, TUTOR_COLOR, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Tutor, LearnerUsageInfo } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useData } from "@mobile/useData";
import { Icon } from "@mobile/icons";
import { DataState } from "@mobile/components/StateKit";
import { BackToHome } from "@mobile/components/LearnerBits";

/** Design presentation per tutor id: long subject + the stage's surface label. */
const PRESENT: Record<string, { subject: string; surface: string }> = {
  nova: { subject: "Mathematics", surface: "Number line" },
  sage: { subject: "English Language Arts", surface: "Word match" },
  spark: { subject: "Science", surface: "Life cycle" },
  chrono: { subject: "History & Social Studies", surface: "Long ago" },
  pixel: { subject: "Coding & Computational Thinking", surface: "Logic" },
  echo: { subject: "Speech & Language Therapy", surface: "Say it!" },
  harmony: { subject: "Social-Emotional Learning", surface: "Feelings" },
  atlas: { subject: "Geography & World Cultures", surface: "Our world" },
  cadence: { subject: "Music & Rhythm", surface: "Rhythm" },
  vigor: { subject: "Physical Education & Health", surface: "Move it!" },
  lingua: { subject: "World Languages", surface: "New words" },
  forge: { subject: "STEM & Engineering", surface: "Build it" },
  compass: { subject: "Life Skills & Executive Function", surface: "Get ready" },
  muse: { subject: "Creative Arts & Expression", surface: "Color mix" },
};

export function Tutors({ tablet }: { tablet?: boolean }) {
  const { setScreen, setStageTutor, currentUser } = useApp();
  // Roster + lock state come from the shared backend (@/lib/api) for the signed-in learner.
  const { theme } = useLearnerProfile();
  const learnerId = currentUser?.userId ?? "liam";
  const r = useData<Tutor[]>(() => api.listTutorsForLearner(learnerId), [learnerId], []);
  // Web parity (StagesClient): the stages page also reads the learner's weekly
  // usage/limits to show remaining learning time. Mirror the read and surface it.
  const usage = useData<LearnerUsageInfo | undefined>(() => api.getLearnerUsage(learnerId), [learnerId], undefined as never);
  const remaining = (usage.data as any)?.remainingSeconds;
  const remainingLabel =
    usage.data && (usage.data as any).usageLimited && typeof remaining === "number"
      ? `${Math.max(0, Math.round(remaining / 60))} min left this week`
      : null;
  const cols = tablet ? 4 : 2;
  const [asking, setAsking] = React.useState<string | null>(null);

  // Locked tutor → ask the parent to upgrade. The server resolves the reason
  // + recommended plan and emails the parent idempotently; the learner sees the
  // confirmation ONLY when the request actually succeeded (no billing detail
  // either way) — a failed request must not claim the grown-up was told.
  async function askParent(tutor: Tutor) {
    if (asking) return;
    setAsking(tutor.id);
    const res = await api.requestParentUpgrade(learnerId, { tutorKey: tutor.id });
    setAsking(null);
    if (res.status === "success") {
      Alert.alert("We told your grown-up!", `We sent a note so they can add ${tutor.name} for you. Great job asking!`);
    } else {
      Alert.alert("That didn't go through", "We couldn't send the note this time. Please try again in a little while.");
    }
  }

  return (
    <View>
      <BackToHome />
      <View style={s.coach}>
        <Text style={{ fontSize: 26 }}>☁️</Text>
        <Text style={s.coachText}>Who shall we learn with today?</Text>
      </View>
      {remainingLabel ? <Text style={[s.footer, { color: theme.textMuted, marginTop: 0, marginBottom: 12 }]}>⏳ {remainingLabel}</Text> : null}

      <DataState<Tutor[]> r={r}>
        {(tutors) => (
          <View style={s.grid}>
            {tutors.map((t) => {
              const meta = PRESENT[t.id] || { subject: t.subject, surface: "Start" };
              const color = TUTOR_COLOR[t.id] || C.primary;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => { if (t.unlocked) { setStageTutor(t.id); setScreen("stage"); } else { void askParent(t); } }}
                  accessibilityRole="button"
                  style={[s.card, { backgroundColor: theme.card, borderColor: theme.cardBorder, width: `${100 / cols - 3}%` }, !t.unlocked && { opacity: 0.92 }]}
                >
                  <LinearGradient
                    colors={t.unlocked ? [color, color + "CC"] : ["#A8B0C0", "#8A93A6"]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.banner}
                  >
                    <Text style={{ fontSize: 22 }}>{t.emoji}</Text>
                    <View style={s.surface}><Text style={s.surfaceText}>{meta.surface}</Text></View>
                  </LinearGradient>
                  <View style={{ padding: 12 }}>
                    <Text style={[s.name, { color: theme.text }]}>{t.name}</Text>
                    <Text style={[s.subject, { color: theme.textMuted }]} numberOfLines={1}>{meta.subject}</Text>
                    <View style={s.meta}>
                      <Text style={[s.metaText, { color: t.unlocked ? color : C.slateMutedLight }]}>{t.unlocked ? "Start" : asking === t.id ? "Asking…" : "Ask a grown-up"}</Text>
                      <View style={[s.metaBtn, { backgroundColor: t.unlocked ? color : "#EEF1F5" }]}>
                        <Icon name={t.unlocked ? "chevron" : "lock"} size={13} color={t.unlocked ? "#fff" : C.slateMutedLight} />
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </DataState>

      <Text style={[s.footer, { color: theme.textMuted }]}>💡 New tutors unlock as you grow — ask a grown-up to add more!</Text>
    </View>
  );
}

const s = StyleSheet.create({
  coach: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.primaryWash, borderRadius: RADIUS.lg, padding: 14, marginBottom: 16 },
  coachText: { flex: 1, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  card: { flexGrow: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.tile, overflow: "hidden", ...shadow(3) },
  banner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 12 },
  surface: { backgroundColor: "rgba(255,255,255,0.22)", borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 3 },
  surfaceText: { fontSize: 10, fontWeight: "800", color: "#fff" },
  name: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  subject: { fontSize: 12, color: C.muted, fontFamily: FONT.body },
  meta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10 },
  metaText: { fontWeight: "800", fontSize: 12.5 },
  metaBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  footer: { fontSize: 13.5, color: C.muted, marginTop: 16, textAlign: "center", fontFamily: FONT.body },
});
