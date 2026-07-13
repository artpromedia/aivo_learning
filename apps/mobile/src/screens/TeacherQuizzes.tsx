import * as React from "react";
import { View, Text, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TeacherQuiz, QuizResultRow } from "@mobile/shared";
import { masteryColor } from "@/lib/grade";
import { useData } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

const STATUS_TONE: Record<string, "ok" | "warn" | "info"> = { published: "ok", draft: "warn", archived: "info" };

/** Teacher quizzes — read-only on mobile (authoring is web): list quizzes + tap for results. */
export function TeacherQuizzes() {
  const t = useTranslations("mobile.pages.teacherQuizzes");
  const quizzes = useData<TeacherQuiz[]>(() => api.listQuizzes(), [], []);
  const [sel, setSel] = React.useState<TeacherQuiz | null>(null);

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      <DataState<TeacherQuiz[]> r={quizzes} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((q) => (
              <Pressable key={q.id} onPress={() => setSel(q)} accessibilityRole="button">
                <Card>
                  <View style={s.row}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.name} numberOfLines={1}>{q.title}</Text>
                      <Text style={s.meta}>{t("questionsSubmissions", { questions: q.questionCount ?? 0, submissions: q.submissionCount ?? 0 })}</Text>
                    </View>
                    <Tag label={q.status} tone={STATUS_TONE[q.status] ?? "info"} />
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
            <Text style={s.sheetTitle}>{sel?.title}</Text>
            {sel && <Results quizId={sel.id} />}
            <Pressable onPress={() => setSel(null)} style={s.close}><Text style={s.closeText}>{t("close")}</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Results({ quizId }: { quizId: string }) {
  const t = useTranslations("mobile.pages.teacherQuizzes");
  const results = useData<QuizResultRow[]>(() => api.getQuizResults(quizId), [quizId], []);
  // Web parity (/teacher/quizzes/[id]): the quiz detail route reads the full quiz
  // (questions + metadata). Mirror that read to show the quiz's question count.
  const quiz = useData<any>(() => api.getQuiz(quizId) as any, [quizId], undefined as never);
  const questionCount = (quiz.data as any)?.questions?.length ?? (quiz.data as any)?.quiz?.questionCount ?? null;
  return (
    <ScrollView style={{ maxHeight: 380, marginTop: 8 }}>
      {questionCount != null ? <Text style={s.meta}>{t("questionCount", { count: questionCount })}</Text> : null}
      <DataState<QuizResultRow[]> r={results} isEmpty={(d) => !d || d.length === 0}>
        {(rows) => (
          <View>
            {rows.map((r) => (
              <View key={r.id} style={s.resRow}>
                <Text style={[s.name, { flex: 1 }]} numberOfLines={1}>{r.name}</Text>
                <Text style={s.meta}>{r.score}/{r.maxScore}</Text>
                <Text style={[s.pct, { color: masteryColor(r.pctCorrect) }]}>{r.pctCorrect}%</Text>
              </View>
            ))}
          </View>
        )}
      </DataState>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  pct: { fontWeight: "800", fontSize: 15, width: 56, textAlign: "right" },
  backdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.4)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, padding: 20, paddingBottom: 28 },
  sheetTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink },
  resRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.border },
  close: { marginTop: 14, alignItems: "center", paddingVertical: 12 },
  closeText: { fontWeight: "800", fontSize: 14, color: C.primary },
});
