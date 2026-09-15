import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, CalendarEvent, Session } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";

/**
 * GL-F05: `endsAt` is null when the session records no duration (the
 * therapist feed used to assume 45 minutes for every session), so this
 * returns null instead of rendering "Invalid Date".
 */
const time = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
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
  const t = useTranslations("mobile.pages.parentCalendar");
  const parentId = useSessionUserId();
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { scope, list: learnerList, active: learner, activeId, setActiveLearnerId, mustChoose, noAccess, loading, permitted } =
    useGuardianLearners({ permission: "caregiver.schedule.view" });
  const month = new Date().toISOString().slice(0, 7);
  const r = useData<CalendarEvent[]>(
    () => (learner && permitted ? api.listCalendarEvents(learner.id, month) : present<CalendarEvent[]>([])),
    [learner?.id, permitted],
    [],
  );
  // Web parity (CalendarView): alongside calendar events the page also reads the
  // learner's scheduled lesson sessions to surface an upcoming-session count.
  const sessions = useData<Session[]>(
    () => (learner && permitted ? api.listSessions(learner.id) : present<Session[]>([])),
    [learner?.id, permitted],
    [],
  );
  const sessionCount = sessions.data?.length ?? 0;

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>
        {learner
          ? `${t("upcomingFor", { name: learner.firstName })}${sessionCount ? ` · ${t("scheduledSessions", { count: sessionCount })}` : ""}`
          : t("upcomingGeneric")}
      </Text>
      <LearnerSwitcher list={learnerList} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!learner} permitted={permitted} loading={loading} sectionKey="calendar">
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
                        {day(e.startsAt)} · {time(e.startsAt)}
                        {time(e.endsAt) ? `–${time(e.endsAt)}` : ""}
                        {e.focus ? ` · ${e.focus}` : ""}
                      </Text>
                    </View>
                    <Tag label={e.kind.replace("_", " ")} tone={kindTone[e.kind] ?? "info"} />
                  </View>
                </Card>
              ))}
            </View>
          )}
        </DataState>
      </ScopeGate>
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
