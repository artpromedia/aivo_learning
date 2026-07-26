import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, HERO_WASH, HOMEWORK_WASH, JOURNEY_WASH, shadow, shadowPurple } from "@mobile/theme";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { api } from "@mobile/shared";
import type { Learner, LessonRun } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations, type TFn } from "@mobile/i18n";
import { homeWaveEnabled } from "@mobile/homeFlags";
import { resolveLearnerMission } from "@/components/home/contract";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { speak } from "@mobile/speak";
import { Bob } from "@mobile/components/Bob";
import { Icon } from "@mobile/icons";

const CLOUD = require("@assets/cloud-coach.png");

/**
 * Quick-tile trio. Ids and emoji are structural (screen ids + signifiers);
 * every user-visible string resolves through the catalog — the previous
 * hardcoded English here shipped untranslated to every locale.
 */
const trioTiles = (t: TFn) => [
  { id: "tutors", emoji: "📚", title: t("tiles.tutorsTitle"), sub: t("tiles.tutorsSub") },
  { id: "rewards", emoji: "🏆", title: t("tiles.rewardsTitle"), sub: t("tiles.rewardsSub") },
  { id: "calm", emoji: "🫧", title: t("tiles.calmTitle"), sub: t("tiles.calmSub") },
];

export function LearnerHome({ tablet }: { tablet?: boolean }) {
  const { setScreen, setStageTutor } = useApp();
  const { theme, a11y, audioFirst } = useLearnerProfile();
  // Web learner home quick-card parity: the 📝 Quizzes tile uses the same
  // learner.quizzes.homeTitle/homeBody catalog keys as apps/web/src/app/learner/page.tsx.
  const tq = useTranslations("learner.quizzes");
  const t = useTranslations("mobile.pages.learnerHome");
  const learnerId = useSessionUserId();
  const learner = useData<Learner | undefined>(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  // Localized fallback address (never a hardcoded English "friend") until the
  // real first name resolves.
  const name = learner.data?.firstName ?? t("friendFallback");
  // Continue Quest = the in-progress lesson (else the next "ready"); journey = the lesson sequence.
  const lessons = runs.data ?? [];
  // W3 (board 1h): the shared web/native mission resolver replaces the ad-hoc
  // find pair — behavior-identical ("continue" → in-progress run, "start" →
  // ready run, no run → tutor chooser via the undefined-run branch below).
  const continueLesson = homeWaveEnabled("w3")
    ? resolveLearnerMission(lessons).run
    : lessons.find((l) => l.status === "in_progress") ?? lessons.find((l) => l.status === "ready");
  const journeyLessons = lessons.slice(0, 4);
  const doneCount = lessons.filter((l) => l.status === "completed").length;
  const startLesson = (l?: LessonRun) => { if (l) { setStageTutor(l.tutorId); setScreen("stage"); } else { setScreen("tutors"); } };
  const hit = a11y.hitTarget;
  const cardStyle = { backgroundColor: theme.card, borderColor: theme.cardBorder };
  // Spoken aloud by TTS as well as shown — a hardcoded English sentence here
  // meant the read-aloud support spoke English to every learner.
  const GREETING = t("spokenGreeting", { name });

  // Audio-first: read the greeting aloud when the home opens.
  React.useEffect(() => { if (audioFirst) speak(GREETING); }, [audioFirst]);

  const greeting = (
    <View style={[s.greetRow, tablet && { marginBottom: 20 }]}>
      <View style={{ flex: 1 }}>
        <Text style={[s.hi, { color: theme.text }, tablet && { fontSize: 40 }]}>{t("greeting", { name })}</Text>
        <Text style={[s.hiSub, { color: theme.textMuted }]}>{t("cloudIntro")}</Text>
        <Pressable onPress={() => speak(GREETING)} accessibilityRole="button"
          style={[s.speak, cardStyle, audioFirst && { backgroundColor: theme.accent, borderColor: theme.accent }, { minHeight: Math.min(hit, 52) }]}>
          <Icon name="mic" size={audioFirst ? 17 : 14} color={audioFirst ? "#fff" : theme.accent} />
          <Text style={[s.speakText, { color: audioFirst ? "#fff" : theme.accent }, audioFirst && { fontSize: 15 }]}>{audioFirst ? t("listen") : t("hearMeSpeak")}</Text>
        </Pressable>
      </View>
      <Bob source={CLOUD} size={tablet ? 120 : 92} />
    </View>
  );

  const hero = (
    <LinearGradient colors={HERO_WASH} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { borderColor: theme.cardBorder }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.eyebrow}>{t("nextStep")}</Text>
        <Text style={[s.heroTitle, tablet && { fontSize: 32 }]}>{continueLesson ? continueLesson.title : t("startNewLesson")}</Text>
        <Text style={s.heroBody}>{continueLesson ? t("onARoll") : t("pickATutor")}</Text>
        <ScanTarget onActivate={() => startLesson(continueLesson)} label={t("continueLessonA11y")} radius={14} style={{ alignSelf: "flex-start" }}>
          <Pressable onPress={() => startLesson(continueLesson)} accessibilityRole="button" style={[s.heroBtn, shadowPurple(10)]}>
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.heroBtnGrad, { minHeight: hit }]}>
              <Text style={s.heroBtnText}>{continueLesson ? t("continueQuest") : t("browseTutors")}</Text>
            </LinearGradient>
          </Pressable>
        </ScanTarget>
      </View>
      <Text style={s.heroEmoji}>📖</Text>
    </LinearGradient>
  );

  const homework = (
    <ScanTarget onActivate={() => setScreen("homework")} label={t("homeworkHelper")} radius={RADIUS.banner}>
      <Pressable onPress={() => setScreen("homework")} accessibilityRole="button">
        <LinearGradient colors={HOMEWORK_WASH} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.homework, { minHeight: hit }]}>
          <Text style={{ fontSize: 30 }}>📸</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.hwTitle}>{t("homeworkHelper")}</Text>
            <Text style={s.hwBody}>{t("homeworkSub")}</Text>
          </View>
          <View style={s.hwCircle}><Icon name="chevron" size={18} color="#fff" /></View>
        </LinearGradient>
      </Pressable>
    </ScanTarget>
  );

  // Quick tiles — mirrors the web learner home quick cards; the 📝 Quizzes tile
  // deep-links into the native quiz list (web: /learner/quizzes).
  const TRIO = trioTiles(t);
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
        <Text style={[s.journeyTitle, { color: theme.text }]}>{t("yourJourney")}</Text>
      </View>
      <Text style={[s.journeySub, { color: theme.textMuted }]}>{t("keepGoing")}</Text>
      <LinearGradient colors={JOURNEY_WASH} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.map}>
        <Text style={{ fontSize: 40, textAlign: "center", marginBottom: 14 }}>🏔️</Text>
        <View style={s.steps}>
          {journeyLessons.map((l, i) => (
            <React.Fragment key={l.id}>
              {i > 0 ? <View style={[s.conn, { backgroundColor: C.primaryBorderSoft }]} /> : null}
              <Step kind={l.status === "completed" ? "done" : l.status === "in_progress" ? "current" : "todo"} />
            </React.Fragment>
          ))}
        </View>
      </LinearGradient>
      <View style={[s.progress, { backgroundColor: theme.surface }]}>
        <View style={s.progressChip}><Text style={{ fontSize: 16 }}>⭐</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={[s.progressTitle, { color: theme.text }]}>{t("makingProgress")}</Text>
          <Text style={[s.progressBody, { color: theme.textMuted }]}>{lessons.length ? t("lessonsDone", { done: doneCount, total: lessons.length }) : t("firstLesson")}</Text>
        </View>
      </View>
    </View>
  );

  const reassurance = (
    <View style={[s.reassure, cardStyle]}>
      <View style={s.reassureChip}><Text style={{ fontSize: 16 }}>💜</Text></View>
      <Text style={[s.reassureText, { color: theme.text }]}>{t("encouragement")}</Text>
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
  return <View style={[s.dot, { backgroundColor: "#fff", borderWidth: 2, borderColor: C.primaryBorderSoft }]} />;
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

  homework: { flexDirection: "row", alignItems: "center", gap: 14, borderWidth: 1, borderColor: C.successBorderTint, borderRadius: RADIUS.banner, padding: 16 },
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
