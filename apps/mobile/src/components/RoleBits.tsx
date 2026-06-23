import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import type { Kpi, RosterStudent, Report } from "@mobile/shared";
import { Avatar, Tag, Card } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

/** KPI cards (teacher/therapist dashboards). */
export function KpiStrip({ kpis }: { kpis: Kpi[] }) {
  if (!kpis.length) return null;
  return (
    <View style={s.kpiRow}>
      {kpis.map((k) => (
        <View key={k.label} style={s.kpi}>
          <Text style={s.kpiLabel}>{k.label}</Text>
          <Text style={s.kpiValue}>{k.value}</Text>
          {k.delta ? <Text style={s.kpiDelta}>{k.delta}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const masteryTone = (pct: number): "ok" | "warn" | "info" => (pct >= 75 ? "ok" : pct >= 50 ? "info" : "warn");

/** Roster of students/clients → tap opens the shared LearnerDetail. */
export function RosterList({ students, onOpen }: { students: RosterStudent[]; onOpen: (s: RosterStudent) => void }) {
  return (
    <View style={{ gap: 12 }}>
      {students.map((st) => (
        <Pressable key={st.id} onPress={() => onOpen(st)} accessibilityRole="button" accessibilityLabel={`Open ${st.name}`}>
          <Card>
            <View style={s.row}>
              <Avatar text={st.initials} bg={st.avatarColor} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={s.name} numberOfLines={1}>{st.name}</Text>
                  {st.hasIep ? <Tag label="IEP" tone="info" /> : null}
                </View>
                <Text style={s.meta} numberOfLines={1}>
                  {st.focus} · {st.nextSession ? st.nextSession : st.lastActive}
                </Text>
              </View>
              <Tag label={`${st.masteryPct}%`} tone={masteryTone(st.masteryPct)} />
              <Icon name="chevron" size={16} color={C.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

const reportTone: Record<Report["type"], "ok" | "warn" | "info"> = { progress: "ok", iep: "info", subject: "info", therapy: "ok", assessment: "warn" };
const reportLabel: Record<Report["type"], string> = { progress: "Progress", iep: "IEP", subject: "Subject", therapy: "Therapy", assessment: "Assessment" };
const fmtDate = (iso: string) => new Date(iso).toDateString();

/** Generated-report cards (shared by teacher/therapist reports). */
export function ReportList({ reports }: { reports: Report[] }) {
  return (
    <View style={{ gap: 10 }}>
      {reports.map((r) => (
        <Card key={r.id}>
          <View style={s.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.name} numberOfLines={2}>{r.title}</Text>
              <Text style={s.meta}>Generated {fmtDate(r.generatedAt)}</Text>
            </View>
            <Tag label={reportLabel[r.type]} tone={reportTone[r.type]} />
          </View>
        </Card>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 },
  kpi: { flexGrow: 1, flexBasis: "47%", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 13, ...shadow(2) },
  kpiLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted },
  kpiValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginTop: 2 },
  kpiDelta: { fontSize: 11, color: C.teal, fontWeight: "800", marginTop: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
});
