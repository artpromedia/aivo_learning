import * as React from "react";
import { View, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET, colorWithAlpha } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TeacherGradebook as Gradebook, TeacherGradebookLearner, PointsGradebook } from "@mobile/shared";
import { masteryColor, masteryBand, trendArrow } from "@/lib/grade";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { MobileCard } from "@mobile/components/mobile-foundation";
import { ResultState, ScreenTitle, StatusBadge, UnavailableValue } from "@mobile/components/mobile-staff-caregiver";
import { Icon } from "@mobile/icons";

const EMPTY: Gradebook = { subjects: [], learners: [] };
const EMPTY_POINTS: PointsGradebook = { categories: [], learners: [] };

/** Teacher gradebook — Mastery (skill mastery) and Grades (points/letter) tabs, both read-only
 *  on mobile (authoring is web). Shares lib/grade helpers with the web. */
export function TeacherGradebook() {
  const t = useTranslations("mobile.pages.teacherGradebook");
  const scoreT = useTranslations("mobileStaffCaregiver.teacherGradebook");
  const [tab, setTab] = React.useState<"mastery" | "grades">("mastery");
  const mastery = useData<Gradebook>(() => api.getTeacherGradebook(), [], EMPTY);
  const points = useData<PointsGradebook>(() => api.getPointsGradebook(), [], EMPTY_POINTS);
  const [sel, setSel] = React.useState<TeacherGradebookLearner | null>(null);

  return (
    <View>
      <ScreenTitle title={t("title")} subtitle={t("sub")} />

      <View style={s.segment} accessibilityRole="tablist">
        {(["mastery", "grades"] as const).map((k) => (
          <Pressable
            key={k}
            onPress={() => setTab(k)}
            style={[s.segBtn, tab === k && s.segBtnActive]}
            testID={`teacher-gradebook-tab-${k}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === k }}
          >
            <Text style={[s.segText, tab === k && s.segTextActive]}>{k === "mastery" ? t("tabMastery") : t("tabGrades")}</Text>
          </Pressable>
        ))}
      </View>

      {tab === "mastery" ? (
        <ResultState<Gradebook> r={mastery} isEmpty={(d) => !d || d.learners.length === 0}>
          {(gb) => (
            <View style={{ gap: SPACE.sm }}>
              {gb.learners.map((l) => (
                <Pressable
                  key={l.learnerId}
                  onPress={() => setSel(l)}
                  accessibilityRole="button"
                  testID={`teacher-gradebook-mastery-${l.learnerId}`}
                >
                  <MobileCard>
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
                        <StatusBadge label={t("insufficientEvidence")} tone="neutral" />
                      ) : (
                        <Text style={[s.pct, { color: masteryColor(l.avgMastery) }]}>{l.avgMastery}%</Text>
                      )}
                      <Icon name="chevron" size={16} color={C.slateMutedLight} />
                    </View>
                  </MobileCard>
                </Pressable>
              ))}
            </View>
          )}
        </ResultState>
      ) : (
        <ResultState<PointsGradebook> r={points} isEmpty={(d) => !d || d.learners.length === 0 || !d.learners.some((l) => l.scoredCount > 0)}>
          {(pg) => (
            <View style={{ gap: SPACE.sm }}>
              {pg.learners.map((l) => (
                <MobileCard key={l.learnerId} testID={`teacher-gradebook-points-${l.learnerId}`}>
                  <View style={s.row}>
                    <Text style={[s.name, { flex: 1 }]} numberOfLines={1}>{l.name}</Text>
                    {l.scoredCount > 0 ? (
                      <Text style={[s.pct, { color: masteryColor(l.weightedGrade) }]}>{l.weightedGrade}% {l.letterGrade}</Text>
                    ) : (
                      <UnavailableValue reason={scoreT("noScoreYet")} />
                    )}
                  </View>
                </MobileCard>
              ))}
            </View>
          )}
        </ResultState>
      )}

      <Modal visible={sel !== null} transparent animationType="slide" onRequestClose={() => setSel(null)}>
        <View style={s.backdrop}>
          <View style={s.sheet} testID="teacher-gradebook-mastery-detail">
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
                      <UnavailableValue reason={t("noObservations")} />
                    ) : (
                      <Text style={[s.pct, { color: masteryColor(e.mastery) }]}>{e.mastery}%</Text>
                    )}
                  </View>
                ))
              )}
            </ScrollView>
            <Pressable
              onPress={() => setSel(null)}
              style={s.close}
              accessibilityRole="button"
              testID="teacher-gradebook-close-mastery"
            >
              <Text style={s.closeText}>{t("close")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  segment: { flexDirection: "row", backgroundColor: C.slateSurface, borderRadius: RADIUS.action, padding: SPACE.xs, marginBottom: SPACE.md },
  segBtn: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: TARGET.min, paddingVertical: SPACE.xs, borderRadius: RADIUS.action },
  segBtnActive: { backgroundColor: C.card },
  segText: { fontWeight: "800", fontSize: 14, color: C.muted },
  segTextActive: { color: C.ink },
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink },
  meta: { fontSize: 14, color: C.muted, marginTop: SPACE.xs },
  pct: { fontWeight: "800", fontSize: 16 },
  backdrop: { flex: 1, backgroundColor: colorWithAlpha(C.ink, 0.4), justifyContent: "flex-end" },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, padding: SPACE.lg, paddingBottom: SPACE.xl },
  sheetTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink },
  sheetSub: { fontSize: 14, color: C.muted, marginTop: SPACE.xs, marginBottom: SPACE.sm },
  skillRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, paddingVertical: SPACE.sm, borderTopWidth: 1, borderTopColor: C.border },
  skillName: { fontWeight: "800", fontSize: 14, color: C.ink },
  trend: { fontSize: 14, fontWeight: "800", color: C.muted },
  empty: { fontSize: 14, color: C.muted, paddingVertical: SPACE.md, textAlign: "center" },
  close: { marginTop: SPACE.md, minHeight: TARGET.min, alignItems: "center", justifyContent: "center" },
  closeText: { fontWeight: "800", fontSize: 14, color: C.primary },
});
