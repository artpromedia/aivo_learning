import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, RosterStudent, TeacherRosterEntry } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, RosterList } from "@mobile/components/RoleBits";
import { GradientButton } from "@mobile/components/ui";

/** Teacher home / class roster — REAL: getTeacherKpis + listStudentsForTeacher → LearnerDetail.
 *  On the roster (students) view, "Add learner" opens the provisioning screen
 *  (api.provisionLearner) — single entry point, mirroring the web Students page. */
export function TeacherHome() {
  const { screen, setScreen, setDetail } = useApp();
  const t = useTranslations("mobile.pages.teacherHome");
  // The signed-in teacher is resolved from the Bearer token server-side; no id is passed.
  const kpis = useData<Kpi[]>(() => api.getTeacherKpis(), [], []);
  const students = useData<RosterStudent[]>(() => api.listStudentsForTeacher(), [], []);
  // Web parity (teacher/students): alongside the roster we read the enrollment
  // entries so the roster shows how each learner reached this class (district vs
  // parent invite). Surface a one-line source breakdown on the roster view.
  const roster = useData<TeacherRosterEntry[]>(() => api.listTeacherRoster(), [], []);
  const rosterView = screen === "students";
  const sourceCounts = (roster.data ?? []).reduce<Record<string, number>>((acc, e) => {
    acc[e.source] = (acc[e.source] ?? 0) + 1;
    return acc;
  }, {});
  const sourceLabel: Record<string, string> = { classroom: t("sourceDistrict"), parent_invite: t("sourceParentInvite"), both: t("sourceDistrictParent") };
  const rosterSummary = Object.entries(sourceCounts).map(([src, n]) => `${n} ${sourceLabel[src] ?? src}`).join(" · ");
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };

  return (
    <View>
      <Text style={s.title}>{rosterView ? t("myClass") : t("welcomeBack")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {rosterView && rosterSummary ? <Text style={s.strip}>{rosterSummary}</Text> : null}
      {rosterView ? (
        <View style={{ marginBottom: 14 }}>
          <GradientButton label={t("addLearner")} icon="students" onPress={() => setScreen("provision")} />
        </View>
      ) : null}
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
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
});
