import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, MasteryMap } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { MasteryView } from "@mobile/components/RoleBits";

/** Guardian (parent/caregiver) progress — REAL: the first learner's getMasteryMap. */
export function GuardianProgress() {
  const { currentUser } = useApp();
  const guardianId = currentUser?.userId ?? "sarah";
  const learners = useData<Learner[]>(() => api.listLearnersForParent(guardianId), [guardianId], []);
  const learner = learners.data?.[0];
  const r = useData<MasteryMap | undefined>(
    () => (learner ? api.getMasteryMap(learner.id) : present<MasteryMap | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  return (
    <View>
      <Text style={s.title}>Progress</Text>
      <Text style={s.sub}>{learner ? `Mastery for ${learner.firstName}` : "Learner progress."}</Text>
      <DataState<MasteryMap | undefined> r={r} isEmpty={(d) => !d}>
        {(m) => <MasteryView mastery={m!} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
});
