import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { MasteryMap, LessonRun } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations, type TFn } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { BackToHome } from "@mobile/components/LearnerBits";

const SUBJECT_META: Record<string, { emoji: string; name: string }> = {
  math: { emoji: "🔢", name: "subjectMath" },
  ela: { emoji: "📖", name: "subjectEla" },
  science: { emoji: "🔬", name: "subjectScience" },
  history: { emoji: "🗺️", name: "subjectHistory" },
  coding: { emoji: "💻", name: "subjectCoding" },
  speech: { emoji: "💬", name: "subjectSpeech" },
};
const LEVEL_LABEL: Record<string, string> = { new: "levelNew", building: "levelBuilding", on_grade: "levelOnGrade", advanced: "levelAdvanced" };
const STATUS_LABEL: Record<string, string> = { completed: "statusCompleted", in_progress: "statusInProgress", ready: "statusReady" };
const color = (v: number) => (v >= 75 ? C.teal : v >= 60 ? C.blue : v >= 40 ? C.amber : C.pink);
const subjEmoji = (sub: string) => SUBJECT_META[sub]?.emoji ?? "📚";
const whenLabel = (t: TFn, iso?: string) => {
  if (!iso) return "";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? t("today") : days === 1 ? t("yesterday") : t("daysAgo", { days });
};

/** Learner gradebook — REAL: mastery (getMasteryMap) + recent lessons (listLessonRuns). */
export function Gradebook({ tablet }: { tablet?: boolean }) {
  const { theme } = useLearnerProfile();
  const {  } = useApp();
  const t = useTranslations("mobile.pages.gradebook");
  const learnerId = useSessionUserId();
  const mastery = useData<MasteryMap | undefined>(() => api.getMasteryMap(learnerId), [learnerId], undefined as never);
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  const card = { backgroundColor: theme.card, borderColor: theme.cardBorder };

  const masteryCard = (
    <DataState<MasteryMap | undefined> r={mastery} isEmpty={(d) => !d || d.bySubject.length === 0}>
      {(m) => (
        <View style={[s.listCard, card]}>
          <Text style={[s.head, { color: theme.text }]}>{t("masteryBySubject")}</Text>
          {m!.bySubject.map((sub, i) => (
            <View key={sub.subject} style={[s.row, i < m!.bySubject.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.cardBorder }]}>
              <Text style={{ fontSize: 22 }}>{subjEmoji(sub.subject)}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={[s.name, { color: theme.text }]}>{SUBJECT_META[sub.subject]?.name ? t(SUBJECT_META[sub.subject]!.name) : sub.subject}</Text>
                  <Text style={[s.pct, { color: color(sub.pct) }]}>{sub.pct}%</Text>
                </View>
                <Text style={[s.level, { color: theme.textMuted }]}>{LEVEL_LABEL[sub.level] ? t(LEVEL_LABEL[sub.level]!) : sub.level}</Text>
                <View style={[s.track, { backgroundColor: theme.surface }]}><View style={[s.fill, { width: `${sub.pct}%`, backgroundColor: color(sub.pct) }]} /></View>
              </View>
            </View>
          ))}
        </View>
      )}
    </DataState>
  );

  const recentCard = (
    <DataState<LessonRun[]> r={runs} isEmpty={(d) => !d || d.length === 0}>
      {(list) => {
        const recent = [...list]
          .filter((lr) => lr.status !== "ready")
          .sort((a, b) => (b.completedAt ?? b.startedAt ?? "").localeCompare(a.completedAt ?? a.startedAt ?? ""))
          .slice(0, 5);
        return (
          <View style={[s.listCard, card]}>
            <Text style={[s.head, { color: theme.text }]}>{t("recentWork")}</Text>
            {recent.map((lr, i) => (
              <View key={lr.id} style={[s.recentRow, i < recent.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.cardBorder }]}>
                <Text style={{ fontSize: 20 }}>{subjEmoji(lr.subject)}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.name, { color: theme.text }]} numberOfLines={1}>{lr.title}</Text>
                  <Text style={[s.level, { color: theme.textMuted }]}>{whenLabel(t, lr.completedAt ?? lr.startedAt)}</Text>
                </View>
                <View style={[s.scorePill, { backgroundColor: theme.surface }]}><Text style={[s.scoreText, { color: theme.accent }]}>{STATUS_LABEL[lr.status] ? t(STATUS_LABEL[lr.status]!) : lr.status}</Text></View>
              </View>
            ))}
          </View>
        );
      }}
    </DataState>
  );

  return (
    <View>
      <BackToHome />
      <Text style={[s.title, { color: theme.text }]}>{t("myGrades")} 📊</Text>
      <Text style={[s.sub, { color: theme.textMuted }]}>{t("growingSub")}</Text>
      {tablet ? (
        <View style={{ flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
          <View style={{ flex: 1.3, minWidth: 0 }}>{masteryCard}</View>
          <View style={{ flex: 1, minWidth: 0 }}>{recentCard}</View>
        </View>
      ) : (
        <View style={{ gap: 14 }}>{masteryCard}{recentCard}</View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24 },
  sub: { fontSize: 13.5, marginTop: 3, marginBottom: 16, fontFamily: FONT.body, fontWeight: "600" },
  listCard: { borderWidth: 1, borderRadius: RADIUS.card, padding: 16, ...shadow(2) },
  head: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  name: { fontWeight: "800", fontSize: 14.5 },
  level: { fontSize: 12, fontWeight: "600", marginTop: 1 },
  pct: { fontWeight: "800", fontSize: 14 },
  track: { height: 8, borderRadius: 999, marginTop: 8, overflow: "hidden" },
  fill: { height: 8, borderRadius: 999 },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  scorePill: { borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6 },
  scoreText: { fontWeight: "800", fontSize: 13.5 },
});
