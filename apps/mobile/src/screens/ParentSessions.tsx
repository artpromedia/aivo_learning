import { View } from "react-native";
import { api } from "@mobile/shared";
import type { LessonRun, Session, MasteryMap, IEP, Report } from "@mobile/shared";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { SessionList } from "@mobile/components/RoleBits";
import { MobileListRow } from "@mobile/components/mobile-foundation";
import { MetaText, ResultState, ScreenTitle, StatusBadge } from "@mobile/components/mobile-staff-caregiver";

export function ParentSessions() {
  const { navigate, setScreen } = useApp();
  const t = useTranslations("mobile.pages.parentSessions");
  const parentId = useSessionUserId();
  const intent = useRouteIntent("sessions");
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
  const homework = useData<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>(() => (learnerId && canAssignments ? api.listHomework(learnerId) : present<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>([])), [learnerId, canAssignments], []);
  const iep = useData<IEP | undefined>(() => (learnerId && canGoals ? api.getIEPForLearner(learnerId) : present<IEP | undefined>(undefined)), [learnerId, canGoals], undefined as never);
  const reports = useData<Report[]>(() => (learnerId && canReports ? api.listReports(learnerId) : present<Report[]>([])), [learnerId, canReports], []);
  const prefs = useData<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(() => (parentId && canNotifications ? api.getNotificationPreferences(parentId) : present<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(undefined)), [parentId, canNotifications], undefined as never);
  const contextBits = [
    mastery.data?.overallPct != null ? t("masterySummary", { pct: mastery.data.overallPct }) : null,
    homework.data?.length ? t("homeworkSummary", { count: homework.data.length }) : null,
    iep.data?.goals?.length ? t("goalsSummary", { count: iep.data.goals.length }) : null,
    reports.data?.length ? t("reportsSummary", { count: reports.data.length }) : null,
    ((prefs.data as { channels?: { push?: unknown } } | undefined)?.channels?.push ?? prefs.data?.push) ? t("pushOn") : null,
  ].filter(Boolean);

  const openReady = () => {
    if (!ready) return;
    setScreen("learners");
  };

  return (
    <View testID="sessions-root">
      <ScreenTitle
        title={t("title")}
        subtitle={learner ? t("subForLearner", { name: learner.firstName }) : t("sub")}
      />
      <LearnerSwitcher list={learnerList} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!learner} permitted={permitted} loading={loading} sectionKey="sessions">
        {contextBits.length ? <MetaText>{contextBits.join(" · ")}</MetaText> : null}
        {ready ? (
          <MobileListRow
            title={ready.title}
            description={t("queuedWith", { tutor: ready.tutorId.charAt(0).toUpperCase() + ready.tutorId.slice(1) })}
            trailing={<StatusBadge label={t("ready")} tone="ok" />}
            onPress={openReady}
            testID="sessions-ready-row"
          />
        ) : null}
        <ResultState<Session[]> r={sessions} isEmpty={(d) => d.length === 0}>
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
        </ResultState>
      </ScopeGate>
    </View>
  );
}
