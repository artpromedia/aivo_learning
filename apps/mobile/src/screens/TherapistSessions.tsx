import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Session } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { SessionList } from "@mobile/components/RoleBits";

/** Therapist sessions — REAL: listTherapySessions. */
export function TherapistSessions() {
  const { currentUser } = useApp();
  const tid = currentUser?.tenantId ?? "family";
  const r = useData<Session[]>(() => api.listTherapySessions(tid), [tid], []);
  return (
    <View>
      <Text style={s.title}>Sessions</Text>
      <Text style={s.sub}>Your scheduled therapy sessions.</Text>
      <DataState<Session[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <SessionList sessions={list} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
});
