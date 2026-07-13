import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TeacherCalendarEvent } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";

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
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      <DataState<TeacherCalendarEvent[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {[...list].sort((a, b) => +new Date(a.date) - +new Date(b.date)).map((e) => (
              <Card key={e.id}>
                <View style={s.row}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.name} numberOfLines={2}>{e.title}</Text>
                    <Text style={s.meta}>{fmt(e.date)}</Text>
                  </View>
                  <Tag label={LABEL[e.kind] ? t(LABEL[e.kind]) : e.kind} tone={TONE[e.kind] ?? "info"} />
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
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
});
