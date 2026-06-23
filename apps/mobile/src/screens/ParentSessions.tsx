import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LessonRun, Session } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";
import { SessionList } from "@mobile/components/RoleBits";

export function ParentSessions() {
  const { currentUser, setScreen } = useApp();
  const parentId = currentUser?.userId ?? "sarah";
  const learners = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const learner = learners.data?.[0];
  const sessions = useData<Session[]>(() => (learner ? api.listSessions(learner.id) : present<Session[]>([])), [learner?.id], []);
  const runs = useData<LessonRun[]>(() => (learner ? api.listLessonRuns(learner.id) : present<LessonRun[]>([])), [learner?.id], []);
  const ready = runs.data?.find((r) => r.status === "ready");

  const openReady = () => {
    if (!ready) return;
    setScreen("learners");
  };

  return (
    <View>
      <Text style={s.title}>Sessions</Text>
      <Text style={s.sub}>{learner ? `Live and upcoming learning sessions for ${learner.firstName}.` : "Live and upcoming learning sessions."}</Text>
      {ready ? (
        <Pressable onPress={openReady} accessibilityRole="button">
          <Card style={{ marginBottom: 14 }}>
            <View style={s.readyRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.readyTitle}>{ready.title}</Text>
                <Text style={s.readySub}>Queued with {ready.tutorId.charAt(0).toUpperCase() + ready.tutorId.slice(1)}</Text>
              </View>
              <Tag label="Ready" tone="ok" />
            </View>
          </Card>
        </Pressable>
      ) : null}
      <DataState<Session[]> r={sessions} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <SessionList sessions={[...list].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  readyRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  readyTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  readySub: { color: C.muted, fontWeight: "600", fontSize: 12.5, marginTop: 2 },
});
