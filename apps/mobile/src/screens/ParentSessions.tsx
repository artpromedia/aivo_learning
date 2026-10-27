import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LessonRun, Session, MasteryMap, IEP, Report } from "@mobile/shared";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";
import { SessionList } from "@mobile/components/RoleBits";

export function ParentSessions() {
  const { navigate, setScreen } = useApp();
  const t = useTranslations("mobile.pages.parentSessions");
  const parentId = useSessionUserId();
  const intent = typeof useRouteIntent === "function" ? useRouteIntent("sessions") : null;
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { scope, list: learnerList, active: learner, activeId, setActiveLearnerId, mustChoose, noAccess, loading, permitted, can } =
    useGuardianLearners({ permission: "caregiver.schedule.view" });
  const requestedLearnerId = intent?.params.learnerId;
  const requestedSessionId = intent?.params.sessionId;
  const learnerId = requestedLearnerId ?? learner?.id ?? "";
  // Per-domain caregiver authority (parents own the roster ⇒ every `can` is
  // true). Each read is gated on its OWN key so a suspended/narrowed grant
  // stops the API call BEFORE it is made — not merely hidden after the fetch.
  const canSchedule = permitted;
  const canProgress = can("caregiver.progress.view");
  const canAssignments = can("caregiver.assignments.view");
  const canGoals = can("caregiver.goals.view");
  const canReports = can("caregiver.reports.view");
  const canNotifications = can("caregiver.notifications.receive");
  const sessions = useData<Session[]>(() => (learnerId && canSchedule ? api.listSessions(learnerId) : present<Session[]>([])), [learnerId, canSchedule], []);
  const runs = useData<LessonRun[]>(() => (learnerId && canSchedule ? api.listLessonRuns(learnerId) : present<LessonRun[]>([])), [learnerId, canSchedule], []);
  const ready = runs.data?.find((r) => r.status === "ready");
  // Web parity (caregiver sessions delegate to the shared caregiver surface which
  // also reads mastery, homework, IEP goals, reports and notification prefs) —
  // each gated on the caregiver's real permission for that domain.
  const mastery = useData<MasteryMap | undefined>(() => (learnerId && canProgress ? api.getMasteryMap(learnerId) : present<MasteryMap | undefined>(undefined)), [learnerId, canProgress], undefined as never);
  const homework = useData<any[]>(() => (learnerId && canAssignments ? (api.listHomework(learnerId) as any) : present<any[]>([])), [learnerId, canAssignments], []);
  const iep = useData<IEP | undefined>(() => (learnerId && canGoals ? api.getIEPForLearner(learnerId) : present<IEP | undefined>(undefined)), [learnerId, canGoals], undefined as never);
  const reports = useData<Report[]>(() => (learnerId && canReports ? api.listReports(learnerId) : present<Report[]>([])), [learnerId, canReports], []);
  const prefs = useData<any>(() => (parentId && canNotifications ? (api.getNotificationPreferences(parentId) as any) : present<any>(undefined)), [parentId, canNotifications], undefined as never);
  const contextBits = [
    (mastery.data as any)?.overallPct != null ? t("masterySummary", { pct: (mastery.data as any).overallPct }) : null,
    homework.data?.length ? t("homeworkSummary", { count: homework.data.length }) : null,
    (iep.data as any)?.goals?.length ? t("goalsSummary", { count: (iep.data as any).goals.length }) : null,
    reports.data?.length ? t("reportsSummary", { count: reports.data.length }) : null,
    ((prefs.data as any)?.channels?.push ?? (prefs.data as any)?.push) ? t("pushOn") : null,
  ].filter(Boolean);

  const openReady = () => {
    if (!ready) return;
    setScreen("learners");
  };

  return (
    <View testID="sessions-root">
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{learner ? t("subForLearner", { name: learner.firstName }) : t("sub")}</Text>
      <LearnerSwitcher list={learnerList} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!learner} permitted={permitted} loading={loading} sectionKey="sessions">
        {contextBits.length ? <Text style={s.strip}>{contextBits.join(" · ")}</Text> : null}
        {ready ? (
          <Pressable onPress={openReady} accessibilityRole="button">
            <Card style={{ marginBottom: 14 }}>
              <View style={s.readyRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.readyTitle}>{ready.title}</Text>
                  <Text style={s.readySub}>{t("queuedWith", { tutor: ready.tutorId.charAt(0).toUpperCase() + ready.tutorId.slice(1) })}</Text>
                </View>
                <Tag label={t("ready")} tone="ok" />
              </View>
            </Card>
          </Pressable>
        ) : null}
        <DataState<Session[]> r={sessions} isEmpty={(d) => !d || d.length === 0}>
          {(list) => (
            <SessionList
              sessions={[...list].filter((item) => !requestedSessionId || item.id === requestedSessionId).sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))}
              onOpen={(e) =>
                navigate("session-review", {
                  detail: { kind: "learner", id: learnerId, title: learner?.firstName ?? "" },
                  intent: navIntent({
                    canonicalPath: `/parent/learners/${learnerId}/sessions/${encodeURIComponent(e.id)}`,
                    role: "parent",
                    screen: "session-review",
                    params: { learnerId, sessionId: e.id },
                    parentDestination: "sessions",
                  }),
                })
              }
            />
          )}
        </DataState>
      </ScopeGate>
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
