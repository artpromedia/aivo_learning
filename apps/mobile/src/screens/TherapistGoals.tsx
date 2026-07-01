import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { RosterStudent, IEPGoal } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { GoalList } from "@mobile/components/RoleBits";

/** Therapist goals — REAL: the first caseload client's listTherapyGoals. */
export function TherapistGoals() {
  const { currentUser } = useApp();
  const tid = currentUser?.tenantId ?? "family";
  const caseload = useData<RosterStudent[]>(() => api.listCaseload(tid), [tid], []);
  const client = caseload.data?.[0];
  const r = useData<IEPGoal[]>(
    () => (client ? api.listTherapyGoals(client.id) : present<IEPGoal[]>([])),
    [client?.id],
    [],
  );
  return (
    <View>
      <Text style={s.title}>{client ? `Therapy goals · ${client.name}` : "Therapy goals"}</Text>
      <Text style={s.sub}>Track articulation and language goals; contribute to the IEP.</Text>
      <DataState<IEPGoal[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <GoalList goals={list} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
});
