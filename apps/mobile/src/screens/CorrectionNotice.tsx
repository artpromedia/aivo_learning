import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { CorrectionExplanation } from "@/lib/contracts/corrections";
import { api, useResult } from "@mobile/shared";
import { useRouteIntent } from "@mobile/AppContext";
import { useLocale, useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";

type ScorePair = [number, number];

function validScorePair(before: unknown, after: unknown): ScorePair | null {
  const valid = (value: unknown): value is number =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1;
  return valid(before) && valid(after) ? [before, after] : null;
}

export function CorrectionNotice() {
  const t = useTranslations("correctionNotice");
  const { locale } = useLocale();
  const intent = useRouteIntent("correction-notice");
  const learnerId = intent?.params.learnerId ?? "";
  const incidentId = intent?.params.incidentId ?? "";
  const result = useResult<CorrectionExplanation>(
    () => api.getCorrectionExplanation(incidentId, learnerId),
    [incidentId, learnerId],
    {
      identity: [incidentId, learnerId],
      enabled: !!incidentId && !!learnerId,
    },
  );
  const explanation = result.status === "success" ? result.data : undefined;

  const formatPercent = (value: number) =>
    new Intl.NumberFormat(locale, { style: "percent" }).format(value);
  const formatDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? null
      : new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(date);
  };

  const skillLabel = (outcome: unknown) =>
    outcome === "recomputed"
      ? t("skillRecomputed")
      : outcome === "review_required"
        ? t("skillReviewRequired")
        : outcome === "retracted"
          ? t("skillRetracted")
          : t("skillUpdated");

  const unavailableRoute = !incidentId || !learnerId;
  const errorCode = result.status === "error" ? result.error?.code : undefined;
  const state = unavailableRoute
    ? "unavailable"
    : result.status === "loading"
      ? "loading"
      : errorCode === "SVC_403"
        ? "forbidden"
        : errorCode === "SVC_404"
          ? "notFound"
          : result.status === "error" || !explanation
            ? "unavailable"
            : "success";

  return (
    <ScrollView contentContainerStyle={s.content}>
      <View testID="correction-notice-root">
        <Text style={s.eyebrow}>{t("eyebrow")}</Text>
        <Text style={s.title}>{t("title")}</Text>
        {state === "loading" ? (
          <Text accessibilityLiveRegion="polite" style={s.body}>
            {t("loading")}
          </Text>
        ) : null}
        {state === "forbidden" ? (
          <Text accessibilityLiveRegion="polite" style={s.stateCard}>
            {t("notAvailable")}
          </Text>
        ) : null}
        {state === "notFound" ? (
          <Text accessibilityLiveRegion="polite" style={s.stateCard}>
            {t("notFound")}
          </Text>
        ) : null}
        {state === "unavailable" ? (
          <Text accessibilityLiveRegion="polite" style={s.unavailable}>
            {t("unavailable")}
          </Text>
        ) : null}
        {state === "success" && explanation ? (
          <View style={s.sections}>
            <View>
              <Text style={s.heading}>{t("whatChanged")}</Text>
              <Text style={s.body}>
                {typeof explanation.summary === "string"
                  ? explanation.summary
                  : ""}
              </Text>
            </View>
            <Text style={s.savedWork}>{t("savedWork")}</Text>
            {explanation.affected ? (
              <View style={s.skills}>
                <Text style={s.heading}>{t("skills")}</Text>
                {Array.isArray(explanation.skills) &&
                explanation.skills.length > 0 ? (
                  explanation.skills.map((skill, index) => {
                    const pair = validScorePair(skill.before, skill.after);
                    return (
                      <View
                        key={`${String(skill.outcome)}-${index}`}
                        style={s.skill}
                      >
                        <Text style={s.skillLabel}>
                          {skillLabel(skill.outcome)}
                        </Text>
                        {pair ? (
                          <View style={s.scoreRow}>
                            <View style={s.score}>
                              <Text style={s.scoreLabel}>{t("before")}</Text>
                              <Text style={s.scoreValue}>
                                {formatPercent(pair[0])}
                              </Text>
                            </View>
                            <View style={s.score}>
                              <Text style={s.scoreLabel}>{t("after")}</Text>
                              <Text style={s.scoreValue}>
                                {formatPercent(pair[1])}
                              </Text>
                            </View>
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                ) : (
                  <Text style={s.body}>{t("noSkillReceipts")}</Text>
                )}
              </View>
            ) : (
              <Text style={s.savedWork}>{t("notAffected")}</Text>
            )}
            {explanation.humanReviewPending ? (
              <Text style={s.reviewPending}>{t("reviewPending")}</Text>
            ) : null}
            {typeof explanation.asOf === "string" &&
            formatDate(explanation.asOf) ? (
              <Text style={s.updated}>
                {t("updated", { date: formatDate(explanation.asOf) ?? "" })}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { padding: 20, paddingBottom: 36 },
  eyebrow: {
    color: C.primary,
    fontFamily: FONT.adultBold,
    fontSize: 12,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    color: C.ink,
    fontFamily: FONT.heading,
    fontSize: 26,
    fontWeight: "700",
    marginBottom: 18,
    marginTop: 4,
  },
  sections: { gap: 16 },
  heading: {
    color: C.ink,
    fontFamily: FONT.adultBold,
    fontSize: 17,
    marginBottom: 6,
  },
  body: {
    color: C.muted,
    fontFamily: FONT.adultRegular,
    fontSize: 15,
    lineHeight: 22,
  },
  stateCard: {
    backgroundColor: C.card,
    borderColor: C.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    color: C.ink,
    fontFamily: FONT.adultRegular,
    fontSize: 15,
    lineHeight: 22,
    padding: 16,
  },
  unavailable: {
    backgroundColor: C.warnWash,
    borderColor: C.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    color: C.warnInk,
    fontFamily: FONT.adultRegular,
    fontSize: 15,
    lineHeight: 22,
    padding: 16,
  },
  savedWork: {
    backgroundColor: C.primaryWash,
    borderRadius: RADIUS.card,
    color: C.ink,
    fontFamily: FONT.adultRegular,
    fontSize: 15,
    lineHeight: 22,
    padding: 16,
  },
  skills: {
    borderColor: C.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  skill: {
    backgroundColor: C.card,
    borderRadius: RADIUS.card,
    gap: 8,
    padding: 12,
  },
  skillLabel: {
    color: C.ink,
    fontFamily: FONT.adultBold,
    fontSize: 15,
  },
  scoreRow: { flexDirection: "row", gap: 24 },
  score: { gap: 2 },
  scoreLabel: {
    color: C.muted,
    fontFamily: FONT.adultBold,
    fontSize: 12,
  },
  scoreValue: {
    color: C.ink,
    fontFamily: FONT.adultRegular,
    fontSize: 14,
  },
  reviewPending: {
    backgroundColor: C.warnWash,
    borderRadius: RADIUS.card,
    color: C.warnInk,
    fontFamily: FONT.adultRegular,
    fontSize: 15,
    lineHeight: 22,
    padding: 16,
  },
  updated: {
    color: C.muted,
    fontFamily: FONT.adultRegular,
    fontSize: 12,
  },
});
