import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, RosterStudent } from "@mobile/shared";
import { useApp, useSessionTenantId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, RosterList } from "@mobile/components/RoleBits";
import { Card } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";

/**
 * Therapist home / caseload — REAL: getTherapistKpis + listCaseload →
 * LearnerDetail, plus the web dashboard's today's-sessions schedule
 * (api.listTodaySessions, the same read web TherapistHome performs), linking
 * through to the full Sessions screen. Copy for the today card comes from the
 * SAME catalog keys the web dashboard uses (therapist.home.*).
 */
export function TherapistHome() {
  const { screen, setScreen, setDetail } = useApp();
  const t = useTranslations("mobile.pages.therapistHome");
  const th = useTranslations("therapist.home");
  // Tenant-scoped: real tenant required, never a synthetic "family" (RS-P1-04).
  const tid = useSessionTenantId();
  const kpis = useData<Kpi[]>(() => api.getTherapistKpis(tid), [tid], []);
  const caseload = useData<RosterStudent[]>(() => api.listCaseload(tid), [tid], []);
  const today = useData<RosterStudent[]>(() => api.listTodaySessions(tid), [tid], []);
  const rosterView = screen === "students";
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };

  return (
    <View>
      <Text style={s.title}>{rosterView ? t("caseloadTitle") : t("welcomeTitle")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {!rosterView ? <DataState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</DataState> : null}
      {!rosterView ? (
        <View style={{ marginBottom: 14 }}>
          <Card>
            <View style={s.todayHead}>
              <Text style={s.todayTitle}>{th("todayTitle")}</Text>
              <Pressable onPress={() => setScreen("sessions")} accessibilityRole="button" accessibilityLabel={th("allSessions")}>
                <Text style={s.todayLink}>{th("allSessions")} →</Text>
              </Pressable>
            </View>
            {/* Empty is a REAL state here ("No sessions scheduled today."), so
                it renders the web dashboard's honest empty copy, not a generic
                empty-screen shell. */}
            <DataState<RosterStudent[]> r={today} isEmpty={() => false}>
              {(list) =>
                !list || list.length === 0 ? (
                  <Text style={s.todayEmpty}>{th("emptyToday")}</Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {list.map((st) => (
                      <Pressable key={st.id} onPress={() => open(st)} accessibilityRole="button" accessibilityLabel={st.name} style={s.todayRow}>
                        {st.time ? <Text style={s.todayTime}>{st.time}</Text> : null}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.todayName} numberOfLines={1}>{st.name}</Text>
                          <Text style={s.todayFocus} numberOfLines={1}>{st.focus}</Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                )
              }
            </DataState>
          </Card>
        </View>
      ) : null}
      <DataState<RosterStudent[]> r={caseload} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <RosterList students={list} onOpen={open} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  // Today's sessions (web therapist.home dashboard parity)
  todayHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  todayTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15.5, color: C.ink },
  todayLink: { fontSize: 12.5, fontWeight: "800", color: C.primary },
  todayEmpty: { fontSize: 13, color: C.muted, fontWeight: "600", paddingVertical: 10, textAlign: "center" },
  todayRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9 },
  todayTime: { width: 52, fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 13, color: C.ink },
  todayName: { fontSize: 13.5, fontWeight: "800", color: C.ink },
  todayFocus: { fontSize: 12, color: C.muted, fontWeight: "600", marginTop: 1 },
});
