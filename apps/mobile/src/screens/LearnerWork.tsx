import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, ScratchPadHistory } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { LearnerSwitcher, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { DataState } from "@mobile/components/StateKit";
import { useTranslations } from "@mobile/i18n";

/**
 * Scratch pad work review (parent/teacher) — REAL: getScratchPadHistory for
 * the learner. Shows mode, prompt, status, latest feedback, and recognition
 * confidence; mirrors web /parent/learners/[learnerId]/work.
 */
export function LearnerWork() {
  const t = useTranslations("scratchPadReview");
  const {  } = useApp();
  const guardianId = useSessionUserId();
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { roster: learners, list: learnerList, active: learner, setActiveLearnerId } = useGuardianLearners();
  const r = useData<ScratchPadHistory | undefined>(
    () => (learner ? api.getScratchPadHistory(learner.id) : present<ScratchPadHistory | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("parentIntro")}</Text>
      <LearnerSwitcher list={learnerList} activeId={learner?.id} onPick={setActiveLearnerId} />
      <DataState<ScratchPadHistory | undefined> r={r} isEmpty={(d) => !d || d.history.length === 0}>
        {(data) => (
          <View accessibilityRole="list">
            {data!.history.map((entry) => (
              <View key={entry.session.id} style={s.card} accessibilityLabel={`${t(`modes.${entry.session.mode}`)} — ${t(`status.${entry.session.status}`)}`}>
                <View style={s.row}>
                  <Text style={s.mode}>{t(`modes.${entry.session.mode}`)}</Text>
                  <Text style={s.status}>{t(`status.${entry.session.status}`)}</Text>
                </View>
                {entry.session.prompt ? <Text style={s.prompt}>{entry.session.prompt}</Text> : null}
                {entry.session.tutorKey ? <Text style={s.meta}>{entry.session.tutorKey} · {entry.session.subjectId}</Text> : null}
                {entry.recognitionSummary ? (
                  <Text style={s.meta}>
                    {t("recognition")}: {t(`confidence.${entry.recognitionSummary.confidenceBand}`)}
                  </Text>
                ) : null}
                {entry.latestFeedback ? (
                  <View style={s.feedback}>
                    <Text style={s.feedbackActor}>{t(`actors.${entry.latestFeedback.actorType}`)}</Text>
                    <Text style={s.feedbackText}>{entry.latestFeedback.feedbackText}</Text>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  card: { backgroundColor: C.card, borderRadius: RADIUS.lg, padding: 14, marginBottom: 12 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  mode: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 15, color: C.ink },
  status: { fontSize: 11, fontWeight: "800", color: C.primary, textTransform: "uppercase" },
  prompt: { fontSize: 13, color: C.muted, marginTop: 4 },
  meta: { fontSize: 12, color: C.muted, marginTop: 4 },
  feedback: { backgroundColor: C.bg, borderRadius: RADIUS.md, padding: 10, marginTop: 8 },
  feedbackActor: { fontSize: 11, fontWeight: "800", color: C.primary, textTransform: "uppercase" },
  feedbackText: { fontSize: 13, color: C.ink, marginTop: 2 },
});
