/**
 * Teacher syllabus assistant entry (WS14) — native twin of the web
 * /teacher/syllabus/assistant surface, inline on the syllabus screen.
 *
 * Same REAL family-svc teacher session routes; 409 feature_disabled →
 * labeled disabled state. Publication never happens here: drafts land as
 * NEEDS_REVIEW versions the teacher reviews and publishes through the
 * existing curriculum workflow.
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { useData } from "@mobile/useData";
import { C, FONT, RADIUS } from "@mobile/theme";
import {
  applyTeacherAssistantProposal,
  createTeacherAssistantSession,
  getAssistantAvailability,
  getTeacherAssistantSession,
  sendTeacherAssistantTurn,
  type AssistantAvailability,
} from "@/lib/api/planning-assistant";
import { PlanningAssistantChat, type AssistantChatApi } from "./PlanningAssistantChat";

export function TeacherAssistantSection() {
  const t = useTranslations("teacher.assistant");
  const [open, setOpen] = React.useState(false);
  // Server-resolved availability (kill-switch aware) — flag off, read
  // failed, or still loading → the entry is simply absent (same behavior
  // as the web's server-rendered gate).
  const availability = useData<AssistantAvailability | null>(
    () => getAssistantAvailability(),
    [],
    null as never,
  );
  const api = React.useMemo<AssistantChatApi>(
    () => ({
      create: () => createTeacherAssistantSession({}),
      get: getTeacherAssistantSession,
      turn: sendTeacherAssistantTurn,
      apply: applyTeacherAssistantProposal,
    }),
    [],
  );

  if (availability.status !== "success" || !availability.data?.teacherWorkflow) return null;

  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={s.entry}
        testID="teacher-assistant-entry"
      >
        <Text style={s.entryText}>✦ {t("entryCta")}</Text>
      </Pressable>
    );
  }
  return (
    <View style={s.panel} testID="teacher-assistant-panel">
      <View style={s.headRow}>
        <Text style={s.title}>{t("stages.proposal")}</Text>
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={s.closeBtn}>
          <Text style={s.closeText}>{t("context.openWorkspace")}</Text>
        </Pressable>
      </View>
      <Text style={s.note}>{t("context.neverPublishes")}</Text>
      <Text style={s.note}>{t("sourceIsData")}</Text>
      <PlanningAssistantChat
        api={api}
        manualLabel={t("context.openWorkspace")}
        onManual={() => setOpen(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  entry: {
    minHeight: 44,
    justifyContent: "center",
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: C.primaryBorderLight,
    backgroundColor: C.assistantWash,
    borderRadius: 999,
    paddingHorizontal: 16,
  },
  entryText: { color: C.primaryDeep, fontFamily: FONT.adultBold, fontSize: 13.5 },
  panel: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.lg,
    backgroundColor: C.card,
    padding: 12,
    gap: 8,
  },
  headRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: C.ink, fontFamily: FONT.adultBold, fontSize: 15 },
  closeBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  closeText: { color: C.primaryDeep, fontFamily: FONT.adultBold, fontSize: 12.5 },
  note: { color: C.muted, fontFamily: FONT.adult, fontSize: 11.5 },
});
