import { View } from "react-native";
import { C, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { CalendarEvent, Session } from "@mobile/shared";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { MobileCard } from "@mobile/components/mobile-foundation";
import { BodyText, MetaText, ResultState, ScreenTitle, StatusBadge, UnavailableValue } from "@mobile/components/mobile-staff-caregiver";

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
  const t = useTranslations("mobile.pages.parentCalendar");
  const tf = useTranslations("mobileFoundation");
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { scope, list: learnerList, active: learner, activeId, setActiveLearnerId, mustChoose, noAccess, loading, permitted } =
    useGuardianLearners({ permission: "caregiver.schedule.view" });
  // D2: the screen shows the current UTC month, and asks family-svc for
  // exactly that month (`month=YYYY-MM`, bounded at 500), not the newest 20.
  const month = new Date().toISOString().slice(0, 7);
  const r = useData<CalendarEvent[]>(
    () => (learner && permitted ? api.listCalendarEvents(learner.id, month) : present<CalendarEvent[]>([])),
    [learner?.id, permitted, month],
    [],
  );
  // Web parity (CalendarView): alongside calendar events the page also reads the
  // learner's scheduled lesson sessions to surface an upcoming-session count.
  const sessions = useData<Session[]>(
    () => (learner && permitted ? api.listSessions(learner.id) : present<Session[]>([])),
    [learner?.id, permitted],
    [],
  );
  const sessionCount =
    sessions.status === "success" && sessions.data != null ? sessions.data.length : null;

  return (
    <View>
      <ScreenTitle
        title={t("title")}
        subtitle={learner ? t("upcomingFor", { name: learner.firstName }) : t("upcomingGeneric")}
      />
      <LearnerSwitcher list={learnerList} activeId={activeId} onPick={setActiveLearnerId} />
      {learner && permitted && sessionCount !== null ? (
        <MetaText>{t("scheduledSessions", { count: sessionCount })}</MetaText>
      ) : null}
      {learner && permitted && (sessions.status === "error" || (sessions.status === "success" && sessions.data == null)) ? (
        <UnavailableValue reason={tf("unavailableBody")} onRetry={sessions.reload} />
      ) : null}
      <ScopeGate scope={scope} noAccess={noAccess} mustChoose={mustChoose} hasActive={!!learner} permitted={permitted} loading={loading} sectionKey="calendar">
        <ResultState<CalendarEvent[]> r={r} isEmpty={(d) => d.length === 0}>
          {(events) => (
            <View style={{ gap: 12 }}>
              {events.map((e) => (
                <MobileCard key={e.id}>
                  <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                    <View style={{ backgroundColor: e.color || C.primary, borderRadius: RADIUS.sm, height: 12, width: 12 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <BodyText numberOfLines={2}>{e.title}</BodyText>
                      <MetaText numberOfLines={2}>
                        {day(e.startsAt)} · {time(e.startsAt)}
                        {time(e.endsAt) ? `–${time(e.endsAt)}` : ""}
                        {e.focus ? ` · ${e.focus}` : ""}
                      </MetaText>
                    </View>
                    <StatusBadge label={e.kind.replace("_", " ")} tone={kindTone[e.kind] ?? "info"} />
                  </View>
                </MobileCard>
              ))}
            </View>
          )}
        </ResultState>
      </ScopeGate>
    </View>
  );
}
