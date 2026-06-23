import * as React from "react";
import { View, Text, Pressable, Animated, Easing, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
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

/** Inhale → hold → exhale, looped. Drives the breathing circle's scale. */
const PHASES = [
  { key: "in", label: "Breathe in…", color: "accent", to: 1, ms: 4000 },
  { key: "hold", label: "Hold…", color: "tealDot", to: 1, ms: 4000 },
  { key: "out", label: "Breathe out…", color: "accent", to: 0, ms: 4000 },
] as const;

export function Calm({ tablet }: { tablet?: boolean }) {
  const { theme, a11y } = useLearnerProfile();
  const { currentUser } = useApp();
  const learnerId = currentUser?.userId ?? "liam";
  const startRef = React.useRef<number>(0);
  const [profile, setProfile] = React.useState<Record<string, number>>({ mood: 0, spacing: 0, font: 0, sound: 0 });
  const cycle = (key: string, len: number) => setProfile((p) => ({ ...p, [key]: ((p[key] ?? 0) + 1) % len }));

  // Real breathing exercise: a circle scales between 1.0 and 1.6 on an inhale/hold/exhale loop.
  const [breathingOn, setBreathingOn] = React.useState(false);
  const [phase, setPhase] = React.useState(0);
  const progress = React.useRef(new Animated.Value(0)).current; // 0 = small (exhaled), 1 = large (inhaled)
  const loopRef = React.useRef<Animated.CompositeAnimation | null>(null);

  React.useEffect(() => {
    if (!breathingOn) return;
    let i = 0;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      setPhase(i);
      const p = PHASES[i];
      const anim = Animated.timing(progress, { toValue: p.to, duration: p.ms, easing: Easing.inOut(Easing.ease), useNativeDriver: true });
      loopRef.current = anim;
      anim.start(({ finished }) => { if (finished && !cancelled) { i = (i + 1) % PHASES.length; run(); } });
    };
    run();
    return () => { cancelled = true; loopRef.current?.stop(); };
  }, [breathingOn, progress]);

  const stop = () => {
    loopRef.current?.stop(); progress.stopAnimation(); progress.setValue(0); setPhase(0); setBreathingOn(false);
    // Log the regulation session to engagement-svc (best-effort; awards a little XP server-side).
    const secs = startRef.current ? Math.round((Date.now() - startRef.current) / 1000) : 0;
    if (secs > 0) void api.logBreak(learnerId, "breathing", secs);
  };
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] });
  const phaseColor = (c: string) => (c === "tealDot" ? C.tealDot : theme.accent);

  const breathing = (
    <View style={[s.center, tablet && { flex: 1 }]}>
      <Text style={[s.title, { color: theme.text }, tablet && { fontSize: 38 }]}>Take a calm moment</Text>
      <Text style={[s.sub, { color: theme.textMuted }]}>You can pause here any time.</Text>
      {breathingOn ? (
        <>
          <View style={s.ring} accessibilityRole="image" accessibilityLabel={`Breathing exercise: ${PHASES[phase].label}`}>
            <Animated.View style={[s.breathCircle, { backgroundColor: theme.accent, transform: [{ scale }] }]} />
            <Bob source={CLOUD} size={tablet ? 96 : 84} />
          </View>
          <Text style={[s.breath, { color: phaseColor(PHASES[phase].color) }]}>{PHASES[phase].label}</Text>
          <Pressable onPress={stop} accessibilityRole="button" style={[s.btn, s.stopBtn]}>
            <Text style={[s.btnText, { color: theme.accent }]}>◼  Stop</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Bob source={CLOUD} size={tablet ? 180 : 150} />
          <Text style={[s.breath, { color: theme.text }]}>
            Breathe <Text style={{ color: theme.accent }}>in…</Text> <Text style={{ color: C.tealDot }}>hold…</Text> breathe <Text style={{ color: theme.accent }}>out…</Text>
          </Text>
          <Pressable onPress={() => { startRef.current = Date.now(); setBreathingOn(true); }} accessibilityRole="button" style={[s.btn, shadowPurple(12)]}>
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.btnGrad}>
              <Text style={s.btnText}>≋  Start breathing</Text>
            </LinearGradient>
          </Pressable>
        </>
      )}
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
  ring: { width: 220, height: 220, alignItems: "center", justifyContent: "center", marginTop: 8 },
  breathCircle: { ...StyleSheet.absoluteFillObject, borderRadius: 110, opacity: 0.18 },
  btn: { borderRadius: RADIUS.lg, overflow: "hidden", width: "100%", maxWidth: 360 },
  btnGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  stopBtn: { height: 54, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#E0DAEE", backgroundColor: "#fff" },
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
