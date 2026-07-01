import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useData, present } from "@mobile/useData";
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

  // Web parity (/teacher/assignments): the page also reads the points gradebook
  // (class point totals per category/learner) and, per assignment, its scored
  // rows. Mirror the gradebook summary + the first assignment's scores.
  const gradebook = useData<any>(() => api.getPointsGradebook() as any, [], undefined as never);
  const firstAssignmentId = assignments.data?.[0]?.id ?? "";
  const scores = useData<any>(
    () => (firstAssignmentId ? (api.getAssignmentScores(firstAssignmentId) as any) : present<any>(undefined)),
    [firstAssignmentId],
    undefined as never,
  );
  const gbLearners = (gradebook.data as any)?.learners?.length ?? 0;
  const gbCategories = (gradebook.data as any)?.categories?.length ?? 0;
  const scoredCount = (scores.data as any)?.scores?.length ?? 0;
  const summaryBits = [
    gbLearners ? `${gbLearners} learners graded` : null,
    gbCategories ? `${gbCategories} categories` : null,
    scoredCount ? `${scoredCount} scores on latest` : null,
  ].filter(Boolean);

  return (
    <View>
      <Text style={s.title}>Assignments</Text>
      <Text style={s.sub}>Graded assignments for your class, by category.</Text>
      {summaryBits.length ? <Text style={s.strip}>{summaryBits.join(" · ")}</Text> : null}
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
  strip: { fontSize: 12.5, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontWeight: "800", fontSize: 14, color: C.ink, flexShrink: 1 },
  points: { fontWeight: "800", fontSize: 12.5, color: C.primary },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 3 },
});
