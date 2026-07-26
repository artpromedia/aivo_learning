import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, Report, MasteryMap, IEP, Session } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, ReportList } from "@mobile/components/RoleBits";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";

/**
 * Teacher / therapist / caregiver reports — REAL, role-conditional reads that
 * mirror each web reports route:
 *   • teacher   → getTeacherReportKpis + listTeacherReports, and getTeacherReportData
 *                 for the first report (web pulls it on "view" to build the PDF).
 *   • therapist → listTherapistReports.
 *   • caregiver → CaregiverReportsView below: the CANONICAL shared resolver
 *                 (useGuardianLearners — accepted grants only, explicit
 *                 multi-grant selection via LearnerSwitcher, live effective-
 *                 permission rechecks per active learner). No silent
 *                 first-grant pin (PR3-P1-07).
 */
export function RoleReports() {
  const t = useTranslations("mobile.pages.roleReports");
  const { role, currentUser } = useApp();
  const isTeacher = role === "teacher";
  const isCaregiver = role === "caregiver";
  // Real authenticated identity — never an empty-string user id or a synthetic
  // `"family"` tenant (RS-P1-04). Tenant is optional here (only the therapist
  // branch needs it), so read it or null and gate that read on its presence.
  const tid = currentUser?.tenantId ?? null;

  const kpis = useData<Kpi[]>(() => (isTeacher ? api.getTeacherReportKpis() : present<Kpi[]>([])), [isTeacher], []);
  const reports = useData<Report[]>(
    () => (isTeacher ? api.listTeacherReports() : !isCaregiver && tid ? api.listTherapistReports(tid) : present<Report[]>([])),
    [tid, isTeacher, isCaregiver],
    [],
  );

  // Teacher: mirror the web "view" action's data read for the first report so the
  // full report payload (mastery + per-goal IEP progress) is loaded, not just the
  // list row. Keyed on the first report's learnerId once the list resolves.
  const firstReportLearner = reports.data?.[0]?.learnerId ?? "";
  const reportData = useData<any>(
    () => (isTeacher && firstReportLearner ? (api.getTeacherReportData(firstReportLearner) as any) : present<any>(undefined)),
    [isTeacher, firstReportLearner],
    undefined as never,
  );

  if (isCaregiver) return <CaregiverReportsView />;

  const scope = isTeacher ? t("scopeClass") : t("scopeCaseload");
  const teacherDetail = isTeacher && (reportData.data as any)?.masteryPct != null
    ? t("topReport", { name: (reportData.data as any).learnerName, pct: (reportData.data as any).masteryPct })
    : null;

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub", { scope })}</Text>
      {teacherDetail ? <Text style={s.strip}>{teacherDetail}</Text> : null}
      {isTeacher ? <DataState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</DataState> : null}
      <DataState<Report[]> r={reports} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <ReportList reports={list} />}
      </DataState>
    </View>
  );
}

/**
 * Caregiver reports — the shared caregiver surface. Learners come from the
 * caregiver's ACCEPTED access grants via the canonical resolver
 * (useGuardianLearners): a single grant auto-selects, MULTIPLE grants require
 * an explicit LearnerSwitcher pick — never an implicit first grant — and effective
 * permissions are re-read for the active learner so each domain read below is
 * gated on the caregiver's REAL permission for THAT learner. Stale in-flight
 * responses are dropped by useData when the selection changes, and a
 * revoked/suspended grant stops resolving server-side.
 */
function CaregiverReportsView() {
  const t = useTranslations("mobile.pages.roleReports");
  const userId = useSessionUserId();
  const { scope, list, active, activeId, setActiveLearnerId, can, mustChoose, noAccess, loading, permitted } =
    useGuardianLearners({ permission: "caregiver.reports.view" });
  const learnerId = active?.id ?? "";
  const canReports = can("caregiver.reports.view");
  const canProgress = can("caregiver.progress.view");
  const canAssignments = can("caregiver.assignments.view");
  const canGoals = can("caregiver.goals.view");
  const canSchedule = can("caregiver.schedule.view");
  const canNotifications = can("caregiver.notifications.receive");

  // CGV-03: every domain read is keyed on the ACTIVE learner and gated on the
  // caregiver's real permission for that domain, so a narrowed or suspended
  // grant stops the call before it is made.
  const reports = useData<Report[]>(
    () => (learnerId && canReports ? api.listReports(learnerId) : present<Report[]>([])),
    [learnerId, canReports],
    [],
  );
  const mastery = useData<MasteryMap | undefined>(
    () => (learnerId && canProgress ? api.getMasteryMap(learnerId) : present<MasteryMap | undefined>(undefined)),
    [learnerId, canProgress],
    undefined as never,
  );
  const homework = useData<any[]>(
    () => (learnerId && canAssignments ? (api.listHomework(learnerId) as any) : present<any[]>([])),
    [learnerId, canAssignments],
    [],
  );
  const iep = useData<IEP | undefined>(
    () => (learnerId && canGoals ? api.getIEPForLearner(learnerId) : present<IEP | undefined>(undefined)),
    [learnerId, canGoals],
    undefined as never,
  );
  const sessions = useData<Session[]>(
    () => (learnerId && canSchedule ? api.listSessions(learnerId) : present<Session[]>([])),
    [learnerId, canSchedule],
    [],
  );
  const prefs = useData<any>(
    () => (userId && canNotifications ? (api.getNotificationPreferences(userId) as any) : present<any>(undefined)),
    [userId, canNotifications],
    undefined as never,
  );

  const bits = [
    (mastery.data as any)?.overallPct != null ? t("bitMastery", { pct: (mastery.data as any).overallPct }) : null,
    homework.data?.length ? t("bitHomework", { count: homework.data.length }) : null,
    (iep.data as any)?.goals?.length ? t("bitGoals", { count: (iep.data as any).goals.length }) : null,
    sessions.data?.length ? t("bitSessions", { count: sessions.data.length }) : null,
    ((prefs.data as any)?.channels?.email ?? (prefs.data as any)?.email) ? t("bitEmailDigest") : null,
  ].filter(Boolean);

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("caregiverSub", { name: active ? active.firstName : t("yourLearner") })}</Text>
      <LearnerSwitcher list={list} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate
        scope={scope}
        noAccess={noAccess}
        mustChoose={mustChoose}
        hasActive={!!active}
        permitted={permitted}
        loading={loading}
        sectionKey="reports"
      >
        {bits.length ? <Text style={s.strip}>{bits.join(" · ")}</Text> : null}
        <DataState<Report[]> r={reports} isEmpty={(d) => !d || d.length === 0}>
          {(items) => <ReportList reports={items} />}
        </DataState>
      </ScopeGate>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
});
