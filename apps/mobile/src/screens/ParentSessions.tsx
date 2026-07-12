import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LessonRun, Session, MasteryMap, IEP, Report } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { LearnerSwitcher, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";
import { SessionList } from "@mobile/components/RoleBits";

export function ParentSessions() {
  const { setScreen } = useApp();
  const parentId = useSessionUserId();
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { roster: learners, list: learnerList, active: learner, setActiveLearnerId } = useGuardianLearners();
  const sessions = useData<Session[]>(() => (learner ? api.listSessions(learner.id) : present<Session[]>([])), [learner?.id], []);
  const runs = useData<LessonRun[]>(() => (learner ? api.listLessonRuns(learner.id) : present<LessonRun[]>([])), [learner?.id], []);
  const ready = runs.data?.find((r) => r.status === "ready");
  const learnerId = learner?.id ?? "";
  // Web parity (caregiver sessions delegate to the shared caregiver surface which
  // also reads mastery, homework, IEP goals, reports and notification prefs).
  const mastery = useData<MasteryMap | undefined>(() => (learnerId ? api.getMasteryMap(learnerId) : present<MasteryMap | undefined>(undefined)), [learnerId], undefined as never);
  const homework = useData<any[]>(() => (learnerId ? (api.listHomework(learnerId) as any) : present<any[]>([])), [learnerId], []);
  const iep = useData<IEP | undefined>(() => (learnerId ? api.getIEPForLearner(learnerId) : present<IEP | undefined>(undefined)), [learnerId], undefined as never);
  const reports = useData<Report[]>(() => (learnerId ? api.listReports(learnerId) : present<Report[]>([])), [learnerId], []);
  const prefs = useData<any>(() => (parentId ? (api.getNotificationPreferences(parentId) as any) : present<any>(undefined)), [parentId], undefined as never);
  const contextBits = [
    (mastery.data as any)?.overallPct != null ? `${(mastery.data as any).overallPct}% mastery` : null,
    homework.data?.length ? `${homework.data.length} homework` : null,
    (iep.data as any)?.goals?.length ? `${(iep.data as any).goals.length} goals` : null,
    reports.data?.length ? `${reports.data.length} reports` : null,
    ((prefs.data as any)?.channels?.push ?? (prefs.data as any)?.push) ? "push on" : null,
  ].filter(Boolean);

  const openReady = () => {
    if (!ready) return;
    setScreen("learners");
  };

  return (
    <View>
      <Text style={s.title}>Sessions</Text>
      <Text style={s.sub}>{learner ? `Live and upcoming learning sessions for ${learner.firstName}.` : "Live and upcoming learning sessions."}</Text>
      <LearnerSwitcher list={learnerList} activeId={learner?.id} onPick={setActiveLearnerId} />
      {contextBits.length ? <Text style={s.strip}>{contextBits.join(" · ")}</Text> : null}
      {ready ? (
        <Pressable onPress={openReady} accessibilityRole="button">
          <Card style={{ marginBottom: 14 }}>
            <View style={s.readyRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.readyTitle}>{ready.title}</Text>
                <Text style={s.readySub}>Queued with {ready.tutorId.charAt(0).toUpperCase() + ready.tutorId.slice(1)}</Text>
              </View>
              <Tag label="Ready" tone="ok" />
            </View>
          </Card>
        </Pressable>
      ) : null}
      <DataState<Session[]> r={sessions} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <SessionList sessions={[...list].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 14 },
  readyRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  readyTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  readySub: { color: C.muted, fontWeight: "600", fontSize: 12.5, marginTop: 2 },
});
