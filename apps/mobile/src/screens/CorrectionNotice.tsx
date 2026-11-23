import { StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import type { CorrectionExplanation } from "@/lib/contracts/corrections";
import { api, useResult } from "@mobile/shared";
import { useRouteIntent } from "@mobile/AppContext";
import { useLocale, useTranslations } from "@mobile/i18n";
import { C, FONT } from "@mobile/theme";
import { MobileCard } from "@mobile/components/mobile-foundation";
import {
  ListGroup,
  ListGroupRow,
  ParentPage,
  ParentResultPanel,
  StatusPill,
  resultState,
  type ParentResultState,
} from "@mobile/components/mobile-parent";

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
  const resultView = resultState(result);
  const kind: ParentResultState["kind"] | null = unavailableRoute
    ? "unavailable"
    : result.status === "loading"
      ? "loading"
      : errorCode === "SVC_403"
        ? "permission"
        : errorCode === "SVC_404"
          ? "error"
          : result.status === "error"
            ? resultView.kind ?? "error"
            : !explanation
              ? "unavailable"
              : null;
  const stateTitle = unavailableRoute
    ? t("unavailable")
    : errorCode === "SVC_403"
      ? t("notAvailable")
      : errorCode === "SVC_404"
        ? t("notFound")
        : result.status === "error"
          ? t("unavailable")
          : undefined;

  return (
    <ParentPage
      title={t("title")}
      subtitle={t("eyebrow")}
      testID="correction-notice-root"
      connection={resultView.connection}
    >
      {kind ? (
        <ParentResultPanel
          kind={kind}
          title={stateTitle ?? (kind === "loading" ? t("loading") : undefined)}
          onRetry={errorCode === "SVC_404" || unavailableRoute ? undefined : resultView.onRetry}
        />
      ) : explanation ? (
        <View style={s.sections}>
          <MobileCard title={t("whatChanged")}>
            <Text style={s.body}>
              {typeof explanation.summary === "string" ? explanation.summary : ""}
            </Text>
          </MobileCard>
          <StatusPill label={t("savedWork")} tone="ok" />
          {explanation.affected ? (
            <MobileCard title={t("skills")}>
              {Array.isArray(explanation.skills) && explanation.skills.length > 0 ? (
                <ListGroup>
                  {explanation.skills.map((skill, index) => {
                    const pair = validScorePair(skill.before, skill.after);
                    return (
                      <View key={`${String(skill.outcome)}-${index}`}>
                        <ListGroupRow title={skillLabel(skill.outcome)} />
                        {pair ? (
                          <>
                            <ListGroupRow title={t("before")} meta={formatPercent(pair[0])} />
                            <ListGroupRow title={t("after")} meta={formatPercent(pair[1])} />
                          </>
                        ) : null}
                      </View>
                    );
                  })}
                </ListGroup>
              ) : (
                <Text style={s.body}>{t("noSkillReceipts")}</Text>
              )}
            </MobileCard>
          ) : (
            <Text style={s.savedWork}>{t("notAffected")}</Text>
          )}
          {explanation.humanReviewPending ? (
            <StatusPill label={t("reviewPending")} tone="warn" />
          ) : null}
          {typeof explanation.asOf === "string" && formatDate(explanation.asOf) ? (
            <Text style={s.updated}>{t("updated", { date: formatDate(explanation.asOf) ?? "" })}</Text>
          ) : null}
        </View>
      ) : null}
    </ParentPage>
  );
}

const s = StyleSheet.create({
  content: { padding: 20, paddingBottom: 36 },
  eyebrow: {
    color: C.actionBg,
    fontFamily: FONT.adultBold,
    fontSize: 12,
  },
  title: {
    color: C.ink,
    fontFamily: FONT.heading,
    fontSize: 28,
    marginBottom: 18,
    marginTop: 4,
  },
  sections: { gap: 16 },
  heading: {
    color: C.ink,
    fontFamily: FONT.adultBold,
    fontSize: 16,
    marginBottom: 6,
  },
  body: {
    color: C.muted,
    fontFamily: FONT.adultRegular,
    fontSize: 14,
    lineHeight: 22,
  },
  stateCard: {
    backgroundColor: C.card,
    borderColor: C.border,
    borderRadius: 8,
    borderWidth: 1,
    color: C.ink,
    fontFamily: FONT.adultRegular,
    fontSize: 14,
    lineHeight: 22,
    padding: 16,
  },
  unavailable: {
    backgroundColor: C.warnWash,
    borderColor: C.border,
    borderRadius: 8,
    borderWidth: 1,
    color: C.warnInk,
    fontFamily: FONT.adultRegular,
    fontSize: 14,
    lineHeight: 22,
    padding: 16,
  },
  savedWork: {
    backgroundColor: C.primaryWash,
    borderRadius: 8,
    color: C.ink,
    fontFamily: FONT.adultRegular,
    fontSize: 14,
    lineHeight: 22,
    padding: 16,
  },
  skills: {
    borderColor: C.border,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  skill: {
    backgroundColor: C.card,
    borderRadius: 8,
    gap: 8,
    padding: 12,
  },
  skillLabel: {
    color: C.ink,
    fontFamily: FONT.adultBold,
    fontSize: 14,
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
    borderRadius: 8,
    color: C.warnInk,
    fontFamily: FONT.adultRegular,
    fontSize: 14,
    lineHeight: 22,
    padding: 16,
  },
  updated: {
    color: C.muted,
    fontFamily: FONT.adultRegular,
    fontSize: 12,
  },
});
