import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";

interface Tut { id: string; name: string; subject: string; emoji: string; color: string; surface: string; core: boolean }
const TUTORS: Tut[] = [
  { id: "nova", name: "Nova", subject: "Mathematics", emoji: "🔢", color: "#7C3AED", surface: "Number line", core: true },
  { id: "sage", name: "Sage", subject: "English Language Arts", emoji: "📚", color: "#10B981", surface: "Word match", core: true },
  { id: "spark", name: "Spark", subject: "Science", emoji: "🔬", color: "#F59E0B", surface: "Life cycle", core: true },
  { id: "chrono", name: "Chrono", subject: "History & Social Studies", emoji: "🏛️", color: "#6366F1", surface: "Long ago", core: true },
  { id: "pixel", name: "Pixel", subject: "Coding & Computational Thinking", emoji: "💻", color: "#06B6D4", surface: "Logic", core: true },
  { id: "echo", name: "Echo", subject: "Speech & Language Therapy", emoji: "🗣️", color: "#EC4899", surface: "Say it!", core: true },
  { id: "harmony", name: "Harmony", subject: "Social-Emotional Learning", emoji: "💜", color: "#8B5CF6", surface: "Feelings", core: true },
  { id: "atlas", name: "Atlas", subject: "Geography & World Cultures", emoji: "🌍", color: "#14B8A6", surface: "Our world", core: false },
  { id: "cadence", name: "Cadence", subject: "Music & Rhythm", emoji: "🎵", color: "#D946EF", surface: "Rhythm", core: false },
  { id: "vigor", name: "Vigor", subject: "Physical Education & Health", emoji: "🏃", color: "#22C55E", surface: "Move it!", core: false },
  { id: "lingua", name: "Lingua", subject: "World Languages", emoji: "🌐", color: "#0EA5E9", surface: "New words", core: false },
  { id: "forge", name: "Forge", subject: "STEM & Engineering", emoji: "⚙️", color: "#EF4444", surface: "Build it", core: false },
  { id: "compass", name: "Compass", subject: "Life Skills & Executive Function", emoji: "🧭", color: "#F97316", surface: "Get ready", core: false },
  { id: "muse", name: "Muse", subject: "Creative Arts & Expression", emoji: "🎨", color: "#A855F7", surface: "Color mix", core: false },
];

export function Tutors({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const cols = tablet ? 4 : 2;
  return (
    <View>
      <BackToHome />
      <View style={s.coach}>
        <Text style={{ fontSize: 26 }}>☁️</Text>
        <Text style={s.coachText}>Who shall we learn with today?</Text>
      </View>
      <View style={s.grid}>
        {TUTORS.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => t.core && setScreen("stage")}
            accessibilityRole="button"
            style={[s.card, { width: `${100 / cols - 3}%` }, !t.core && { opacity: 0.92 }]}
          >
            <LinearGradient
              colors={t.core ? [t.color, t.color + "CC"] : ["#A8B0C0", "#8A93A6"]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.banner}
            >
              <Text style={{ fontSize: 22 }}>{t.emoji}</Text>
              <View style={s.surface}><Text style={s.surfaceText}>{t.surface}</Text></View>
            </LinearGradient>
            <View style={{ padding: 12 }}>
              <Text style={s.name}>{t.name}</Text>
              <Text style={s.subject} numberOfLines={1}>{t.subject}</Text>
              <View style={s.meta}>
                <Text style={[s.metaText, { color: t.core ? t.color : C.slateMutedLight }]}>{t.core ? "Start" : "Ask a grown-up"}</Text>
                <View style={[s.metaBtn, { backgroundColor: t.core ? t.color : "#EEF1F5" }]}>
                  <Icon name={t.core ? "chevron" : "lock"} size={13} color={t.core ? "#fff" : C.slateMutedLight} />
                </View>
              </View>
            </View>
          </Pressable>
        ))}
      </View>
      <Text style={s.footer}>💡 New tutors unlock as you grow — ask a grown-up to add more!</Text>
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
