import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, IEP } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";

/** Resolve the caregiver's first accessible learner (server-scoped list). */
function useActiveLearnerId(): string {
  const { currentUser } = useApp();
  const learners = useData<Learner[]>(() => api.listLearnersForParent(currentUser?.userId ?? ""), [currentUser?.userId], []);
  return learners.data?.[0]?.id ?? "";
}

/** Caregiver → learner assignments (web parity: CaregiverAssignmentsView → api.listHomework). */
export function CaregiverAssignments() {
  const id = useActiveLearnerId();
  const hw = useData<any[]>(() => api.listHomework(id) as any, [id], []);
  return (
    <View>
      <Text style={s.title}>Assignments</Text>
      <Text style={s.sub}>Homework and tasks for your learner. Shared by the family.</Text>
      <DataState<any[]> r={hw} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((a) => (
              <Card key={a.id}>
                <Text style={s.itemTitle}>{a.title ?? "Assignment"}</Text>
                <Text style={s.itemSub}>{[a.subject, a.dueDate ? `due ${a.dueDate}` : null].filter(Boolean).join(" · ")}</Text>
              </Card>
            ))}
          </View>
        )}
      </DataState>
    </View>
  );
}

/** Caregiver → learner IEP goals (web parity: CaregiverGoalsView → api.getIEPForLearner). */
export function CaregiverGoals() {
  const id = useActiveLearnerId();
  const iep = useData<IEP | undefined>(() => api.getIEPForLearner(id), [id], undefined as never);
  const goals = ((iep.data as any)?.goals ?? []) as any[];
  return (
    <View>
      <Text style={s.title}>Goals</Text>
      <Text style={s.sub}>Your learner&apos;s IEP goals and progress, where shared.</Text>
      <DataState<IEP | undefined> r={iep} isEmpty={() => goals.length === 0}>
        {() => (
          <View style={{ gap: 10 }}>
            {goals.map((g) => (
              <Card key={g.id}>
                <Text style={s.itemTitle}>{g.title ?? g.area ?? "Goal"}</Text>
                <Text style={s.itemSub}>{[g.area, typeof g.progressPct === "number" ? `${g.progressPct}%` : null].filter(Boolean).join(" · ")}</Text>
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
  itemTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  itemSub: { fontSize: 12.5, color: C.muted, marginTop: 3 },
});
