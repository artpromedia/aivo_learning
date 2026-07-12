import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, Report, MasteryMap, IEP, Session } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, ReportList } from "@mobile/components/RoleBits";
import { getCaregiverEffective, hasPermission, listCaregiverLearners, type CaregiverLearnerRef } from "@mobile/caregiverScope";
import type { EffectivePermissionResult } from "@/lib/contracts/learner-permissions";

/**
 * Teacher / therapist / caregiver reports — REAL, role-conditional reads that
 * mirror each web reports route:
 *   • teacher   → getTeacherReportKpis + listTeacherReports, and getTeacherReportData
 *                 for the first report (web pulls it on "view" to build the PDF).
 *   • therapist → listTherapistReports.
 *   • caregiver → the shared caregiver surface (CaregiverReportsView) which reads
 *                 the active learner's mastery, homework, IEP goals, sessions,
 *                 shared reports and the caregiver's notification preferences.
 */
export function RoleReports() {
  const { role, currentUser } = useApp();
  // Real authenticated identity — never an empty-string user id or a synthetic
  // `"family"` tenant (RS-P1-04). Tenant is optional here (only the therapist
  // branch needs it), so read it or null and gate that read on its presence.
  const userId = useSessionUserId();
  const tid = currentUser?.tenantId ?? null;
  const isTeacher = role === "teacher";
  const isCaregiver = role === "caregiver";
  // CGV-01: a caregiver's learner comes from their ACCEPTED access grants (the
  // canonical CaregiverScope resolver), never a parent-roster read keyed on the
  // caregiver's own id. Grants are re-fetched on mount, so a revoked grant
  // disappears at the next read.
  const cgGrants = useData<CaregiverLearnerRef[]>(() => (isCaregiver ? listCaregiverLearners() : present<CaregiverLearnerRef[]>([])), [isCaregiver, userId], []);
  const cgLearnerId = cgGrants.data?.[0]?.learnerId ?? "";
  // CGV-03: caregiver report reads are gated on the caregiver's REAL effective
  // permissions for that learner (same keys web's PermissionGuarded checks).
  const cgEffective = useData<EffectivePermissionResult | null>(
    () => (isCaregiver && cgLearnerId ? getCaregiverEffective(cgLearnerId) : present<EffectivePermissionResult | null>(null)),
    [isCaregiver, cgLearnerId],
    null,
  );
  const cgEff = cgEffective.data ?? undefined;
  const cgCanReports = isCaregiver ? hasPermission(cgEff, "caregiver.reports.view") : true;
  const cgCanProgress = isCaregiver ? hasPermission(cgEff, "caregiver.progress.view") : true;
  const cgCanAssignments = isCaregiver ? hasPermission(cgEff, "caregiver.assignments.view") : true;
  const cgCanGoals = isCaregiver ? hasPermission(cgEff, "caregiver.goals.view") : true;
  const cgCanSchedule = isCaregiver ? hasPermission(cgEff, "caregiver.schedule.view") : true;
  const cgCanNotifications = isCaregiver ? hasPermission(cgEff, "caregiver.notifications.receive") : true;

  const kpis = useData<Kpi[]>(() => (isTeacher ? api.getTeacherReportKpis() : present<Kpi[]>([])), [isTeacher], []);
  const reports = useData<Report[]>(
    () => (isTeacher ? api.listTeacherReports() : isCaregiver ? (cgLearnerId && cgCanReports ? api.listReports(cgLearnerId) : present<Report[]>([])) : (tid ? api.listTherapistReports(tid) : present<Report[]>([]))),
    [tid, cgLearnerId, cgCanReports, isTeacher, isCaregiver],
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

  // Caregiver: mirror the caregiver-surface reads for the granted learner, each
  // gated on the caregiver's real permission for that domain so a narrowed or
  // suspended grant stops the call before it is made.
  const cgMastery = useData<MasteryMap | undefined>(() => (isCaregiver && cgLearnerId && cgCanProgress ? api.getMasteryMap(cgLearnerId) : present<MasteryMap | undefined>(undefined)), [isCaregiver, cgLearnerId, cgCanProgress], undefined as never);
  const cgHomework = useData<any[]>(() => (isCaregiver && cgLearnerId && cgCanAssignments ? (api.listHomework(cgLearnerId) as any) : present<any[]>([])), [isCaregiver, cgLearnerId, cgCanAssignments], []);
  const cgIep = useData<IEP | undefined>(() => (isCaregiver && cgLearnerId && cgCanGoals ? api.getIEPForLearner(cgLearnerId) : present<IEP | undefined>(undefined)), [isCaregiver, cgLearnerId, cgCanGoals], undefined as never);
  const cgSessions = useData<Session[]>(() => (isCaregiver && cgLearnerId && cgCanSchedule ? api.listSessions(cgLearnerId) : present<Session[]>([])), [isCaregiver, cgLearnerId, cgCanSchedule], []);
  const cgPrefs = useData<any>(() => (isCaregiver && userId && cgCanNotifications ? (api.getNotificationPreferences(userId) as any) : present<any>(undefined)), [isCaregiver, userId, cgCanNotifications], undefined as never);

  const scope = isTeacher ? "class" : isCaregiver ? "learner" : "caseload";
  const caregiverBits = isCaregiver
    ? [
        (cgMastery.data as any)?.overallPct != null ? `${(cgMastery.data as any).overallPct}% mastery` : null,
        cgHomework.data?.length ? `${cgHomework.data.length} homework` : null,
        (cgIep.data as any)?.goals?.length ? `${(cgIep.data as any).goals.length} goals` : null,
        cgSessions.data?.length ? `${cgSessions.data.length} sessions` : null,
        ((cgPrefs.data as any)?.channels?.email ?? (cgPrefs.data as any)?.email) ? "email digest on" : null,
      ].filter(Boolean)
    : [];
  const teacherDetail = isTeacher && (reportData.data as any)?.masteryPct != null
    ? `Top report: ${(reportData.data as any).learnerName} · ${(reportData.data as any).masteryPct}% mastery`
    : null;

  return (
    <View>
      <Text style={s.title}>Reports</Text>
      <Text style={s.sub}>Generated reports across your {scope}.</Text>
      {caregiverBits.length ? <Text style={s.strip}>{caregiverBits.join(" · ")}</Text> : null}
      {teacherDetail ? <Text style={s.strip}>{teacherDetail}</Text> : null}
      {isTeacher ? <DataState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</DataState> : null}
      <DataState<Report[]> r={reports} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <ReportList reports={list} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
});
