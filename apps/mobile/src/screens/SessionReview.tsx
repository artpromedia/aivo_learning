import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import type { SessionSummary } from "@aivo/lesson-shell";
import { getLessonShellSummary } from "@/lib/api/lesson-shell";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState, Skeleton } from "@mobile/components/StateKit";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { navIntent } from "@mobile/routeParity";

/**
 * Per-session lesson review for a guardian — web
 * /parent/learners/[learnerId]/sessions/[sessionId] parity (Design: AIVO
 * Parent Educator Review spec §1).
 *
 * BOTH route params are consumed, and neither is decorative:
 *   • sessionId IS the read — getLessonShellSummary(sessionId) (learning-svc
 *     through the BFF, the in-process mirror on setup-degrade). A 404 renders
 *     the honest not-found recovery, never a stand-in session.
 *   • learnerId is checked against the summary's OWN learnerId, so a link
 *     addressed to one child can never paint another child's session.
 *
 * Everything on screen comes from the SessionSummary payload: tutor + lesson,
 * date, minutes, hints, breaks, stars, the in-session estimate, the confidence
 * check-in, tutor observations, active supports, the recommended next step and
 * the homework tie. Absent fields render nothing — no provenance is invented,
 * and the payload carries no provider/model identity for this screen to leak.
 */

const NOT_FOUND_CODES = new Set(["NOT_FOUND", "SVC_404"]);
const FORBIDDEN_CODES = new Set(["FORBIDDEN", "SVC_403"]);

interface SummaryRow {
  sessionId: string;
  summary: SessionSummary;
  createdAt: string;
}

function explainerOutcomeKey(outcome: SessionSummary["explainerOutcome"]): string {
  switch (outcome) {
    case "watched":
      return "explainerWatched";
    case "partial":
      return "explainerPartial";
    case "skipped":
      return "explainerSkipped";
    case "fallback":
      return "explainerFallback";
    case "unavailable":
      return "explainerUnavailable";
    default:
      return "explainerOffered";
  }
}

export function SessionReview({ tablet }: { tablet?: boolean }) {
  return <ParentSessionReview tablet={tablet} />;
}

export function LearnerSessionReview({ tablet }: { tablet?: boolean }) {
  const { navigate } = useApp();
  const intent = useRouteIntent("learner-session-review");
  const t = useTranslations("learner.lesson");
  const reviewT = useTranslations("mobile.pages.sessionReview");
  const statesT = useTranslations("mobile.states");
  const actionsT = useTranslations("common.actions");
  const sessionId = intent?.params.sessionId ?? "";
  const row = useData<SummaryRow | undefined>(
    () => (sessionId ? getLessonShellSummary(sessionId) : present<SummaryRow | undefined>(undefined)),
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
  if (!row.data?.summary) return <View testID="learner-session-review-not-found">{notFound}</View>;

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
        <Text testID="learner-session-review-back" style={s.backText}>←  {t("completeBack")}</Text>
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
      </View>
    </View>
  );
}

function ParentSessionReview({ tablet }: { tablet?: boolean }) {
  const { navigate, goBack, canGoBack } = useApp();
  const intent = useRouteIntent("session-review");
  const t = useTranslations("mobile.pages.sessionReview");
  const summaryT = useTranslations("parent.lessonSummary");

  const learnerId = intent?.params.learnerId ?? intent?.learnerContext ?? "";
  const sessionId = intent?.params.sessionId ?? "";

  const row = useData<SummaryRow | undefined>(
    () => (sessionId ? getLessonShellSummary(sessionId) : present<SummaryRow | undefined>(undefined)),
    [sessionId],
    undefined as never,
  );

  const back = React.useCallback(() => {
    if (canGoBack) goBack();
    else navigate("sessions");
  }, [canGoBack, goBack, navigate]);

  const notFound = (
    <RecoveryCard
      kind="not-found"
      title={t("notFoundTitle")}
      body={t("notFoundBody")}
      actions={[{ label: t("back"), onPress: back }]}
    />
  );

  // No sessionId in the intent (a truncated link) is the same honest dead end
  // as a session the server has no summary for.
  if (!sessionId) return notFound;
  if (row.status === "error" && NOT_FOUND_CODES.has(row.error?.code ?? "")) return <View testID="session-review-not-found">{notFound}</View>;

  return (
    <View testID="session-review-root" style={{ maxWidth: tablet ? 760 : undefined, width: "100%" }}>
      <Pressable
        onPress={back}
        accessibilityRole="button"
        accessibilityLabel={t("back")}
        style={s.backRow}
      >
        <Text testID="session-review-back" style={s.backText}>←  {t("back")}</Text>
      </Pressable>

      <Text style={s.title} accessibilityRole="header">{t("title")}</Text>

      <DataState<SummaryRow | undefined> r={row} isEmpty={(d) => !d?.summary}>
        {(d) => {
          const summary = d!.summary;
          // The link named a learner: prove the session is THAT learner's
          // before rendering a word of it.
          if (learnerId && summary.learnerId && summary.learnerId !== learnerId) return notFound;
          return <SummaryBody summary={summary} t={t} summaryT={summaryT} />;
        }}
      </DataState>
    </View>
  );
}

function SummaryBody({
  summary,
  t,
  summaryT,
}: {
  summary: SessionSummary;
  t: (key: string, vals?: Record<string, string | number>) => string;
  summaryT: (key: string, vals?: Record<string, string | number>) => string;
}) {
  const estimateFrom = Math.round(summary.masteryFrom);
  const estimateTo = Math.round(summary.masteryTo);
  const parsedDate = Date.parse(summary.date);
  const dateText = Number.isFinite(parsedDate)
    ? new Date(parsedDate).toLocaleDateString()
    : summary.date;
  const meta = [summary.subject, summary.skillCode, dateText].filter(Boolean).join(" · ");
  const confidence = summary.confidence;

  return (
    <View style={[s.card, shadow(2)]}>
      <Text style={s.headline}>
        {t("finished", { learner: summary.learner, lesson: summary.lesson, tutor: summary.tutorName })}
      </Text>
      <Text style={s.meta}>{meta}</Text>

      <Text
        testID={summary.completed ? "session-review-completed" : undefined}
        style={[s.pill, summary.completed ? s.pillDone : s.pillOpen]}
        accessibilityRole="text"
      >
        {summary.completed ? t("completedPill") : t("notCompletedPill")}
      </Text>

      <View style={s.statRow}>
        <Stat label={t("statMinutes")} value={String(summary.mins)} />
        <Stat label={t("statHints")} value={String(summary.hintsUsed)} />
        <Stat label={t("statBreaks")} value={String(summary.breaks)} />
        <Stat label={t("statStars")} value={String(summary.stars)} />
      </View>

      <View style={s.estimateHead}>
        <Text style={s.estimateLabel}>{summaryT("inSessionEstimate")}</Text>
        <Text style={s.estimateValue}>{`${estimateFrom}% → ${estimateTo}%`}</Text>
      </View>
      <View
        style={s.estimateTrack}
        accessibilityRole="progressbar"
        accessibilityLabel={summaryT("inSessionEstimate")}
        accessibilityValue={{ min: 0, max: 100, now: estimateTo }}
      >
        <View style={[s.estimateFill, { width: `${Math.max(0, Math.min(100, estimateTo))}%` }]} />
      </View>
      <Text style={s.estimateDisclaimer}>{summaryT("estimateDisclaimer")}</Text>
      {summary.independent ? (
        <Text style={s.estimateSplit}>
          {summaryT("independentSplit", {
            solo: summary.independent.solo,
            supported: summary.independent.supported,
          })}
        </Text>
      ) : null}

      {summary.flagsUsed.length > 0 ? (
        <>
          <Text style={s.sectionHead}>{t("noticed")}</Text>
          {summary.flagsUsed.map((flag) => (
            <Text key={flag} style={s.bodyLine}>•  {flag}</Text>
          ))}
        </>
      ) : null}

      {confidence?.start || confidence?.end ? (
        <Text style={s.quiet}>
          {t("confidence", { start: confidence?.start ?? "—", end: confidence?.end ?? "—" })}
        </Text>
      ) : null}

      <View style={s.nextCard}>
        <Text style={s.nextHead}>{t("nextStep")}</Text>
        <Text style={s.nextBody}>{summary.nextUp}</Text>
      </View>

      {summary.homeworkTie ? (
        <View style={s.tieCard}>
          <Text style={s.tieHead}>{t("homeworkTie")}</Text>
          <Text style={s.tieBody}>{summary.homeworkTie}</Text>
        </View>
      ) : null}

      {summary.supportsActive.length > 0 ? (
        <Text style={s.quiet}>{`${t("supportsActive")}: ${summary.supportsActive.join(" · ")}`}</Text>
      ) : null}

      {/* Pre-lesson explainer context (ADR 0017): one quiet row, never a
          score. Skipping is framed as a fine choice; absent fields render
          nothing at all. */}
      {summary.explainerOffered ? (
        <View style={s.explainer}>
          <Text style={s.explainerLine}>
            {[t(explainerOutcomeKey(summary.explainerOutcome)), ...(summary.explainerSupports ?? [])].join(" · ")}
          </Text>
          <Text style={s.explainerNote}>
            {summary.explainerOutcome === "skipped" ? t("explainerSkipNote") : t("explainerNote")}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  backRow: {
    alignSelf: "flex-start",
    justifyContent: "center",
    minHeight: TARGET.min,
    paddingRight: 12,
    marginBottom: 2,
  },
  backText: { fontFamily: FONT.adultBold, fontSize: 13.5, color: C.muted },
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink, marginBottom: 12 },
  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.card,
    padding: 18,
  },
  headline: { fontFamily: FONT.headingMd, fontSize: 16.5, lineHeight: 23, color: C.ink },
  meta: { fontFamily: FONT.adultRegular, fontSize: 12.5, color: C.muted, marginTop: 3 },
  pill: {
    alignSelf: "flex-start",
    fontFamily: FONT.adultBold,
    fontSize: 11.5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 10,
    overflow: "hidden",
  },
  pillDone: { backgroundColor: C.successWash, color: C.successInkDeep },
  pillOpen: { backgroundColor: C.warnWash, color: C.warnInk },
  statRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  stat: {
    flexGrow: 1,
    flexBasis: "22%",
    minWidth: 74,
    backgroundColor: C.divider,
    borderRadius: RADIUS.md,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  statValue: { fontFamily: FONT.headingMd, fontSize: 18, color: C.ink },
  statLabel: {
    fontFamily: FONT.adultBold,
    fontSize: 10.5,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: C.muted,
    marginTop: 1,
  },
  estimateHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 16,
  },
  estimateLabel: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.ink2 },
  estimateValue: { fontFamily: FONT.adultBold, fontSize: 12.5, color: C.ink2 },
  estimateTrack: {
    height: 9,
    borderRadius: 999,
    backgroundColor: C.divider,
    overflow: "hidden",
    marginTop: 6,
  },
  estimateFill: { height: 9, borderRadius: 999, backgroundColor: C.primary },
  estimateDisclaimer: { fontFamily: FONT.adultRegular, fontSize: 12.5, lineHeight: 18, color: C.muted, marginTop: 9 },
  estimateSplit: { fontFamily: FONT.adultBold, fontSize: 12.5, lineHeight: 18, color: C.ink2, marginTop: 5 },
  sectionHead: {
    fontFamily: FONT.adultBold,
    fontSize: 11.5,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: C.muted,
    marginTop: 16,
    marginBottom: 5,
  },
  bodyLine: { fontFamily: FONT.adultRegular, fontSize: 13.5, lineHeight: 20, color: C.ink2 },
  quiet: { fontFamily: FONT.adultRegular, fontSize: 12.5, lineHeight: 18, color: C.muted, marginTop: 12 },
  nextCard: {
    backgroundColor: C.primaryWash2,
    borderWidth: 1,
    borderColor: C.primaryBorderSoft,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 16,
  },
  nextHead: {
    fontFamily: FONT.adultBold,
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: C.primary,
  },
  nextBody: { fontFamily: FONT.adultBold, fontSize: 13.5, lineHeight: 19, color: C.ink, marginTop: 2 },
  tieCard: {
    backgroundColor: C.tealWash,
    borderWidth: 1,
    borderColor: C.successBorderTint,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 8,
  },
  tieHead: {
    fontFamily: FONT.adultBold,
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: C.teal,
  },
  tieBody: { fontFamily: FONT.adultBold, fontSize: 13.5, lineHeight: 19, color: C.ink, marginTop: 2 },
  explainer: {
    backgroundColor: C.divider,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 12,
  },
  explainerLine: { fontFamily: FONT.adultRegular, fontSize: 12.5, lineHeight: 18, color: C.ink2 },
  explainerNote: { fontFamily: FONT.adultRegular, fontSize: 11.5, lineHeight: 16, color: C.muted, marginTop: 2 },
});
