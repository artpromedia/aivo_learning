/**
 * Parent holiday-planning assistant entry (WS14) — native twin of the web
 * /holiday/assistant surface, inline on the curriculum hub.
 *
 * Collapsed entry until the parent opts in; opening creates the REAL
 * family-svc session, and a 409 feature_disabled answer renders the
 * labeled disabled state (the client never guesses flags). Approval and
 * activation stay on the HolidayPlanCard / web plan page — the chat can
 * only propose and apply parent-confirmed draft changes with server
 * receipts.
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { useData } from "@mobile/useData";
import { C, FONT, RADIUS } from "@mobile/theme";
import {
  applyParentAssistantProposal,
  createParentAssistantSession,
  getAssistantAvailability,
  getParentAssistantSession,
  sendParentAssistantTurn,
  type AssistantAvailability,
} from "@/lib/api/planning-assistant";
import { PlanningAssistantChat, type AssistantChatApi } from "./PlanningAssistantChat";

export function HolidayAssistantSection({
  learnerId,
  onUpdateContext,
}: {
  learnerId: string;
  /** Opens the canonical learning-context editor (Curriculum tab) when
   *  the pinned context needs confirmation — the chat never re-asks. */
  onUpdateContext?: () => void;
}) {
  const t = useTranslations("parent.holidayAssistant");
  const te = useTranslations("parent.holiday");
  const [open, setOpen] = React.useState(false);
  // Server-resolved availability (kill-switch aware) — flag off, read
  // failed, or still loading → the entry is simply absent, hub unchanged
  // (same behavior as the web's server-rendered gate).
  const availability = useData<AssistantAvailability | null>(
    () => getAssistantAvailability(),
    [],
    null as never,
  );
  const api = React.useMemo<AssistantChatApi>(
    () => ({
      create: () => createParentAssistantSession(learnerId),
      get: (sessionId) => getParentAssistantSession(learnerId, sessionId),
      turn: (sessionId, body) => sendParentAssistantTurn(learnerId, sessionId, body),
      apply: (sessionId, proposalId) => applyParentAssistantProposal(learnerId, sessionId, proposalId),
    }),
    [learnerId],
  );

  if (availability.status !== "success" || !availability.data?.parentWorkflow) return null;

  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={s.entry}
        testID="holiday-assistant-entry"
      >
        <Text style={s.entryText}>✦ {te("assistantEntryCta")}</Text>
      </Pressable>
    );
  }
  return (
    <View style={s.panel} testID="holiday-assistant-panel">
      <View style={s.headRow}>
        <Text style={s.title}>{t("stages.plan")}</Text>
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={s.closeBtn}>
          <Text style={s.closeText}>{t("context.openPlan")}</Text>
        </Pressable>
      </View>
      <Text style={s.note}>{t("context.approvalElsewhere")}</Text>
      <PlanningAssistantChat
        api={api}
        manualLabel={t("context.openPlan")}
        onManual={() => setOpen(false)}
        onUpdateContext={onUpdateContext}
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
