import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { IEP, MasteryMap, Session, Report } from "@mobile/shared";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { MobileCard } from "@mobile/components/mobile-foundation";
import { ResultState, ScreenTitle } from "@mobile/components/mobile-staff-caregiver";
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
  const prefs = useData<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(
    () => (userId && canNotifications ? api.getNotificationPreferences(userId) : present<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(undefined)),
    [userId, canNotifications],
    undefined as never,
  );
  type LegacySkill = { mastery?: unknown; level?: unknown; score?: unknown };
  const skills = (mastery.data?.skills ?? (mastery.data as { subjects?: LegacySkill[] } | undefined)?.subjects ?? []) as LegacySkill[];
  const masteryValues = skills.map((skill) => skill.mastery ?? skill.level ?? skill.score)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const masteryPct = masteryValues.length
    ? Math.round(masteryValues.reduce((sum, value) => sum + value, 0) / masteryValues.length)
    : null;
  const digest = (prefs.data as { channels?: { email?: unknown } } | undefined)?.channels?.email ?? prefs.data?.email ?? null;
  return {
    masteryPct,
    sessionCount: sessions.status === "success" && Array.isArray(sessions.data) ? sessions.data.length : null,
    reportCount: reports.status === "success" && Array.isArray(reports.data) ? reports.data.length : null,
    emailDigest: digest,
  };
}

/** Small context strip mirroring the web caregiver scope reads. */
function CaregiverContextStrip({ ctx }: { ctx: ReturnType<typeof useCaregiverContext> }) {
  const bits = [
    ctx.masteryPct != null ? `${ctx.masteryPct}% mastery` : null,
    ctx.sessionCount != null && ctx.sessionCount > 0 ? `${ctx.sessionCount} session${ctx.sessionCount === 1 ? "" : "s"}` : null,
    ctx.reportCount != null && ctx.reportCount > 0 ? `${ctx.reportCount} report${ctx.reportCount === 1 ? "" : "s"}` : null,
    ctx.emailDigest ? "email digest on" : null,
  ].filter(Boolean);
  if (bits.length === 0) return null;
  return <Text style={s.strip}>{bits.join(" · ")}</Text>;
}

/** Caregiver → learner assignments (web parity: CaregiverAssignmentsView → api.listHomework). */
export function CaregiverAssignments() {
  const { currentUser } = useApp();
  const intent = useRouteIntent("assignments");
  const t = useTranslations("mobile.caregiverExtras");
  const scoped = useGuardianLearners({ permission: "caregiver.assignments.view" });
  const { list, active, activeId, setActiveLearnerId, mustChoose, noAccess, loading, grantsError, effectiveLoading, effectiveError, retry, permitted, scope, can } = scoped;
  const id = active?.id ?? "";
  const requestedAssignmentId = intent?.params.assignmentId;
  const requestedLearnerId = intent?.params.learnerId;
  const canAssignments = can("caregiver.assignments.view");
  const ctx = useCaregiverContext(scoped, currentUser?.userId ?? "");
  const scopedId = requestedLearnerId ?? id;
  const hw = useData<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>(
    () => (scopedId && canAssignments ? api.listHomework(scopedId) : present<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>([])),
    [scopedId, canAssignments],
    [],
  );
  return (
    <View>
      <ScreenTitle title={t("assignmentsTitle")} subtitle={t("assignmentsSub")} />
      <LearnerSwitcher list={list} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!active} permitted={permitted} loading={loading} grantsError={grantsError} effectiveLoading={effectiveLoading} effectiveError={effectiveError} onRetry={retry} sectionKey="assignments">
        <CaregiverContextStrip ctx={ctx} />
        <ResultState<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>> r={hw} isEmpty={(d) => !d || d.length === 0}>
          {(items) => (
            <View style={{ gap: SPACE.sm }}>
              {items.filter((a) => !requestedAssignmentId || a.id === requestedAssignmentId).map((a: typeof items[number] & { title?: string; dueDate?: string }) => (
                <MobileCard key={a.id}>
                  <Text style={s.itemTitle}>{a.title ?? t("assignmentFallback")}</Text>
                  <Text style={s.itemSub}>{[a.subject, a.dueDate ? t("due", { date: a.dueDate }) : null].filter(Boolean).join(" · ")}</Text>
                </MobileCard>
              ))}
            </View>
          )}
        </ResultState>
      </ScopeGate>
    </View>
  );
}

/** Caregiver → learner IEP goals (web parity: CaregiverGoalsView → api.getIEPForLearner). */
export function CaregiverGoals() {
  const { currentUser } = useApp();
  const t = useTranslations("mobile.caregiverExtras");
  const scoped = useGuardianLearners({ permission: "caregiver.goals.view" });
  const { list, active, activeId, setActiveLearnerId, mustChoose, noAccess, loading, grantsError, effectiveLoading, effectiveError, retry, permitted, scope, can } = scoped;
  const id = active?.id ?? "";
  const canGoals = can("caregiver.goals.view");
  const ctx = useCaregiverContext(scoped, currentUser?.userId ?? "");
  const iep = useData<IEP | undefined>(
    () => (id && canGoals ? api.getIEPForLearner(id) : present<IEP | undefined>(undefined)),
    [id, canGoals],
    undefined as never,
  );
  const goals = iep.data?.goals ?? [];
  return (
    <View>
      <ScreenTitle title={t("goalsTitle")} subtitle={t("goalsSub")} />
      <LearnerSwitcher list={list} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!active} permitted={permitted} loading={loading} grantsError={grantsError} effectiveLoading={effectiveLoading} effectiveError={effectiveError} onRetry={retry} sectionKey="goals">
        <CaregiverContextStrip ctx={ctx} />
        <ResultState<IEP | undefined> r={iep} isEmpty={() => goals.length === 0}>
          {() => (
            <View style={{ gap: SPACE.sm }}>
              {goals.map((g) => (
                <MobileCard key={g.id}>
                  <Text style={s.itemTitle}>{g.title ?? g.area ?? t("goalFallback")}</Text>
                  <Text style={s.itemSub}>{[g.area, typeof g.progressPct === "number" ? `${g.progressPct}%` : null].filter(Boolean).join(" · ")}</Text>
                </MobileCard>
              ))}
            </View>
          )}
        </ResultState>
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
  strip: { fontSize: 12, color: C.primary, fontWeight: "700", marginTop: -SPACE.xs, marginBottom: SPACE.md },
  itemTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  itemSub: { fontSize: 14, color: C.muted, marginTop: SPACE.xs },
});
