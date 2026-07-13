import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, RosterStudent } from "@mobile/shared";
import { useApp, useSessionTenantId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, RosterList } from "@mobile/components/RoleBits";
import { useTranslations } from "@mobile/i18n";

/** Therapist home / caseload — REAL: getTherapistKpis + listCaseload → LearnerDetail. */
export function TherapistHome() {
  const { screen, setScreen, setDetail } = useApp();
  const t = useTranslations("mobile.pages.therapistHome");
  // Tenant-scoped: real tenant required, never a synthetic "family" (RS-P1-04).
  const tid = useSessionTenantId();
  const kpis = useData<Kpi[]>(() => api.getTherapistKpis(tid), [tid], []);
  const caseload = useData<RosterStudent[]>(() => api.listCaseload(tid), [tid], []);
  const rosterView = screen === "students";
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };

  return (
    <View>
      <Text style={s.title}>{rosterView ? t("caseloadTitle") : t("welcomeTitle")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {!rosterView ? <DataState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</DataState> : null}
      <DataState<RosterStudent[]> r={caseload} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <RosterList students={list} onOpen={open} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
});
