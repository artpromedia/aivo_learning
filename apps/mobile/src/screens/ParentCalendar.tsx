import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, CalendarEvent, Session } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { LearnerSwitcher, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";

const time = (iso: string) => {
  const d = new Date(iso);
  const h = d.getHours();
  const ap = h >= 12 ? "PM" : "AM";
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:${String(d.getMinutes()).padStart(2, "0")} ${ap}`;
};
const day = (iso: string) => new Date(iso).toDateString();
const kindTone: Record<string, "ok" | "warn" | "info"> = { ai_lesson: "info", therapy: "ok", meeting: "warn", assessment: "warn" };

/** Parent calendar — REAL: the first learner's upcoming events (listCalendarEvents). */
export function ParentCalendar() {
  const {  } = useApp();
  const parentId = useSessionUserId();
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { roster: learners, list: learnerList, active: learner, setActiveLearnerId } = useGuardianLearners();
  const month = new Date().toISOString().slice(0, 7);
  const r = useData<CalendarEvent[]>(
    () => (learner ? api.listCalendarEvents(learner.id, month) : present<CalendarEvent[]>([])),
    [learner?.id],
    [],
  );
  // Web parity (CalendarView): alongside calendar events the page also reads the
  // learner's scheduled lesson sessions to surface an upcoming-session count.
  const sessions = useData<Session[]>(
    () => (learner ? api.listSessions(learner.id) : present<Session[]>([])),
    [learner?.id],
    [],
  );
  const sessionCount = sessions.data?.length ?? 0;

  return (
    <View>
      <Text style={s.title}>Calendar</Text>
      <Text style={s.sub}>
        {learner
          ? `Upcoming for ${learner.firstName}${sessionCount ? ` · ${sessionCount} scheduled session${sessionCount === 1 ? "" : "s"}` : ""}`
          : "Upcoming sessions and meetings."}
      </Text>
      <LearnerSwitcher list={learnerList} activeId={learner?.id} onPick={setActiveLearnerId} />
      <DataState<CalendarEvent[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(events) => (
          <View style={{ gap: 10 }}>
            {events.map((e) => (
              <Card key={e.id}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
                  <View style={[s.dot, { backgroundColor: e.color || C.primary }]} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.evTitle} numberOfLines={1}>{e.title}</Text>
                    <Text style={s.evMeta} numberOfLines={1}>
                      {day(e.startsAt)} · {time(e.startsAt)}–{time(e.endsAt)}{e.focus ? ` · ${e.focus}` : ""}
                    </Text>
                  </View>
                  <Tag label={e.kind.replace("_", " ")} tone={kindTone[e.kind] ?? "info"} />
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
  dot: { width: 10, height: 10, borderRadius: 5 },
  evTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  evMeta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
});
