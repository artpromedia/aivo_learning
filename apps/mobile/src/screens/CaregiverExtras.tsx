import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { IEP, MasteryMap, Session, Report } from "@mobile/shared";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { LearnerSwitcher, ScopeGate, useGuardianLearners, type ScopedLearners } from "@mobile/components/LearnerPicker";
import { CaregiverIepAdvisory } from "@mobile/screens/CaregiverIepAdvisory";

/**
 * Shared caregiver-scope reads. The web caregiver surface (CaregiverViews.tsx)
 * loads the learner's mastery map, scheduled sessions, shared reports and the
 * caregiver's notification preferences to drive the various caregiver views;
 * we mirror the same reads here so the phone shows a consistent context strip
 * (mastery %, session/report counts) above the per-screen list. Every read is
 * keyed on the EXPLICITLY selected learner (canonical resolver — no silent
 * first-grant pin, PR3-P1-07) and gated on the caregiver's live effective
 * permission for that domain.
 */
function useCaregiverContext(scoped: ScopedLearners, userId: string) {
  const learnerId = scoped.active?.id ?? "";
  const canProgress = scoped.can("caregiver.progress.view");
  const canSchedule = scoped.can("caregiver.schedule.view");
  const canReports = scoped.can("caregiver.reports.view");
  const canNotifications = scoped.can("caregiver.notifications.receive");
  const mastery = useData<MasteryMap | undefined>(
    () => (learnerId && canProgress ? api.getMasteryMap(learnerId) : present<MasteryMap | undefined>(undefined)),
    [learnerId, canProgress],
    undefined as never,
  );
  const sessions = useData<Session[]>(
    () => (learnerId && canSchedule ? api.listSessions(learnerId) : present<Session[]>([])),
    [learnerId, canSchedule],
    [],
  );
  const reports = useData<Report[]>(
    () => (learnerId && canReports ? api.listReports(learnerId) : present<Report[]>([])),
    [learnerId, canReports],
    [],
  );
  const prefs = useData<any>(
    () => (userId && canNotifications ? (api.getNotificationPreferences(userId) as any) : present<any>(undefined)),
    [userId, canNotifications],
    undefined as never,
  );
  const skills = ((mastery.data as any)?.skills ?? (mastery.data as any)?.subjects ?? []) as any[];
  const masteryPct = skills.length
    ? Math.round(skills.reduce((sum, sk) => sum + (Number(sk.mastery ?? sk.level ?? sk.score) || 0), 0) / skills.length)
    : null;
  const digest = (prefs.data as any)?.channels?.email ?? (prefs.data as any)?.email ?? null;
  return {
    masteryPct,
    sessionCount: sessions.data?.length ?? 0,
    reportCount: reports.data?.length ?? 0,
    emailDigest: digest,
  };
}

/** Small context strip mirroring the web caregiver scope reads. */
function CaregiverContextStrip({ ctx }: { ctx: ReturnType<typeof useCaregiverContext> }) {
  const bits = [
    ctx.masteryPct != null ? `${ctx.masteryPct}% mastery` : null,
    ctx.sessionCount ? `${ctx.sessionCount} session${ctx.sessionCount === 1 ? "" : "s"}` : null,
    ctx.reportCount ? `${ctx.reportCount} report${ctx.reportCount === 1 ? "" : "s"}` : null,
    ctx.emailDigest ? "email digest on" : null,
  ].filter(Boolean);
  if (bits.length === 0) return null;
  return <Text style={s.strip}>{bits.join(" · ")}</Text>;
}

/** Caregiver → learner assignments (web parity: CaregiverAssignmentsView → api.listHomework). */
export function CaregiverAssignments() {
  const { currentUser } = useApp();
  const intent = typeof useRouteIntent === "function" ? useRouteIntent("assignments") : null;
  const t = useTranslations("mobile.caregiverExtras");
  const scoped = useGuardianLearners({ permission: "caregiver.assignments.view" });
  const { list, active, activeId, setActiveLearnerId, mustChoose, noAccess, loading, permitted, scope, can } = scoped;
  const id = active?.id ?? "";
  const requestedAssignmentId = intent?.params.assignmentId;
  const requestedLearnerId = intent?.params.learnerId;
  const canAssignments = can("caregiver.assignments.view");
  const ctx = useCaregiverContext(scoped, currentUser?.userId ?? "");
  const scopedId = requestedLearnerId ?? id;
  const hw = useData<any[]>(
    () => (scopedId && canAssignments ? (api.listHomework(scopedId) as any) : present<any[]>([])),
    [scopedId, canAssignments],
    [],
  );
  return (
    <View>
      <Text style={s.title}>{t("assignmentsTitle")}</Text>
      <Text style={s.sub}>{t("assignmentsSub")}</Text>
      <LearnerSwitcher list={list} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!active} permitted={permitted} loading={loading} sectionKey="assignments">
        <CaregiverContextStrip ctx={ctx} />
        <DataState<any[]> r={hw} isEmpty={(d) => !d || d.length === 0}>
          {(items) => (
            <View style={{ gap: 10 }}>
              {items.filter((a) => !requestedAssignmentId || a.id === requestedAssignmentId).map((a) => (
                <Card key={a.id}>
                  <Text style={s.itemTitle}>{a.title ?? t("assignmentFallback")}</Text>
                  <Text style={s.itemSub}>{[a.subject, a.dueDate ? t("due", { date: a.dueDate }) : null].filter(Boolean).join(" · ")}</Text>
                </Card>
              ))}
            </View>
          )}
        </DataState>
      </ScopeGate>
    </View>
  );
}

/** Caregiver → learner IEP goals (web parity: CaregiverGoalsView → api.getIEPForLearner). */
export function CaregiverGoals() {
  const { currentUser } = useApp();
  const t = useTranslations("mobile.caregiverExtras");
  const scoped = useGuardianLearners({ permission: "caregiver.goals.view" });
  const { list, active, activeId, setActiveLearnerId, mustChoose, noAccess, loading, permitted, scope, can } = scoped;
  const id = active?.id ?? "";
  const canGoals = can("caregiver.goals.view");
  const ctx = useCaregiverContext(scoped, currentUser?.userId ?? "");
  const iep = useData<IEP | undefined>(
    () => (id && canGoals ? api.getIEPForLearner(id) : present<IEP | undefined>(undefined)),
    [id, canGoals],
    undefined as never,
  );
  const goals = ((iep.data as any)?.goals ?? []) as any[];
  return (
    <View>
      <Text style={s.title}>{t("goalsTitle")}</Text>
      <Text style={s.sub}>{t("goalsSub")}</Text>
      <LearnerSwitcher list={list} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!active} permitted={permitted} loading={loading} sectionKey="goals">
        <CaregiverContextStrip ctx={ctx} />
        <DataState<IEP | undefined> r={iep} isEmpty={() => goals.length === 0}>
          {() => (
            <View style={{ gap: 10 }}>
              {goals.map((g) => (
                <Card key={g.id}>
                  <Text style={s.itemTitle}>{g.title ?? g.area ?? t("goalFallback")}</Text>
                  <Text style={s.itemSub}>{[g.area, typeof g.progressPct === "number" ? `${g.progressPct}%` : null].filter(Boolean).join(" · ")}</Text>
                </Card>
              ))}
            </View>
          )}
        </DataState>
        {/* ADR-0010 advisory participation (observation composer +
            acknowledgement). Lived on the legacy caregiver home; the goals
            surface is its home now — web parity: caregiver/goals mounts the
            same composer. */}
        {id ? <CaregiverIepAdvisory learnerId={id} /> : null}
      </ScopeGate>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
  itemTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  itemSub: { fontSize: 12.5, color: C.muted, marginTop: 3 },
});
