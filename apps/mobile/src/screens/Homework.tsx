import * as React from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { HomeworkAssignment, LearnerEngagement, LessonRun } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations } from "@mobile/i18n";
import { Bob } from "@mobile/components/Bob";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";

const CLOUD = require("@assets/cloud-coach.png");

// Subject → default tutor sku — mirrors apps/web/src/components/learner/HomeworkHelperClient.tsx
// so the mobile homework flow opens the same kind of learning-svc session per detected subject.
const SUBJECT_TUTOR: Record<string, string> = {
  math: "nova",
  ela: "sage",
  reading: "sage",
  writing: "muse",
  science: "spark",
  history: "chrono",
  coding: "pixel",
  social_studies: "atlas",
  arts: "cadence",
  speech: "echo",
  general: "nova",
};
function tutorForSubject(subject?: string): string {
  if (!subject) return "nova";
  return SUBJECT_TUTOR[subject.toLowerCase()] ?? "nova";
}

/**
 * Homework Helper — REAL: a photo (camera/library, base64) or typed text is sent to
 * api.uploadHomework (tutor-svc OCR→adapt), which creates an assignment, then hands off
 * to the tutor stage in HOMEWORK mode. TutorStage runs the canonical Adaptive Lesson
 * Shell (ADR 0004): it prepares its own durable `lesson_sessions` session from the
 * route intent's mode — no session is (or may be) opened here; the retired beat
 * runner's api.startLessonSession pre-open would just leak an unconsumed session.
 * Recent assignments come from api.listHomework.
 */
export function Homework({ tablet }: { tablet?: boolean }) {
  const { navigate } = useApp();
  const t = useTranslations("mobile.pages.homework");
  const { theme, a11y } = useLearnerProfile();
  const learnerId = useSessionUserId();
  const past = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);
  // Web parity (/parent/learners/[learnerId]/homework): the homework page also
  // reads recent lesson runs so guardians see the lessons tied to homework.
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  // Web parity (HomeworkHelperClient): real star balance from family-svc
  // engagement — only rendered once it loads, never a made-up number.
  const eng = useData<LearnerEngagement | undefined>(() => api.getLearnerEngagement(learnerId), [learnerId], undefined as never);
  const [busy, setBusy] = React.useState(false);
  const [typing, setTyping] = React.useState(false);
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const secStyle = [s.secondary, { backgroundColor: theme.card, borderColor: theme.cardBorder, minHeight: a11y.hitTarget }];

  // Hand off to the tutor stage in homework mode with the SAME RouteIntent a
  // /learner/stage/<tutorId>?mode=homework deep link produces (ADR 0021) —
  // TutorStage consumes intent.mode as its useLessonSession mode switch and
  // prepares its own durable shell session (ADR 0004), so nothing is opened here.
  const handoff = (assignment: HomeworkAssignment | undefined) => {
    const tutorId = tutorForSubject(assignment?.detectedSubject ?? assignment?.subject);
    setBusy(false);
    setError(null);
    navigate("stage", {
      intent: navIntent({
        canonicalPath: `/learner/stage/${tutorId}?mode=homework`,
        role: "learner",
        screen: "stage",
        params: { tutorId },
        query: { mode: "homework" },
        mode: "homework",
        parentDestination: "homework",
      }),
      stageTutor: tutorId,
    });
  };
  const sendImage = async (base64?: string, mimeType?: string) => {
    if (!base64) return;
    setBusy(true); setError(null);
    const r = await api.uploadHomework(learnerId, { imageBase64: base64, mimeType: mimeType ?? "image/jpeg" });
    if (r.status !== "success") {
      setBusy(false);
      setError(t("genericError"));
      return;
    }
    await handoff(r.data);
  };
  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { setError(t("cameraAccess")); return; }
    const res = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.6 });
    if (!res.canceled) await sendImage(res.assets[0]?.base64 ?? undefined, res.assets[0]?.mimeType ?? undefined);
  };
  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setError(t("photoAccess")); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.6 });
    if (!res.canceled) await sendImage(res.assets[0]?.base64 ?? undefined, res.assets[0]?.mimeType ?? undefined);
  };
  const sendText = async () => {
    if (!text.trim() || busy) return;
    setBusy(true); setError(null);
    const r = await api.uploadHomework(learnerId, { textInput: text.trim() });
    if (r.status !== "success") {
      setBusy(false);
      setError(t("genericError"));
      return;
    }
    await handoff(r.data);
  };

  return (
    <View>
      <BackToHome />
      <View style={s.center}>
        <Bob source={CLOUD} size={tablet ? 130 : 104} />
        {eng.data ? (
          <View style={[s.starPill, { backgroundColor: theme.card, borderColor: theme.cardBorder }]} accessibilityLabel={t("starsLabel", { stars: eng.data.stars })}>
            <Text style={{ fontSize: 15 }}>⭐</Text>
            <Text style={[s.starPillText, { color: theme.text }]}>{eng.data.stars}</Text>
          </View>
        ) : null}
        <Text style={[s.title, { color: theme.text }, tablet && { fontSize: 30 }]}>{t("title")}</Text>
        <Text style={[s.body, { color: theme.textMuted }]}>{t("body")} 💜</Text>

        {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}

        {busy ? (
          <View style={[s.primary, s.busy, shadowPurple(12)]}><ActivityIndicator color="#fff" /><Text style={s.primaryText}>  {t("working")}</Text></View>
        ) : (
          <Pressable onPress={takePhoto} accessibilityRole="button" style={[s.primary, shadowPurple(12)]}>
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: a11y.hitTarget }]}>
              <Icon name="calendar" size={18} color="#fff" />
              <Text style={s.primaryText}>{t("takePhoto")}</Text>
            </LinearGradient>
          </Pressable>
        )}

        <Pressable onPress={pickPhoto} disabled={busy} accessibilityRole="button" style={secStyle}>
          <Icon name="resources" size={17} color={theme.accent} />
          <Text style={[s.secondaryText, { color: theme.accent }]}>{t("uploadDevice")}</Text>
        </Pressable>
        <Pressable onPress={() => setTyping((v) => !v)} disabled={busy} accessibilityRole="button" style={secStyle}>
          <Icon name="notes" size={17} color={theme.accent} />
          <Text style={[s.secondaryText, { color: theme.accent }]}>{t("typeInstead")}</Text>
        </Pressable>

        {typing ? (
          <View style={{ width: "100%", marginTop: 4 }}>
            <TextInput value={text} onChangeText={setText} editable={!busy} multiline placeholder={t("inputPlaceholder")}
              placeholderTextColor={theme.textMuted} style={[s.input, { backgroundColor: theme.card, borderColor: theme.cardBorder, color: theme.text }]} />
            <Pressable onPress={sendText} disabled={busy || !text.trim()} accessibilityRole="button" style={[s.primary, shadowPurple(12), (busy || !text.trim()) && { opacity: 0.6 }]}>
              <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: a11y.hitTarget }]}>
                <Text style={s.primaryText}>{t("workOnIt")}  →</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}

        <DataStateInline />
      </View>
    </View>
  );

  function DataStateInline() {
    const list = past.data ?? [];
    const lessons = runs.data ?? [];
    if (!list.length && !lessons.length) return null;
    return (
      <View style={{ width: "100%", marginTop: 22 }}>
        {list.length ? (
          <>
            <Text style={[s.recentHead, { color: theme.text }]}>{t("recentHomework")}</Text>
            <View style={{ gap: 10 }}>
              {list.slice(0, 5).map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() =>
                    // Open the assignment-SPECIFIC session screen with the same
                    // intent a /learner/homework/<id> deep link produces.
                    navigate("homework-session", {
                      intent: navIntent({
                        canonicalPath: `/learner/homework/${a.id}`,
                        role: "learner",
                        screen: "homework-session",
                        params: { assignmentId: a.id },
                        parentDestination: "homework",
                      }),
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${a.detectedSubject || a.subject} · ${t("problems", { count: a.problemCount })} · ${a.status}`}
                  style={[s.recentRow, { backgroundColor: theme.card, borderColor: theme.cardBorder, minHeight: a11y.hitTarget }]}
                >
                  <Text style={{ fontSize: 20 }}>📄</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.recentTitle, { color: theme.text }]} numberOfLines={1}>{a.detectedSubject || a.subject} · {t("problems", { count: a.problemCount })}</Text>
                    <Text style={[s.recentMeta, { color: theme.textMuted }]}>{new Date(a.createdAt).toDateString()}</Text>
                  </View>
                  <Text style={[s.recentStatus, { color: a.status === "READY" ? C.teal : theme.textMuted }]}>{a.status}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
        {lessons.length ? (
          <>
            <Text style={[s.recentHead, { color: theme.text, marginTop: list.length ? 18 : 0 }]}>{t("recentLessons")}</Text>
            <View style={{ gap: 10 }}>
              {lessons.slice(0, 5).map((run) => (
                <View key={run.id} style={[s.recentRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                  <Text style={{ fontSize: 20 }}>📚</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.recentTitle, { color: theme.text }]} numberOfLines={1}>{run.title}</Text>
                    <Text style={[s.recentMeta, { color: theme.textMuted }]}>{run.subject.toUpperCase()}</Text>
                  </View>
                  <Text style={[s.recentStatus, { color: run.status === "completed" ? C.teal : theme.textMuted }]}>{run.status.replace("_", " ")}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </View>
    );
  }
}

const s = StyleSheet.create({
  center: { alignItems: "center", maxWidth: 460, width: "100%", alignSelf: "center" },
  starPill: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 6, marginTop: 8 },
  starPillText: { fontWeight: "800", fontSize: 14.5 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 25, color: C.ink, textAlign: "center", marginTop: 4 },
  body: { fontSize: 14.5, color: C.ink2, textAlign: "center", marginTop: 8, marginBottom: 18, lineHeight: 21, fontFamily: FONT.body },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13.5, marginBottom: 12, textAlign: "center" },
  primary: { width: "100%", borderRadius: RADIUS.lg, overflow: "hidden", marginBottom: 12 },
  primaryGrad: { flexDirection: "row", gap: 10, height: 54, alignItems: "center", justifyContent: "center" },
  busy: { flexDirection: "row", height: 54, alignItems: "center", justifyContent: "center", backgroundColor: C.primary },
  primaryText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 17 },
  secondary: { width: "100%", flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.lg, height: 52, marginBottom: 12 },
  secondaryText: { color: C.primary, fontWeight: "800", fontSize: 15 },
  input: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 14, minHeight: 90, fontSize: 15, fontFamily: FONT.body, marginBottom: 12, textAlignVertical: "top" },
  recentHead: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, marginBottom: 10 },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderRadius: RADIUS.lg, padding: 12, ...shadow(2) },
  recentTitle: { fontWeight: "800", fontSize: 14 },
  recentMeta: { fontSize: 12, marginTop: 1 },
  recentStatus: { fontWeight: "800", fontSize: 11.5 },
});
