import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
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
  const firstLearnerId = r.data?.[0]?.id ?? "";

  // Web parity: the parent home (ParentHomeView) + learners overview (LearnersView)
  // read the first learner's dashboard, IEP, activity feed, homework, mastery,
  // team members and family recommendations to build the at-a-glance summary.
  // We fetch the same reads for the primary learner and surface a compact strip.
  const dash = useData<any>(
    () => (firstLearnerId ? (api.getLearnerDashboard(firstLearnerId) as any) : present<any>(undefined)),
    [firstLearnerId],
    undefined as never,
  );
  const iep = useData<any>(
    () => (firstLearnerId ? (api.getIEPForLearner(firstLearnerId) as any) : present<any>(undefined)),
    [firstLearnerId],
    undefined as never,
  );
  const activity = useData<any[]>(
    () => (firstLearnerId ? (api.getActivityFeed(firstLearnerId) as any) : present<any[]>([])),
    [firstLearnerId],
    [],
  );
  const homework = useData<any[]>(
    () => (firstLearnerId ? (api.listHomework(firstLearnerId) as any) : present<any[]>([])),
    [firstLearnerId],
    [],
  );
  const mastery = useData<any>(
    () => (firstLearnerId ? (api.getMasteryMap(firstLearnerId) as any) : present<any>(undefined)),
    [firstLearnerId],
    undefined as never,
  );
  const team = useData<any[]>(
    () => (firstLearnerId ? (api.listTeamMembers(firstLearnerId) as any) : present<any[]>([])),
    [firstLearnerId],
    [],
  );
  const recs = useData<any[]>(
    () => (firstLearnerId ? (api.listRecommendations(firstLearnerId) as any) : present<any[]>([])),
    [firstLearnerId],
    [],
  );

  const summaryBits = [
    (dash.data as any)?.lessonRuns?.length ? `${(dash.data as any).lessonRuns.length} recent lessons` : null,
    ((iep.data as any)?.goals?.length) ? `${(iep.data as any).goals.length} IEP goals` : null,
    homework.data?.length ? `${homework.data.length} homework` : null,
    activity.data?.length ? `${activity.data.length} updates` : null,
    ((mastery.data as any)?.skills?.length ?? (mastery.data as any)?.subjects?.length)
      ? `${(mastery.data as any).skills?.length ?? (mastery.data as any).subjects?.length} skills tracked`
      : null,
    team.data?.length ? `${team.data.length} on care team` : null,
    recs.data?.length ? `${recs.data.length} tips` : null,
  ].filter(Boolean);

  const open = (l: Learner) => {
    setDetail({ kind: "learner", id: l.id, title: `${l.firstName} ${l.lastName}` });
    setScreen("learner-detail");
  };

  return (
    <View>
      <Text style={s.title}>{rosterView ? "Your learners" : `Hi, ${currentUser?.firstName ?? "there"}.`}</Text>
      <Text style={s.sub}>Tap a learner to see progress, goals, and their care team.</Text>
      {!rosterView && summaryBits.length > 0 ? (
        <Card>
          <Text style={s.summaryHeading}>{r.data?.[0]?.firstName ?? "Your learner"} at a glance</Text>
          <Text style={s.summaryBits}>{summaryBits.join(" · ")}</Text>
        </Card>
      ) : null}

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
  summaryHeading: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  summaryBits: { fontSize: 12.5, color: C.muted, marginTop: 4 },
});

