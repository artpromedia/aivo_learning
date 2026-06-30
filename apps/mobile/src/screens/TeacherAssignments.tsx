import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";

/**
 * Teacher → assignments (web parity: /teacher/assignments → api.listGradeAssignments
 * + api.listGradeCategories). Read view of the class's graded assignments by
 * category; creation/grading stays on the richer web surface.
 */
export function TeacherAssignments() {
  const categories = useData<any[]>(() => api.listGradeCategories() as any, [], []);
  const assignments = useData<any[]>(() => api.listGradeAssignments() as any, [], []);
  const catName = (id: string) => (categories.data ?? []).find((c) => c.id === id)?.name ?? "Uncategorized";

  return (
    <View>
      <Text style={s.title}>Assignments</Text>
      <Text style={s.sub}>Graded assignments for your class, by category.</Text>
      <DataState<any[]> r={assignments} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((a) => (
              <Card key={a.id}>
                <View style={s.row}>
                  <Text style={s.name}>{a.title ?? a.name ?? "Assignment"}</Text>
                  {typeof a.points === "number" ? <Text style={s.points}>{a.points} pts</Text> : null}
                </View>
                <Text style={s.meta}>
                  {[a.categoryId ? catName(a.categoryId) : null, a.dueDate ? `due ${a.dueDate}` : null].filter(Boolean).join(" · ")}
                </Text>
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
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontWeight: "800", fontSize: 14, color: C.ink, flexShrink: 1 },
  points: { fontWeight: "800", fontSize: 12.5, color: C.primary },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 3 },
});
