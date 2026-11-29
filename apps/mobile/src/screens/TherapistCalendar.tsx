import { View } from "react-native";
import { api } from "@mobile/shared";
import type { Session } from "@mobile/shared";
import { useSessionTenantId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { MobileCard } from "@mobile/components/mobile-foundation";
import { BodyText, MetaText, ResultState, ScreenTitle, SectionTitle, StatusBadge } from "@mobile/components/mobile-staff-caregiver";

/**
 * GL-F05: `endsAt` is null when the session records no duration (the
 * therapist feed used to assume 45 minutes for every session), so this
 * returns null instead of rendering "Invalid Date".
 */
const time = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${((d.getHours() + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, "0")}${d.getHours() >= 12 ? "pm" : "am"}`;
};
/** Local-day bucket key + header label ("Tue Jul 14 2026"). */
const day = (iso: string) => new Date(iso).toDateString();
const kindTone: Record<string, "ok" | "warn" | "info"> = { ai_lesson: "info", therapy: "ok", meeting: "warn", assessment: "warn" };

/**
 * Therapist calendar — REAL: the same listTherapySessions feed the Sessions
 * tab consumes (family-svc GET /api/family/therapist/sessions), regrouped as
 * a day-by-day agenda. Web has no /therapist/calendar route, so this is a
 * mobile-native view over the therapist's real schedule — never a static
 * catalog. Upcoming days render first (today/soonest at the top) so "what's
 * next" is the first thing on screen; past days follow, most recent first.
 */
export function TherapistCalendar() {
  // Therapist surfaces are tenant-scoped: a real tenant is required, never a
  // synthetic "family" tenant. Fail closed via the ErrorBoundary (RS-P1-04).
  const tid = useSessionTenantId();
  const t = useTranslations("mobile.pages.therapistCalendar");
  const r = useData<Session[]>(() => api.listTherapySessions(tid), [tid], []);
  return (
    <View>
      <ScreenTitle title={t("title")} subtitle={t("sub")} />
      <ResultState<Session[]> r={r} isEmpty={(d) => d.length === 0}>
        {(list) => {
          // A session is "upcoming" until it has fully ended — an in-progress
          // session still belongs at the top of the agenda, not in history.
          const now = Date.now();
          // GL-F05: a session with no recorded duration has no end, so
          // "upcoming" falls back to its START rather than NaN (which
          // compares false and quietly hid every such session).
          const isUpcoming = (e: Session) =>
            new Date(e.endsAt ?? e.startsAt).getTime() >= now;
          const byStart = (a: Session, b: Session) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
          const upcoming = list.filter(isUpcoming).sort(byStart);
          const past = list.filter((e) => !isUpcoming(e)).sort((a, b) => byStart(b, a));
          // Bucket by local day. Map preserves insertion order, so inserting
          // in [upcoming…, past…] order IS the final render order — no second
          // sort pass needed. A day that spans the boundary (one session done,
          // one later today) buckets under its first-inserted group, which is
          // always the upcoming group because upcoming is inserted first.
          const days = new Map<string, { label: string; past: boolean; rows: Session[] }>();
          for (const e of [...upcoming, ...past]) {
            const key = day(e.startsAt);
            const bucket = days.get(key) ?? { label: key, past: !isUpcoming(e), rows: [] };
            bucket.rows.push(e);
            days.set(key, bucket);
          }
          return (
            <View style={{ gap: 20 }}>
              {[...days.values()].map((d) => (
                <View key={d.label}>
                  <SectionTitle>{d.label}{d.past ? t("pastSuffix") : ""}</SectionTitle>
                  <View style={{ gap: 12 }}>
                    {d.rows.map((e) => (
                      <MobileCard key={e.id} testID={`therapist-calendar-session-${e.id}`}>
                        <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <BodyText numberOfLines={2}>{e.title}</BodyText>
                            <MetaText numberOfLines={2}>
                              {time(e.startsAt)}
                              {time(e.endsAt) ? `–${time(e.endsAt)}` : ""}
                              {e.focus ? ` · ${e.focus}` : ""}
                            </MetaText>
                          </View>
                          <StatusBadge label={e.kind.replace("_", " ")} tone={kindTone[e.kind] ?? "info"} />
                        </View>
                      </MobileCard>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          );
        }}
      </ResultState>
    </View>
  );
}
