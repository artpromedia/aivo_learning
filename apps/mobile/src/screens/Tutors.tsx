import * as React from "react";
import { View, Text, Pressable, StyleSheet, Alert } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, TUTOR_COLOR, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Tutor, LearnerUsageInfo } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { DataState } from "@mobile/components/StateKit";
import { BackToHome } from "@mobile/components/LearnerBits";

/** Design presentation per tutor id: long subject + the stage's surface label. */
const PRESENT: Record<string, { subject: string; surface: string }> = {
  nova: { subject: "subjectNova", surface: "surfaceNova" },
  sage: { subject: "subjectSage", surface: "surfaceSage" },
  spark: { subject: "subjectSpark", surface: "surfaceSpark" },
  chrono: { subject: "subjectChrono", surface: "surfaceChrono" },
  pixel: { subject: "subjectPixel", surface: "surfacePixel" },
  echo: { subject: "subjectEcho", surface: "surfaceEcho" },
  harmony: { subject: "subjectHarmony", surface: "surfaceHarmony" },
  atlas: { subject: "subjectAtlas", surface: "surfaceAtlas" },
  cadence: { subject: "subjectCadence", surface: "surfaceCadence" },
  vigor: { subject: "subjectVigor", surface: "surfaceVigor" },
  lingua: { subject: "subjectLingua", surface: "surfaceLingua" },
  forge: { subject: "subjectForge", surface: "surfaceForge" },
  compass: { subject: "subjectCompass", surface: "surfaceCompass" },
  muse: { subject: "subjectMuse", surface: "surfaceMuse" },
};

export function Tutors({ tablet }: { tablet?: boolean }) {
  const { setScreen, setStageTutor } = useApp();
  const t = useTranslations("mobile.pages.tutors");
  // Roster + lock state come from the shared backend (@/lib/api) for the signed-in learner.
  const { theme } = useLearnerProfile();
  const learnerId = useSessionUserId();
  const r = useData<Tutor[]>(() => api.listTutorsForLearner(learnerId), [learnerId], []);
  // Web parity (StagesClient): the stages page also reads the learner's weekly
  // usage/limits to show remaining learning time. Mirror the read and surface it.
  const usage = useData<LearnerUsageInfo | undefined>(() => api.getLearnerUsage(learnerId), [learnerId], undefined as never);
  const remaining = (usage.data as any)?.remainingSeconds;
  const remainingLabel =
    usage.data && (usage.data as any).usageLimited && typeof remaining === "number"
      ? t("minLeftThisWeek", { min: Math.max(0, Math.round(remaining / 60)) })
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
      Alert.alert(t("alertToldTitle"), t("alertToldBody", { tutor: tutor.name }));
    } else {
      Alert.alert(t("alertFailTitle"), t("alertFailBody"));
    }
  }

  return (
    <View>
      <BackToHome />
      <View style={s.coach}>
        <Text style={{ fontSize: 26 }}>☁️</Text>
        <Text style={s.coachText}>{t("coachPrompt")}</Text>
      </View>
      {remainingLabel ? <Text style={[s.footer, { color: theme.textMuted, marginTop: 0, marginBottom: 12 }]}>⏳ {remainingLabel}</Text> : null}

      <DataState<Tutor[]> r={r}>
        {(tutors) => (
          <View style={s.grid}>
            {tutors.map((tutor) => {
              const meta = PRESENT[tutor.id];
              const color = TUTOR_COLOR[tutor.id] || C.primary;
              return (
                <Pressable
                  key={tutor.id}
                  onPress={() => { if (tutor.unlocked) { setStageTutor(tutor.id); setScreen("stage"); } else { void askParent(tutor); } }}
                  accessibilityRole="button"
                  style={[s.card, { backgroundColor: theme.card, borderColor: theme.cardBorder, width: `${100 / cols - 3}%` }, !tutor.unlocked && { opacity: 0.92 }]}
                >
                  <LinearGradient
                    colors={tutor.unlocked ? [color, color + "CC"] : [C.strokeStrong, C.inkCoolMuted]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.banner}
                  >
                    <Text style={{ fontSize: 22 }}>{tutor.emoji}</Text>
                    <View style={s.surface}><Text style={s.surfaceText}>{meta ? t(meta.surface) : t("start")}</Text></View>
                  </LinearGradient>
                  <View style={{ padding: 12 }}>
                    <Text style={[s.name, { color: theme.text }]}>{tutor.name}</Text>
                    <Text style={[s.subject, { color: theme.textMuted }]} numberOfLines={1}>{meta ? t(meta.subject) : tutor.subject}</Text>
                    <View style={s.meta}>
                      <Text style={[s.metaText, { color: tutor.unlocked ? color : C.slateMutedLight }]}>{tutor.unlocked ? t("start") : asking === tutor.id ? t("asking") : t("askGrownUp")}</Text>
                      <View style={[s.metaBtn, { backgroundColor: tutor.unlocked ? color : C.slateLineSoft }]}>
                        <Icon name={tutor.unlocked ? "chevron" : "lock"} size={13} color={tutor.unlocked ? "#fff" : C.slateMutedLight} />
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </DataState>

      <Text style={[s.footer, { color: theme.textMuted }]}>💡 {t("footerNote")}</Text>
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
