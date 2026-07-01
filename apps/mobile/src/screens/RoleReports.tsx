import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, Report, Learner, MasteryMap, IEP, Session } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, ReportList } from "@mobile/components/RoleBits";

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
  const tid = currentUser?.tenantId ?? "family";
  const userId = currentUser?.userId ?? "";
  const isTeacher = role === "teacher";
  const isCaregiver = role === "caregiver";
  const kpis = useData<Kpi[]>(() => (isTeacher ? api.getTeacherReportKpis() : present<Kpi[]>([])), [isTeacher], []);
  const reports = useData<Report[]>(
    () => (isTeacher ? api.listTeacherReports() : isCaregiver ? api.listReports(userId) : api.listTherapistReports(tid)),
    [tid, userId, isTeacher, isCaregiver],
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

  // Caregiver: resolve the active learner and mirror the caregiver-surface reads.
  const cgLearners = useData<Learner[]>(() => (isCaregiver ? api.listLearnersForParent(userId) : present<Learner[]>([])), [isCaregiver, userId], []);
  const cgLearnerId = cgLearners.data?.[0]?.id ?? "";
  const cgMastery = useData<MasteryMap | undefined>(() => (isCaregiver && cgLearnerId ? api.getMasteryMap(cgLearnerId) : present<MasteryMap | undefined>(undefined)), [isCaregiver, cgLearnerId], undefined as never);
  const cgHomework = useData<any[]>(() => (isCaregiver && cgLearnerId ? (api.listHomework(cgLearnerId) as any) : present<any[]>([])), [isCaregiver, cgLearnerId], []);
  const cgIep = useData<IEP | undefined>(() => (isCaregiver && cgLearnerId ? api.getIEPForLearner(cgLearnerId) : present<IEP | undefined>(undefined)), [isCaregiver, cgLearnerId], undefined as never);
  const cgSessions = useData<Session[]>(() => (isCaregiver && cgLearnerId ? api.listSessions(cgLearnerId) : present<Session[]>([])), [isCaregiver, cgLearnerId], []);
  const cgPrefs = useData<any>(() => (isCaregiver && userId ? (api.getNotificationPreferences(userId) as any) : present<any>(undefined)), [isCaregiver, userId], undefined as never);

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
