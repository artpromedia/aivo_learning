import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Avatar, Tag, Card } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

/**
 * Parent home / learners roster — REAL data via api.listLearnersForParent(currentUser.userId).
 * Tapping a learner opens the (already-wired) LearnerDetail with the real learner id. Falls back to
 * the demo parent ("sarah") when signed in via the demo SSO path (no real session).
 */
export function ParentHome({ tablet }: { tablet?: boolean }) {
  const { currentUser, screen, setScreen, setDetail } = useApp();
  const parentId = currentUser?.userId ?? "sarah";
  const r = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const rosterView = screen === "learners";

  const open = (l: Learner) => {
    setDetail({ kind: "learner", id: l.id, title: `${l.firstName} ${l.lastName}` });
    setScreen("learner-detail");
  };

  return (
    <View>
      <Text style={s.title}>{rosterView ? "Your learners" : `Hi, ${currentUser?.firstName ?? "there"}.`}</Text>
      <Text style={s.sub}>Tap a learner to see progress, goals, and their care team.</Text>

      <Pressable onPress={() => setScreen("onboarding")} accessibilityRole="button" style={s.addBtn}>
        <Text style={s.addPlus}>＋</Text>
        <Text style={s.addText}>Add a learner</Text>
      </Pressable>

      <DataState<Learner[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(learners) => (
          <View style={[{ gap: 12, marginTop: 4 }, tablet && { flexDirection: "row", flexWrap: "wrap" }]}>
            {learners.map((l) => (
              <Pressable
                key={l.id}
                onPress={() => open(l)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${l.firstName} ${l.lastName}`}
                style={tablet ? { flexBasis: "48%", flexGrow: 1 } : undefined}
              >
                <Card>
                  <View style={s.row}>
                    <Avatar text={`${l.firstName[0]}${l.lastName[0]}`} size={46} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Text style={s.name} numberOfLines={1}>{l.firstName} {l.lastName}</Text>
                        {l.hasIep ? <Tag label="IEP" tone="info" /> : null}
                      </View>
                      <Text style={s.meta} numberOfLines={1}>Age {l.age} · {l.gradeBand} · {l.streakDays}-day streak</Text>
                    </View>
                    {l.status === "active" ? <Tag label="Active" tone="ok" /> : l.status === "setup_needed" ? <Tag label="Setup" tone="warn" /> : null}
                    <Icon name="chevron" size={16} color={C.muted} />
                  </View>
                </Card>
              </Pressable>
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
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  addBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1.5, borderColor: C.primaryLight, borderStyle: "dashed", borderRadius: 14, paddingVertical: 13, marginBottom: 14 },
  addPlus: { color: C.primary, fontWeight: "800", fontSize: 18, lineHeight: 20 },
  addText: { color: C.primary, fontWeight: "800", fontSize: 14.5 },
});

