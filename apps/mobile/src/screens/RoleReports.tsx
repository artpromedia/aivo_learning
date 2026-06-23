import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, Report } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, ReportList } from "@mobile/components/RoleBits";

/** Teacher / therapist reports — REAL: list{Teacher,Therapist}Reports (+ teacher report KPIs). */
export function RoleReports() {
  const { role, currentUser } = useApp();
  const tid = currentUser?.tenantId ?? "family";
  const isTeacher = role === "teacher";
  const kpis = useData<Kpi[]>(() => (isTeacher ? api.getTeacherReportKpis(tid) : present<Kpi[]>([])), [tid, isTeacher], []);
  const reports = useData<Report[]>(() => (isTeacher ? api.listTeacherReports(tid) : api.listTherapistReports(tid)), [tid, isTeacher], []);

  return (
    <View>
      <Text style={s.title}>Reports</Text>
      <Text style={s.sub}>Generated reports across your {isTeacher ? "class" : "caseload"}.</Text>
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
});
