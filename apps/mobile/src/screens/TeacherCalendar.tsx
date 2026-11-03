import { View } from "react-native";
import { api } from "@mobile/shared";
import type { TeacherCalendarEvent } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { MobileCard } from "@mobile/components/mobile-foundation";
import { BodyText, ResultState, ScreenTitle, StatusBadge, MetaText } from "@mobile/components/mobile-staff-caregiver";

const TONE: Record<string, "ok" | "warn" | "info"> = { iep: "info", lessons: "ok", meetings: "warn" };
const LABEL: Record<string, string> = { iep: "iep", lessons: "lesson", meetings: "meeting" };

/** Teacher calendar — REAL: derived events (IEP reviews, invite expiries, lessons) from
 *  family-svc, sorted soonest-first. Mirrors the web teacher calendar's data. */
export function TeacherCalendar() {
  const t = useTranslations("mobile.pages.teacherCalendar");
  const r = useData<TeacherCalendarEvent[]>(() => api.listTeacherCalendar(), [], []);
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

  return (
    <View>
      <ScreenTitle title={t("title")} subtitle={t("sub")} />
      <ResultState<TeacherCalendarEvent[]> r={r} isEmpty={(d) => d.length === 0}>
        {(list) => (
          <View style={{ gap: 12 }}>
            {[...list].sort((a, b) => +new Date(a.date) - +new Date(b.date)).map((e) => (
              <MobileCard key={e.id}>
                <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <BodyText numberOfLines={2}>{e.title}</BodyText>
                    <MetaText>{fmt(e.date)}</MetaText>
                  </View>
                  <StatusBadge label={LABEL[e.kind] ? t(LABEL[e.kind]) : e.kind} tone={TONE[e.kind] ?? "info"} />
                </View>
              </MobileCard>
            ))}
          </View>
        )}
      </ResultState>
    </View>
  );
}
