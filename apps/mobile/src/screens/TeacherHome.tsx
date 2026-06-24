import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, RosterStudent } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, RosterList } from "@mobile/components/RoleBits";

/** Teacher home / class roster — REAL: getTeacherKpis + listStudentsForTeacher → LearnerDetail. */
export function TeacherHome() {
  const { screen, setScreen, setDetail } = useApp();
  // The signed-in teacher is resolved from the Bearer token server-side; no id is passed.
  const kpis = useData<Kpi[]>(() => api.getTeacherKpis(), [], []);
  const students = useData<RosterStudent[]>(() => api.listStudentsForTeacher(), [], []);
  const rosterView = screen === "students";
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };

  return (
    <View>
      <Text style={s.title}>{rosterView ? "My class" : "Welcome back"}</Text>
      <Text style={s.sub}>Your students' progress at a glance.</Text>
      {!rosterView ? <DataState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</DataState> : null}
      <DataState<RosterStudent[]> r={students} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <RosterList students={list} onOpen={open} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
});
