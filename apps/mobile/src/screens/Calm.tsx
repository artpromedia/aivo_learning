import * as React from "react";
import { View, Text, Pressable, Alert, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { Bob } from "@mobile/components/Bob";
import { BackToHome } from "@mobile/components/LearnerBits";

const CLOUD = require("@assets/cloud-coach.png");

/** Sensory Workspace controls — tap a tile to cycle; choices persist to the session's sensory profile. */
const CONTROLS = [
  { key: "mood", icon: "🎨", label: "Mood", options: ["Calm", "Cozy", "Bright", "Focus"] },
  { key: "spacing", icon: "↔️", label: "Spacing", options: ["Cozy", "Roomy", "Airy"] },
  { key: "font", icon: "🔤", label: "Font", options: ["Standard", "Large", "Easy-read"] },
  { key: "sound", icon: "🔊", label: "Sound", options: ["Off", "Soft rain", "Ocean"] },
] as const;

export function Calm({ tablet }: { tablet?: boolean }) {
  const { theme, a11y } = useLearnerProfile();
  const [profile, setProfile] = React.useState<Record<string, number>>({ mood: 0, spacing: 0, font: 0, sound: 0 });
  const cycle = (key: string, len: number) => setProfile((p) => ({ ...p, [key]: ((p[key] ?? 0) + 1) % len }));

  const breathing = (
    <View style={[s.center, tablet && { flex: 1 }]}>
      <Text style={[s.title, { color: theme.text }, tablet && { fontSize: 38 }]}>Take a calm moment</Text>
      <Text style={[s.sub, { color: theme.textMuted }]}>You can pause here any time.</Text>
      <Bob source={CLOUD} size={tablet ? 180 : 150} />
      <Text style={[s.breath, { color: theme.text }]}>
        Breathe <Text style={{ color: theme.accent }}>in…</Text> <Text style={{ color: C.tealDot }}>hold…</Text> breathe <Text style={{ color: theme.accent }}>out…</Text>
      </Text>
      <Pressable onPress={() => Alert.alert("Start breathing")} accessibilityRole="button" style={[s.btn, shadowPurple(12)]}>
        <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.btnGrad}>
          <Text style={s.btnText}>≋  Start breathing</Text>
        </LinearGradient>
      </Pressable>
    </View>
  );

  const workspace = (
    <View style={[s.workspace, { backgroundColor: theme.card, borderColor: theme.cardBorder, maxWidth: tablet ? undefined : 420, flex: tablet ? 1 : undefined, marginTop: tablet ? 0 : 24 }]}>
      <View style={s.wsHead}>
        <Text style={[s.wsTitle, { color: theme.text }]}>🍃 My Workspace</Text>
        <Text style={[s.wsSub, { color: theme.textMuted }]}>Make it feel right for you</Text>
      </View>
      <View style={s.grid}>
        {CONTROLS.map((c) => {
          const val = c.options[profile[c.key] ?? 0];
          return (
            <Pressable key={c.key} onPress={() => cycle(c.key, c.options.length)} accessibilityRole="button"
              accessibilityLabel={`${c.label}: ${val}. Tap to change.`}
              style={[s.tile, { backgroundColor: theme.surface, borderColor: theme.cardBorder, minHeight: Math.max(96, a11y.hitTarget + 30) }]}>
              <Text style={s.tileIcon}>{c.icon}</Text>
              <Text style={[s.tileLabel, { color: theme.textMuted }]}>{c.label}</Text>
              <View style={s.tileValue}><Text style={s.tileValueText}>{val}</Text></View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View>
      <BackToHome />
      {tablet ? (
        <View style={{ flexDirection: "row", gap: 18, alignItems: "center" }}>{breathing}{workspace}</View>
      ) : (
        <>{breathing}{workspace}</>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: "center", paddingTop: 8 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 30, color: C.ink, textAlign: "center" },
  sub: { fontSize: 15, color: C.muted, marginTop: 4, marginBottom: 8, textAlign: "center", fontFamily: FONT.body },
  breath: { fontSize: 18, fontWeight: "700", color: C.ink2, marginVertical: 18, textAlign: "center", fontFamily: FONT.body },
  btn: { borderRadius: RADIUS.lg, overflow: "hidden", width: "100%", maxWidth: 360 },
  btnGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  btnText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 18 },
  workspace: { width: "100%", alignSelf: "center", marginTop: 24, backgroundColor: "#fff", borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.border, padding: 16, ...shadow(4) },
  wsHead: { marginBottom: 12 },
  wsTitle: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 18, color: C.ink },
  wsSub: { fontSize: 13, color: C.muted, marginTop: 2, fontFamily: FONT.body },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { flexGrow: 1, flexBasis: "45%", alignItems: "center", backgroundColor: "#FAF8FE", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 16 },
  tileIcon: { fontSize: 26 },
  tileLabel: { fontWeight: "800", fontSize: 13, color: C.muted, marginTop: 6 },
  tileValue: { marginTop: 8, backgroundColor: C.primaryWash, borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 6 },
  tileValueText: { fontWeight: "800", fontSize: 13.5, color: C.primary },
});
