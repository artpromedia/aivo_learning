import * as React from "react";
import { View, Pressable } from "react-native";
import { Text } from "../components/ApprovedType";
import { C } from "@mobile/theme";
import { getLessonShellSummary, type LessonShellSummaryRow } from "@/lib/api/lesson-shell";
import { LearnerSkillProgress } from "@mobile/components/LearnerSkillProgress";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { Skeleton } from "@mobile/components/StateKit";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { navIntent } from "@mobile/routeParity";
import { FORBIDDEN_CODES, NOT_FOUND_CODES, Stat, s } from "@mobile/screens/SessionReview";

export function LearnerSessionReview({ tablet }: { tablet?: boolean }) {
  const { navigate } = useApp();
  const intent = useRouteIntent("learner-session-review");
  const t = useTranslations("learner.lesson");
  const reviewT = useTranslations("mobile.pages.sessionReview");
  const statesT = useTranslations("mobile.states");
  const actionsT = useTranslations("common.actions");
  const sessionId = intent?.params.sessionId ?? "";
  const row = useData<LessonShellSummaryRow | undefined>(
    () => (sessionId ? getLessonShellSummary(sessionId) : present<LessonShellSummaryRow | undefined>(undefined)),
    [sessionId],
    undefined as never,
  );

  const back = React.useCallback(() => {
    navigate("tutors", {
      intent: navIntent({
        canonicalPath: "/learner/stages",
        role: "learner",
        screen: "tutors",
        parentDestination: "home",
      }),
    });
  }, [navigate]);

  const notFound = (
    <RecoveryCard
      kind="not-found"
      title={reviewT("notFoundLessonTitle")}
      body={reviewT("notFoundBody")}
      actions={[{ label: t("completeBack"), onPress: back }]}
    />
  );
  if (!sessionId) return <View testID="learner-session-review-not-found">{notFound}</View>;
  if (row.status === "loading") {
    return <View testID="learner-session-review-loading"><Skeleton lines={4} /></View>;
  }
  if (row.status === "error" && NOT_FOUND_CODES.has(row.error?.code ?? "")) {
    return <View testID="learner-session-review-not-found">{notFound}</View>;
  }
  if (row.status === "error" && FORBIDDEN_CODES.has(row.error?.code ?? "")) {
    return (
      <View testID="learner-session-review-not-yours">
        <RecoveryCard
          kind="forbidden"
          title={reviewT("notYoursTitle")}
          body={reviewT("notYoursBody")}
          actions={[{ label: t("completeBack"), onPress: back }]}
        />
      </View>
    );
  }
  if (row.status === "error") {
    return (
      <View testID="learner-session-review-error">
        <RecoveryCard
          kind="upstream-unavailable"
          title={statesT("errorTitle")}
          body={statesT("errorBody")}
          actions={[
            { label: actionsT("tryAgain"), onPress: row.reload, testID: "learner-session-review-retry" },
            { label: t("completeBack"), onPress: back, kind: "secondary" },
          ]}
        />
      </View>
    );
  }
  if (!row.data?.summary || row.data.sessionId !== sessionId) return <View testID="learner-session-review-not-found">{notFound}</View>;

  const summary = row.data.summary;
  const independent = summary.scored === true ? summary.independent : undefined;
  const gradedTotal = independent ? independent.solo + independent.supported : 0;
  return (
    <View testID="learner-session-review-root" style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <Pressable
        onPress={back}
        accessibilityRole="button"
        accessibilityLabel={t("completeBack")}
        style={s.backRow}
      >
        <Icon name="chevronLeft" size={18} color={C.ink} />
        <Text testID="learner-session-review-back" style={s.backText}>{t("completeBack")}</Text>
      </Pressable>
      <View style={s.card}>
        <Text style={s.title} accessibilityRole="header">{reviewT("title")}</Text>
        <Text style={s.headline}>{summary.lesson}</Text>
        <View style={s.statRow}>
          <Stat label={reviewT("statStars")} value={String(summary.stars)} />
          <Stat label={reviewT("statMinutes")} value={String(summary.mins)} />
          <Stat label={reviewT("statHints")} value={String(summary.hintsUsed)} />
        </View>
        {independent && gradedTotal > 0 ? (
          <Text testID="learner-session-review-independent" style={s.estimateSplit}>
            {t("completeIndependent", { solo: independent.solo, total: gradedTotal })}
          </Text>
        ) : null}
        {summary.scored === false ? (
          <View testID="complete-unscored" style={s.explainer}>
            <Text style={s.explainerLine}>{t("completeUnscoredChip")}</Text>
            <Text style={s.explainerNote}>{t("completeUnscoredBody")}</Text>
          </View>
        ) : null}
        <LearnerSkillProgress skills={row.data.skillProgress ?? []} partial={row.data.skillProgress === undefined} />
      </View>
    </View>
  );
}
