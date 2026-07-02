import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, HERO_WASH, HOMEWORK_WASH, JOURNEY_WASH, shadow, shadowPurple } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { api } from "@mobile/shared";
import type { Learner, LessonRun } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations } from "@mobile/i18n";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { speak } from "@mobile/speak";
import { Bob } from "@mobile/components/Bob";
import { Icon } from "@mobile/icons";

const CLOUD = require("@assets/cloud-coach.png");

const TRIO = [
  { id: "tutors", emoji: "📚", title: "Tutors", sub: "Explore your subjects" },
  { id: "rewards", emoji: "🏆", title: "Rewards", sub: "See what you've earned" },
  { id: "calm", emoji: "🫧", title: "Calm Space", sub: "Take a breath & reset" },
];

export function LearnerHome({ tablet }: { tablet?: boolean }) {
  const { setScreen, setStageTutor, currentUser } = useApp();
  const { theme, a11y, audioFirst } = useLearnerProfile();
  // Web learner home quick-card parity: the 📝 Quizzes tile uses the same
  // learner.quizzes.homeTitle/homeBody catalog keys as apps/web/src/app/learner/page.tsx.
  const tq = useTranslations("learner.quizzes");
  const learnerId = currentUser?.userId ?? "liam";
  const learner = useData<Learner | undefined>(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  const name = learner.data?.firstName ?? "friend";
  // Continue Quest = the in-progress lesson (else the next "ready"); journey = the lesson sequence.
  const lessons = runs.data ?? [];
  const continueLesson = lessons.find((l) => l.status === "in_progress") ?? lessons.find((l) => l.status === "ready");
  const journeyLessons = lessons.slice(0, 4);
  const doneCount = lessons.filter((l) => l.status === "completed").length;
  const startLesson = (l?: LessonRun) => { if (l) { setStageTutor(l.tutorId); setScreen("stage"); } else { setScreen("tutors"); } };
  const hit = a11y.hitTarget;
  const cardStyle = { backgroundColor: theme.card, borderColor: theme.cardBorder };
  const GREETING = `Hi ${name}! I'm Cloud. I'm so happy to see you. Tap a card to start learning.`;

  // Audio-first: read the greeting aloud when the home opens.
  React.useEffect(() => { if (audioFirst) speak(GREETING); }, [audioFirst]);

  const greeting = (
    <View style={[s.greetRow, tablet && { marginBottom: 20 }]}>
      <View style={{ flex: 1 }}>
        <Text style={[s.hi, { color: theme.text }, tablet && { fontSize: 40 }]}>Hi {name}! ☁️</Text>
        <Text style={[s.hiSub, { color: theme.textMuted }]}>I'm Cloud. I'm so happy to see you!</Text>
        <Pressable onPress={() => speak(GREETING)} accessibilityRole="button"
          style={[s.speak, cardStyle, audioFirst && { backgroundColor: theme.accent, borderColor: theme.accent }, { minHeight: Math.min(hit, 52) }]}>
          <Icon name="mic" size={audioFirst ? 17 : 14} color={audioFirst ? "#fff" : theme.accent} />
          <Text style={[s.speakText, { color: audioFirst ? "#fff" : theme.accent }, audioFirst && { fontSize: 15 }]}>{audioFirst ? "Listen" : "Hear me speak"}</Text>
        </Pressable>
      </View>
      <Bob source={CLOUD} size={tablet ? 120 : 92} />
    </View>
  );

  const hero = (
    <LinearGradient colors={HERO_WASH} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { borderColor: theme.cardBorder }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.eyebrow}>TODAY'S NEXT STEP</Text>
        <Text style={[s.heroTitle, tablet && { fontSize: 32 }]}>{continueLesson ? continueLesson.title : "Start a new lesson"}</Text>
        <Text style={s.heroBody}>{continueLesson ? "You're on a roll! Let's keep your story going." : "Pick a tutor and begin a fresh quest."}</Text>
        <ScanTarget onActivate={() => startLesson(continueLesson)} label="Continue your lesson" radius={14} style={{ alignSelf: "flex-start" }}>
          <Pressable onPress={() => startLesson(continueLesson)} accessibilityRole="button" style={[s.heroBtn, shadowPurple(10)]}>
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.heroBtnGrad, { minHeight: hit }]}>
              <Text style={s.heroBtnText}>{continueLesson ? "Continue Quest  →" : "Browse tutors  →"}</Text>
            </LinearGradient>
          </Pressable>
        </ScanTarget>
      </View>
      <Text style={s.heroEmoji}>📖</Text>
    </LinearGradient>
  );

  const homework = (
    <ScanTarget onActivate={() => setScreen("homework")} label="Homework Helper" radius={RADIUS.banner}>
      <Pressable onPress={() => setScreen("homework")} accessibilityRole="button">
        <LinearGradient colors={HOMEWORK_WASH} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.homework, { minHeight: hit }]}>
          <Text style={{ fontSize: 30 }}>📸</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.hwTitle}>Homework Helper</Text>
            <Text style={s.hwBody}>Got homework? Snap a photo and we'll work through it together.</Text>
          </View>
          <View style={s.hwCircle}><Icon name="chevron" size={18} color="#fff" /></View>
        </LinearGradient>
      </Pressable>
    </ScanTarget>
  );

  // Quick tiles — mirrors the web learner home quick cards; the 📝 Quizzes tile
  // deep-links into the native quiz list (web: /learner/quizzes).
  const tiles = [
    TRIO[0],
    { id: "quizzes", emoji: "📝", title: tq("homeTitle"), sub: tq("homeBody") },
    TRIO[1],
    TRIO[2],
  ];
  const trio = (
    <View style={s.trio}>
      {tiles.map((t) => (
        <ScanTarget key={t.id} onActivate={() => setScreen(t.id)} label={t.title} radius={RADIUS.tile} style={s.tileWrap}>
          <Pressable onPress={() => setScreen(t.id)} accessibilityRole="button" style={[s.tile, cardStyle, { minHeight: hit + 34 }]}>
            <Text style={{ fontSize: 26 }}>{t.emoji}</Text>
            <Text style={[s.tileTitle, { color: theme.text }]}>{t.title}</Text>
            <Text style={[s.tileSub, { color: theme.textMuted }]}>{t.sub}</Text>
          </Pressable>
        </ScanTarget>
      ))}
    </View>
  );

  const journey = (
    <View style={[s.journey, cardStyle]}>
      <View style={s.journeyHead}>
        <Icon name="rewards" size={18} color={theme.accent} />
        <Text style={[s.journeyTitle, { color: theme.text }]}>Your journey</Text>
      </View>
      <Text style={[s.journeySub, { color: theme.textMuted }]}>Keep going, you're doing great!</Text>
      <LinearGradient colors={JOURNEY_WASH} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.map}>
        <Text style={{ fontSize: 40, textAlign: "center", marginBottom: 14 }}>🏔️</Text>
        <View style={s.steps}>
          {journeyLessons.map((l, i) => (
            <React.Fragment key={l.id}>
              {i > 0 ? <View style={[s.conn, { backgroundColor: "#E0DAEE" }]} /> : null}
              <Step kind={l.status === "completed" ? "done" : l.status === "in_progress" ? "current" : "todo"} />
            </React.Fragment>
          ))}
        </View>
      </LinearGradient>
      <View style={[s.progress, { backgroundColor: theme.surface }]}>
        <View style={s.progressChip}><Text style={{ fontSize: 16 }}>⭐</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={[s.progressTitle, { color: theme.text }]}>You're making progress!</Text>
          <Text style={[s.progressBody, { color: theme.textMuted }]}>{lessons.length ? `${doneCount} of ${lessons.length} lessons done — keep going!` : "Let's start your first lesson!"}</Text>
        </View>
      </View>
    </View>
  );

  const reassurance = (
    <View style={[s.reassure, cardStyle]}>
      <View style={s.reassureChip}><Text style={{ fontSize: 16 }}>💜</Text></View>
      <Text style={[s.reassureText, { color: theme.text }]}>You're capable, you're learning, and you're not alone. I'm here for you.</Text>
    </View>
  );

  // Functioning-level density: gate supporting / nice-to-have sections.
  const secondary = a11y.showSecondary;
  const tertiary = a11y.showTertiary;

  if (tablet) {
    return (
      <View>
        {greeting}
        <View style={s.twoCol}>
          <View style={{ flex: 1.25, gap: 14 }}>{hero}{secondary && homework}{secondary && trio}{tertiary && reassurance}</View>
          {tertiary ? <View style={{ flex: 1 }}>{journey}</View> : null}
        </View>
      </View>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      {greeting}{hero}{secondary && homework}{secondary && trio}{tertiary && journey}{tertiary && reassurance}
    </View>
  );
}

function Step({ kind }: { kind: "done" | "current" | "todo" }) {
  if (kind === "done") return <View style={[s.dot, { backgroundColor: C.tealDot }]}><Icon name="check" size={13} color="#fff" strokeWidth={2.6} /></View>;
  if (kind === "current") return <View style={[s.dotLg, { backgroundColor: C.primary }]}><Text style={{ color: "#fff", fontSize: 13 }}>★</Text></View>;
  return <View style={[s.dot, { backgroundColor: "#fff", borderWidth: 2, borderColor: "#E0DAEE" }]} />;
}

const s = StyleSheet.create({
  greetRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  hi: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 30, color: C.ink },
  hiSub: { fontSize: 15, color: C.ink2, marginTop: 4, fontFamily: FONT.body },
  speak: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", marginTop: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.pill, paddingHorizontal: 13, paddingVertical: 8 },
  speakText: { color: C.primary, fontWeight: "700", fontSize: 14 },

  hero: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.card, padding: 20, overflow: "hidden" },
  eyebrow: { fontWeight: "800", fontSize: 11.5, color: C.primary, letterSpacing: 1, marginBottom: 6 },
  heroTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 27, color: C.ink, lineHeight: 32 },
  heroBody: { fontSize: 14.5, color: C.ink2, marginTop: 6, fontFamily: FONT.body },
  heroBtn: { alignSelf: "flex-start", borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 16 },
  heroBtnGrad: { paddingHorizontal: 20, alignItems: "center", justifyContent: "center" },
  heroBtnText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  heroEmoji: { fontSize: 64, marginLeft: 6 },

  homework: { flexDirection: "row", alignItems: "center", gap: 14, borderWidth: 1, borderColor: "#CDEBE4", borderRadius: RADIUS.banner, padding: 16 },
  hwTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.ink },
  hwBody: { fontSize: 13, color: C.ink2, marginTop: 2, fontFamily: FONT.body },
  hwCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.teal, alignItems: "center", justifyContent: "center" },

  trio: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  tileWrap: { flexBasis: "47%", flexGrow: 1 },
  tile: { flex: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.tile, padding: 14, gap: 4, ...shadow(3) },
  tileTitle: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15, color: C.ink, marginTop: 2 },
  tileSub: { fontSize: 11.5, color: C.muted, fontFamily: FONT.body },

  twoCol: { flexDirection: "row", gap: 18, alignItems: "flex-start" },
  journey: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 18, ...shadow(4) },
  journeyHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  journeyTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.ink },
  journeySub: { fontSize: 14, color: C.muted, marginTop: 2, marginBottom: 14, fontFamily: FONT.body },
  map: { borderRadius: RADIUS.tile, padding: 18 },
  steps: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  dotLg: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", ...shadowPurple(6) },
  conn: { flex: 1, height: 3, maxWidth: 36 },
  progress: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.bg, borderRadius: RADIUS.md, padding: 13, marginTop: 12 },
  progressChip: { width: 32, height: 32, borderRadius: 10, backgroundColor: C.tealWash, alignItems: "center", justifyContent: "center" },
  progressTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  progressBody: { fontSize: 12.5, color: C.muted, fontFamily: FONT.body },

  reassure: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 15 },
  reassureChip: { width: 32, height: 32, borderRadius: 10, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  reassureText: { flex: 1, fontSize: 14, color: C.ink2, fontWeight: "600", lineHeight: 20, fontFamily: FONT.body },
});
