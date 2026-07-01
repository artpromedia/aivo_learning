import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Session } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";

const time = (iso: string) => {
  const d = new Date(iso);
  return `${((d.getHours() + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, "0")}${d.getHours() >= 12 ? "pm" : "am"}`;
};
const day = (iso: string) => new Date(iso).toDateString();
const kindTone: Record<string, "ok" | "warn" | "info"> = { ai_lesson: "info", therapy: "ok", meeting: "warn", assessment: "warn" };

/**
 * Therapist sessions — REAL: listTherapySessions, and (web parity with
 * /therapist/sessions) tapping a session loads its persisted notes via
 * listTherapySessionNotes so the mobile view shows the same saved history.
 */
export function TherapistSessions() {
  const { currentUser } = useApp();
  const tid = currentUser?.tenantId ?? "family";
  const r = useData<Session[]>(() => api.listTherapySessions(tid), [tid], []);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const open = (r.data ?? []).find((e) => e.id === openId) ?? null;
  const notes = useData<api.TherapySessionNote[]>(
    () => (open ? api.listTherapySessionNotes(open.learnerId, open.id) : present<api.TherapySessionNote[]>([])),
    [open?.id],
    [],
  );
  return (
    <View>
      <Text style={s.title}>Sessions</Text>
      <Text style={s.sub}>Scheduled and past therapy sessions with session notes.</Text>
      <DataState<Session[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((e) => (
              <Card key={e.id}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open notes for ${e.title}`}
                  onPress={() => setOpenId((cur) => (cur === e.id ? null : e.id))}
                >
                  <View style={s.row}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.name} numberOfLines={1}>{e.title}</Text>
                      <Text style={s.meta} numberOfLines={1}>
                        {day(e.startsAt)} · {time(e.startsAt)}–{time(e.endsAt)}{e.focus ? ` · ${e.focus}` : ""}
                      </Text>
                    </View>
                    <Tag label={e.kind.replace("_", " ")} tone={kindTone[e.kind] ?? "info"} />
                  </View>
                </Pressable>
                {openId === e.id && (
                  <View style={s.notes}>
                    <Text style={s.notesHead}>Session notes</Text>
                    <DataState<api.TherapySessionNote[]> r={notes} isEmpty={(d) => !d || d.length === 0}>
                      {(rows) => (
                        <View style={{ gap: 8 }}>
                          {rows.map((n) => (
                            <View key={n.id}>
                              <Text style={s.noteMeta}>{day(n.createdAt)} · {n.kind}</Text>
                              <Text style={s.noteBody}>{n.body}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </DataState>
                  </View>
                )}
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
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  name: { fontSize: 15, fontWeight: "700", color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  notes: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E5E7EB" },
  notesHead: { fontSize: 12.5, fontWeight: "700", color: C.ink, marginBottom: 6 },
  noteMeta: { fontSize: 11.5, color: C.muted },
  noteBody: { fontSize: 13.5, color: C.ink, marginTop: 1 },
});
