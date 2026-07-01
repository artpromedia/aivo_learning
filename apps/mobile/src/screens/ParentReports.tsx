import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, Report, MasteryMap, IEP, LessonRun } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";

const typeLabel: Record<Report["type"], string> = {
  progress: "Progress", iep: "IEP", subject: "Subject", therapy: "Therapy", assessment: "Assessment",
};
const typeTone: Record<Report["type"], "ok" | "warn" | "info"> = {
  progress: "ok", iep: "info", subject: "info", therapy: "ok", assessment: "warn",
};
const fmtDate = (iso: string) => new Date(iso).toDateString();

/** Parent reports — REAL: the first learner's generated reports (listReports). */
export function ParentReports() {
  const { currentUser } = useApp();
  const parentId = currentUser?.userId ?? "sarah";
  const learners = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const learner = learners.data?.[0];
  const r = useData<Report[]>(
    () => (learner ? api.listReports(learner.id) : present<Report[]>([])),
    [learner?.id],
    [],
  );
  // Web parity (reports view): the page also reads mastery, IEP goals and recent
  // lesson runs to summarise the evidence behind the generated reports.
  const mastery = useData<MasteryMap | undefined>(
    () => (learner ? api.getMasteryMap(learner.id) : present<MasteryMap | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  const iep = useData<IEP | undefined>(
    () => (learner ? api.getIEPForLearner(learner.id) : present<IEP | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  const runs = useData<LessonRun[]>(
    () => (learner ? api.listLessonRuns(learner.id) : present<LessonRun[]>([])),
    [learner?.id],
    [],
  );
  const summaryBits = [
    (mastery.data as any)?.overallPct != null ? `${(mastery.data as any).overallPct}% mastery` : null,
    (iep.data as any)?.goals?.length ? `${(iep.data as any).goals.length} IEP goals` : null,
    runs.data?.length ? `${runs.data.length} recent lessons` : null,
  ].filter(Boolean);

  return (
    <View>
      <Text style={s.title}>Reports</Text>
      <Text style={s.sub}>{learner ? `Reports for ${learner.firstName}` : "Generated reports."}</Text>
      {summaryBits.length ? <Text style={s.strip}>{summaryBits.join(" · ")}</Text> : null}
      <DataState<Report[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(reports) => (
          <View style={{ gap: 10 }}>
            {reports.map((rep) => (
              <Card key={rep.id}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.repTitle} numberOfLines={2}>{rep.title}</Text>
                    <Text style={s.repMeta}>Generated {fmtDate(rep.generatedAt)}</Text>
                  </View>
                  <Tag label={typeLabel[rep.type]} tone={typeTone[rep.type]} />
                </View>
              </Card>
            ))}
          </View>
        )}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
  repTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  repMeta: { fontSize: 12.5, color: C.muted, marginTop: 3 },
});
