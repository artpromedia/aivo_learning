import * as React from "react";
import { View, Text, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TeacherGradebook as Gradebook, TeacherGradebookLearner } from "@mobile/shared";
import { masteryColor, masteryBand, trendArrow } from "@/lib/grade";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

const EMPTY: Gradebook = { subjects: [], learners: [] };

/** Teacher gradebook — REAL: per-learner skill mastery (getTeacherGradebook). Tap a student
 *  for the per-skill breakdown. Mirrors the web gradebook; shares lib/grade helpers. */
export function TeacherGradebook() {
  const r = useData<Gradebook>(() => api.getTeacherGradebook(), [], EMPTY);
  const [sel, setSel] = React.useState<TeacherGradebookLearner | null>(null);

  return (
    <View>
      <Text style={s.title}>Gradebook</Text>
      <Text style={s.sub}>Skill mastery across your class — tap a student for details.</Text>
      <DataState<Gradebook> r={r} isEmpty={(d) => !d || d.learners.length === 0}>
        {(gb) => (
          <View style={{ gap: 10 }}>
            {gb.learners.map((l) => (
              <Pressable key={l.learnerId} onPress={() => setSel(l)} accessibilityRole="button">
                <Card>
                  <View style={s.row}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.name} numberOfLines={1}>{l.name}</Text>
                      <Text style={s.meta}>{masteryBand(l.avgMastery)} · {l.entries.length} skills</Text>
                    </View>
                    <Text style={[s.pct, { color: masteryColor(l.avgMastery) }]}>{l.avgMastery}%</Text>
                    <Icon name="chevron" size={16} color={C.slateMutedLight} />
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </DataState>

      <Modal visible={sel !== null} transparent animationType="slide" onRequestClose={() => setSel(null)}>
        <View style={s.backdrop}>
          <View style={s.sheet}>
            <Text style={s.sheetTitle}>{sel?.name}</Text>
            <Text style={s.sheetSub}>{sel ? `${masteryBand(sel.avgMastery)} · ${sel.avgMastery}% overall` : ""}</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {(sel?.entries ?? []).length === 0 ? (
                <Text style={s.empty}>No skills assessed yet for this student.</Text>
              ) : (
                (sel?.entries ?? []).map((e, i) => (
                  <View key={`${e.skill}-${i}`} style={s.skillRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.skillName} numberOfLines={1}>{e.skill}</Text>
                      <Text style={s.meta}>{e.subject}</Text>
                    </View>
                    <Text style={s.trend}>{trendArrow(e.trend)}</Text>
                    <Text style={[s.pct, { color: masteryColor(e.mastery) }]}>{e.mastery}%</Text>
                  </View>
                ))
              )}
            </ScrollView>
            <Pressable onPress={() => setSel(null)} style={s.close}><Text style={s.closeText}>Close</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  pct: { fontWeight: "800", fontSize: 15 },
  backdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.4)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, padding: 20, paddingBottom: 28 },
  sheetTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink },
  sheetSub: { fontSize: 13, color: C.muted, marginTop: 2, marginBottom: 12 },
  skillRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.border },
  skillName: { fontWeight: "800", fontSize: 14, color: C.ink },
  trend: { fontSize: 13, fontWeight: "800", color: C.muted },
  empty: { fontSize: 13.5, color: C.muted, paddingVertical: 16, textAlign: "center" },
  close: { marginTop: 14, alignItems: "center", paddingVertical: 12 },
  closeText: { fontWeight: "800", fontSize: 14, color: C.primary },
});
