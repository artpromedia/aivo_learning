/**
 * Teacher will-teach preview — native twin of the web WillTeachClient
 * (syllabus-sync S3). Same read (family-svc /api/teacher/will-teach → the
 * canonical brain-svc resolver per learner), so the preview can never
 * disagree with the runtime. A 409 feature_disabled answer renders the
 * labeled disabled state; failed resolutions render an honest failures
 * block, never fabricated rows.
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { SUBJECT_IDS, SUBJECT_NAME_KEYS, type SubjectId } from "@/lib/subjects/canonical";
import { useErrorText } from "@mobile/lib/useErrorText";
import { useData } from "@mobile/useData";
import { C, FONT, RADIUS } from "@mobile/theme";
import { getTeacherWillTeach, type WillTeachResponse } from "@/lib/api/will-teach";


export function WillTeachSection() {
  const t = useTranslations("teacher.willTeach");
  const tsn = useTranslations("subjectNames");
  const errorText = useErrorText();
  const [subject, setSubject] = React.useState<SubjectId>("math");
  const result = useData<WillTeachResponse | null>(
    () => getTeacherWillTeach(subject),
    [subject],
    null as never,
  );

  const disabled =
    result.status === "error" &&
    ((result.error?.details as { error?: string } | undefined)?.error === "feature_disabled" ||
      result.error?.code === "SVC_409");

  return (
    <View style={{ gap: 12 }}>
      <Text style={s.sub}>{t("subtitle")}</Text>
      <View style={s.segRow}>
        {SUBJECT_IDS.map((sub) => (
          <Pressable
            key={sub}
            accessibilityRole="button"
            accessibilityState={{ selected: subject === sub }}
            onPress={() => setSubject(sub)}
            style={[s.seg, subject === sub && s.segActive]}
          >
            <Text style={[s.segText, subject === sub && s.segTextActive]}>{tsn(SUBJECT_NAME_KEYS[sub])}</Text>
          </Pressable>
        ))}
      </View>

      {disabled ? (
        <View style={s.noticeCard}>
          <Text style={s.noticeTitle}>{t("disabledTitle")}</Text>
          <Text style={s.noticeBody}>{t("disabledBody")}</Text>
        </View>
      ) : result.status === "loading" ? (
        <Text style={s.metaLine}>{t("loading")}</Text>
      ) : result.status === "error" || !result.data ? (
        <View style={s.noticeCard} accessibilityRole="alert">
          <Text style={s.noticeBody}>{errorText(result.error, t("loading"))}</Text>
        </View>
      ) : result.data.rows.length === 0 && result.data.failures.length === 0 ? (
        <View style={s.noticeCard}>
          <Text style={s.noticeTitle}>{t("emptyTitle")}</Text>
          <Text style={s.noticeBody}>{t("emptyBody")}</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {result.data.rows.map((row) => (
            <View key={row.learner.id} style={s.card}>
              <View style={s.rowHead}>
                <Text style={s.learnerName} numberOfLines={1}>
                  {row.learner.name}
                  {row.learner.gradeLevel ? `  ·  ${t("gradeLabel", { grade: row.learner.gradeLevel })}` : ""}
                </Text>
                <Text style={[s.stateChip, row.resolution.degradationReason ? s.stateWarn : s.stateOk]}>
                  {row.resolution.degradationReason ? "▲" : "●"}{" "}
                  {row.resolution.curriculumSource ?? row.resolution.resolutionState}
                </Text>
              </View>
              {row.resolution.unitTitle ? <Text style={s.unit}>{row.resolution.unitTitle}</Text> : null}
              {row.resolution.objectiveTexts.map((o) => (
                <Text key={o} style={s.objective}>
                  • {o}
                </Text>
              ))}
              {row.resolution.degradationReason ? (
                <Text style={s.degraded}>{t("degradedLine", { reason: row.resolution.degradationReason })}</Text>
              ) : null}
            </View>
          ))}
          {result.data.failures.length > 0 ? (
            <View style={s.noticeCard} accessibilityRole="alert">
              <Text style={s.noticeTitle}>{t("failuresHeading", { count: result.data.failures.length })}</Text>
              {result.data.failures.map((f) => (
                <Text key={f.learnerId} style={s.noticeBody}>
                  • {f.error}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  sub: { fontFamily: FONT.adult, fontSize: 13, color: C.ink2, lineHeight: 19 },
  segRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  seg: {
    minHeight: 44,
    justifyContent: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    paddingHorizontal: 14,
  },
  segActive: { borderColor: C.primary, backgroundColor: C.assistantWash },
  segText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.ink2 },
  segTextActive: { color: C.primary },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    padding: 14,
    gap: 4,
  },
  rowHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  learnerName: { flex: 1, fontFamily: FONT.adultBold, fontSize: 14.5, color: C.ink },
  stateChip: { fontFamily: FONT.adultBold, fontSize: 11.5 },
  stateOk: { color: C.successInkDeep },
  stateWarn: { color: C.warnInkDeep },
  unit: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.ink2 },
  objective: { fontFamily: FONT.adult, fontSize: 12.5, color: C.ink2, lineHeight: 18 },
  degraded: { fontFamily: FONT.adultBold, fontSize: 12, color: C.warnInkDeep, marginTop: 2 },
  metaLine: { fontFamily: FONT.adult, fontSize: 12.5, color: C.ink2 },
  noticeCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.warnBorder,
    backgroundColor: C.warnWashCream,
    padding: 14,
    gap: 4,
  },
  noticeTitle: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.warnInkDeepest },
  noticeBody: { fontFamily: FONT.adult, fontSize: 12.5, color: C.warnInkDeep, lineHeight: 18 },
});
