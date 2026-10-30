import * as React from "react";
import { View, Text, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TeacherGradebook as Gradebook, TeacherGradebookLearner, PointsGradebook } from "@mobile/shared";
import { masteryColor, masteryBand, trendArrow } from "@/lib/grade";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { Card } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

const EMPTY: Gradebook = { subjects: [], learners: [] };
const EMPTY_POINTS: PointsGradebook = { categories: [], learners: [] };

/** Teacher gradebook — Mastery (skill mastery) and Grades (points/letter) tabs, both read-only
 *  on mobile (authoring is web). Shares lib/grade helpers with the web. */
export function TeacherGradebook() {
  const t = useTranslations("mobile.pages.teacherGradebook");
  const [tab, setTab] = React.useState<"mastery" | "grades">("mastery");
  const mastery = useData<Gradebook>(() => api.getTeacherGradebook(), [], EMPTY);
  const points = useData<PointsGradebook>(() => api.getPointsGradebook(), [], EMPTY_POINTS);
  const [sel, setSel] = React.useState<TeacherGradebookLearner | null>(null);

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>

      <View style={s.segment}>
        {(["mastery", "grades"] as const).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[s.segBtn, tab === k && s.segBtnActive]}>
            <Text style={[s.segText, tab === k && s.segTextActive]}>{k === "mastery" ? t("tabMastery") : t("tabGrades")}</Text>
          </Pressable>
        ))}
      </View>

      {tab === "mastery" ? (
        <DataState<Gradebook> r={mastery} isEmpty={(d) => !d || d.learners.length === 0}>
          {(gb) => (
            <View style={{ gap: 10 }}>
              {gb.learners.map((l) => (
                <Pressable key={l.learnerId} onPress={() => setSel(l)} accessibilityRole="button">
                  <Card>
                    <View style={s.row}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.name} numberOfLines={1}>{l.name}</Text>
                        <Text style={s.meta}>
                          {/* GL-F09: no observations is NOT a band. avgMastery
                              used to arrive as 0 for an unassessed learner, so
                              this line read "Emerging · 0 skills". */}
                          {l.avgMastery === null
                            ? t("noObservations")
                            : `${masteryBand(l.avgMastery)} · ${t("skillsCount", { count: l.entries.length })}`}
                        </Text>
                      </View>
                      {l.avgMastery === null ? (
                        <Text style={s.unknownChip}>{t("insufficientEvidence")}</Text>
                      ) : (
                        <Text style={[s.pct, { color: masteryColor(l.avgMastery) }]}>{l.avgMastery}%</Text>
                      )}
                      <Icon name="chevron" size={16} color={C.slateMutedLight} />
                    </View>
                  </Card>
                </Pressable>
              ))}
            </View>
          )}
        </DataState>
      ) : (
        <DataState<PointsGradebook> r={points} isEmpty={(d) => !d || d.learners.length === 0 || !d.learners.some((l) => l.scoredCount > 0)}>
          {(pg) => (
            <View style={{ gap: 10 }}>
              {pg.learners.map((l) => (
                <Card key={l.learnerId}>
                  <View style={s.row}>
                    <Text style={[s.name, { flex: 1 }]} numberOfLines={1}>{l.name}</Text>
                    {l.scoredCount > 0 ? (
                      <Text style={[s.pct, { color: masteryColor(l.weightedGrade) }]}>{l.weightedGrade}% {l.letterGrade}</Text>
                    ) : (
                      <Text style={s.meta}>—</Text>
                    )}
                  </View>
                </Card>
              ))}
            </View>
          )}
        </DataState>
      )}

      <Modal visible={sel !== null} transparent animationType="slide" onRequestClose={() => setSel(null)}>
        <View style={s.backdrop}>
          <View style={s.sheet}>
            <Text style={s.sheetTitle}>{sel?.name}</Text>
            <Text style={s.sheetSub}>
              {!sel
                ? ""
                : sel.avgMastery === null
                  ? t("noObservations")
                  : t("overallSummary", { band: masteryBand(sel.avgMastery), pct: sel.avgMastery })}
            </Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {(sel?.entries ?? []).length === 0 ? (
                <Text style={s.empty}>{t("noSkills")}</Text>
              ) : (
                (sel?.entries ?? []).map((e, i) => (
                  <View key={`${e.skill}-${i}`} style={s.skillRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.skillName} numberOfLines={1}>{e.skill}</Text>
                      <Text style={s.meta}>{e.subject}</Text>
                    </View>
                    <Text style={s.trend}>{trendArrow(e.trend)}</Text>
                    {e.mastery === null ? (
                      <Text style={s.meta}>—</Text>
                    ) : (
                      <Text style={[s.pct, { color: masteryColor(e.mastery) }]}>{e.mastery}%</Text>
                    )}
                  </View>
                ))
              )}
            </ScrollView>
            <Pressable onPress={() => setSel(null)} style={s.close}><Text style={s.closeText}>{t("close")}</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 12, lineHeight: 19 },
  segment: { flexDirection: "row", backgroundColor: C.slateSurface, borderRadius: RADIUS.pill, padding: 3, marginBottom: 14 },
  segBtn: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: RADIUS.pill },
  segBtnActive: { backgroundColor: C.card },
  segText: { fontWeight: "800", fontSize: 13, color: C.muted },
  segTextActive: { color: C.ink },
  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  pct: { fontWeight: "800", fontSize: 15 },
  backdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.4)", justifyContent: "flex-end" },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, padding: 20, paddingBottom: 28 },
  sheetTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 20, color: C.ink },
  sheetSub: { fontSize: 13, color: C.muted, marginTop: 2, marginBottom: 12 },
  skillRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.border },
  skillName: { fontWeight: "800", fontSize: 14, color: C.ink },
  unknownChip: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: C.border,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    fontSize: 11,
    fontWeight: "800",
    color: C.muted,
  },
  trend: { fontSize: 13, fontWeight: "800", color: C.muted },
  empty: { fontSize: 13.5, color: C.muted, paddingVertical: 16, textAlign: "center" },
  close: { marginTop: 14, alignItems: "center", paddingVertical: 12 },
  closeText: { fontWeight: "800", fontSize: 14, color: C.primary },
});
