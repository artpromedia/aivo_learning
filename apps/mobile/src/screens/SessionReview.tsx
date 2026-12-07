import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { ParentPressable as Pressable, ParentResultBoundary } from "@mobile/components/mobile-parent";
import type { SessionSummary } from "@aivo/lesson-shell/client";
import { readContentProvenance, resolveSourceLabelId } from "@/lib/lesson/source-label";
import { getLessonShellSummary } from "@/lib/api/lesson-shell";
import { C, FONT, TARGET } from "@mobile/theme";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { SessionEvidenceExplainerNative } from "@mobile/components/LessonEvidenceExplainerNative";
import { DirArrow, useArrow } from "@mobile/components/DirArrow";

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

export const NOT_FOUND_CODES = new Set(["NOT_FOUND", "SVC_404"]);
export const FORBIDDEN_CODES = new Set(["FORBIDDEN", "SVC_403"]);

export interface SummaryRow {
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

function ParentSessionReview({ tablet }: { tablet?: boolean }) {
  const { navigate, goBack, canGoBack } = useApp();
  const intent = useRouteIntent("session-review");
  const t = useTranslations("mobile.pages.sessionReview");
  const summaryT = useTranslations("parent.lessonSummary");
  const d03T = useTranslations("redteamD03.parent");
  const engagementT = useTranslations("redteamD03Engagement");
  const sourceT = useTranslations("lesson.source");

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
        <Text testID="session-review-back" style={s.backText}><DirArrow dir="back" />{"  "}{t("back")}</Text>
      </Pressable>

      <Text style={s.title} accessibilityRole="header">{t("title")}</Text>

      <ParentResultBoundary<SummaryRow | undefined> result={row} isEmpty={(d) => !d?.summary}>
        {(d) => {
          const summary = d!.summary;
          // The link named a learner: prove the session is THAT learner's
          // before rendering a word of it.
          if (learnerId && summary.learnerId && summary.learnerId !== learnerId) return notFound;
          return <View style={{ gap: 12 }}><SummaryBody summary={summary} t={t} summaryT={summaryT} d03T={d03T} engagementT={engagementT} sourceT={sourceT} /><SessionEvidenceExplainerNative learnerId={learnerId || summary.learnerId || ""} sessionId={sessionId} /></View>;
        }}
      </ParentResultBoundary>
    </View>
  );
}

function SummaryBody({
  summary,
  t,
  summaryT,
  d03T,
  engagementT,
  sourceT,
}: {
  summary: SessionSummary;
  t: (key: string, vals?: Record<string, string | number>) => string;
  summaryT: (key: string, vals?: Record<string, string | number>) => string;
  d03T: (key: string, vals?: Record<string, string | number>) => string;
  engagementT: (key: string, vals?: Record<string, string | number>) => string;
  sourceT: (key: string, vals?: Record<string, string | number>) => string;
}) {
  const arrow = useArrow();
  const hasEstimate = typeof summary.masteryFrom === "number" && typeof summary.masteryTo === "number";
  const estimateFrom = hasEstimate ? Math.round(summary.masteryFrom) : 0;
  const estimateTo = hasEstimate ? Math.round(summary.masteryTo) : 0;
  const flagsUsed = summary.flagsUsed ?? [];
  const supportsActive = summary.supportsActive ?? [];
  const provenance = readContentProvenance(summary as unknown as Record<string, unknown>);
  const sourceLabelId = resolveSourceLabelId(provenance);
  const parsedDate = Date.parse(summary.date);
  const dateText = Number.isFinite(parsedDate)
    ? new Date(parsedDate).toLocaleDateString()
    : summary.date;
  const meta = [summary.subject, summary.skillCode, dateText].filter(Boolean).join(" · ");
  const confidence = summary.confidence;
  const proposed = summary as SessionSummary & {
    attempted?: unknown;
    nextReview?: unknown;
    scaffoldsUsed?: unknown;
  };
  const scaffolds = Array.isArray(proposed.scaffoldsUsed) &&
    proposed.scaffoldsUsed.every((item) =>
      item && typeof item.name === "string" && item.name.length > 0 &&
      typeof item.count === "number" && Number.isInteger(item.count) && item.count >= 0)
    ? proposed.scaffoldsUsed as Array<{ name: string; count: number }>
    : null;
  const scaffoldsCount = scaffolds?.reduce((total, item) => total + item.count, 0) ?? null;
  const supportsCount = typeof summary.hintsUsed === "number" && Number.isInteger(summary.hintsUsed) && summary.hintsUsed >= 0 && scaffoldsCount !== null
    ? summary.hintsUsed + scaffoldsCount
    : null;
  const scaffoldsLabel = scaffolds === null
    ? engagementT("scaffoldsNotReported")
    : scaffolds.length === 0
      ? engagementT("scaffoldsNone")
      : engagementT("scaffoldsItems", { items: scaffolds.map((item) => `${item.name} × ${item.count}`).join(" · ") });
  const attempted = typeof proposed.attempted === "number" && Number.isInteger(proposed.attempted) && proposed.attempted >= 0
    ? proposed.attempted
    : null;
  const nextReview = proposed.nextReview && typeof proposed.nextReview === "object"
    ? proposed.nextReview as { at?: unknown }
    : null;
  const nextReviewDate = typeof nextReview?.at === "string" && isIsoDateTime(nextReview.at)
    ? new Date(nextReview.at).toLocaleDateString()
    : null;

  return (
    <View style={[s.card]}>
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
        <Stat label={engagementT("elapsedLessonTime")} value={String(summary.mins)} />
        <Stat label={summaryT("statHints")} value={String(summary.hintsUsed)} />
        <Stat label={t("statBreaks")} value={String(summary.breaks)} />
        <Stat label={t("statStars")} value={String(summary.stars)} />
      </View>
      <Text style={s.quiet}>
        {summary.completed ? d03T("attemptedFinished") : d03T("attemptedStarted")}
      </Text>
      <Text style={s.quiet}>
        {attempted === null
          ? engagementT("attemptedNotReported")
          : engagementT("attemptedCount", { count: attempted })}
      </Text>
      <Text style={s.quiet}>
        {supportsCount === null
          ? engagementT("supportsWithScaffoldsNotReported", { hints: summary.hintsUsed })
          : engagementT("supportsCount", { count: supportsCount })}
      </Text>
      <Text style={s.quiet}>{scaffoldsLabel}</Text>
      <Text style={s.quiet}>
        {nextReviewDate
          ? engagementT("nextReview", { date: nextReviewDate })
          : engagementT("nextReviewNotProvided")}
      </Text>

      {hasEstimate ? (
        <>
          <View style={s.estimateHead}>
            <Text style={s.estimateLabel}>{summaryT("inSessionEstimate")}</Text>
            <Text style={s.estimateValue}>{`${estimateFrom}% ${arrow("forward")} ${estimateTo}%`}</Text>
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
        </>
      ) : null}
      {summary.scored === false ? (
        <Text testID="session-review-unscored" style={s.quiet}>{d03T("unscored")}</Text>
      ) : null}
      {summary.independent ? (
        <Text style={s.estimateSplit}>
          {summaryT("independentSplit", {
            solo: summary.independent.solo,
            supported: summary.independent.supported,
          })}
        </Text>
      ) : null}

      {flagsUsed.length > 0 ? (
        <>
          <Text style={s.sectionHead}>{t("noticed")}</Text>
          {flagsUsed.map((flag) => (
            <Text key={flag} style={s.bodyLine}>•  {flag}</Text>
          ))}
        </>
      ) : null}

      {confidence?.start || confidence?.end ? (
        <Text style={s.quiet}>
          {t("confidence", { start: confidence?.start ?? "—", end: confidence?.end ?? "—" })}
        </Text>
      ) : null}

      {sourceLabelId ? (
        <View testID="session-review-source-label" style={s.explainer}>
          <Text style={s.explainerLine}>{sourceT(sourceLabelId)}</Text>
          <Text style={s.explainerNote}>
            {sourceLabelId === "authoredFallback" && provenance?.fallbackReason
              ? `${sourceT(`detail.${sourceLabelId}`)} ${sourceT("fallbackReason", { reason: provenance.fallbackReason })}`
              : sourceT(`detail.${sourceLabelId}`)}
          </Text>
        </View>
      ) : null}

      {summary.nextUp ? (
        <View style={s.nextCard}>
          <Text style={s.nextHead}>{t("nextStep")}</Text>
          <Text style={s.nextBody}>{summary.nextUp}</Text>
        </View>
      ) : null}

      {summary.homeworkTie ? (
        <View style={s.tieCard}>
          <Text style={s.tieHead}>{t("homeworkTie")}</Text>
          <Text style={s.tieBody}>{summary.homeworkTie}</Text>
        </View>
      ) : null}

      {supportsActive.length > 0 ? (
        <Text style={s.quiet}>{`${t("supportsActive")}: ${supportsActive.join(" · ")}`}</Text>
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

function isIsoDateTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  backRow: {
    alignSelf: "flex-start",
    justifyContent: "center",
    minHeight: TARGET.min,
    paddingRight: 12,
    marginBottom: 2,
  },
  backText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink, marginBottom: 12 },
  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    padding: 18,
  },
  headline: { fontFamily: FONT.headingMd, fontSize: 16, lineHeight: 23, color: C.ink },
  meta: { fontFamily: FONT.adultRegular, fontSize: 12, color: C.muted, marginTop: 3 },
  pill: {
    alignSelf: "flex-start",
    fontFamily: FONT.adultBold,
    fontSize: 12,
    borderRadius: 6,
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
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  statValue: { fontFamily: FONT.headingMd, fontSize: 18, color: C.ink },
  statLabel: {
    fontFamily: FONT.adultBold,
    fontSize: 12,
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
  estimateLabel: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2 },
  estimateValue: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2 },
  estimateTrack: {
    height: 9,
    borderRadius: 12,
    backgroundColor: C.divider,
    overflow: "hidden",
    marginTop: 6,
  },
  estimateFill: { height: 9, borderRadius: 12, backgroundColor: C.actionBg },
  estimateDisclaimer: { fontFamily: FONT.adultRegular, fontSize: 12, lineHeight: 18, color: C.muted, marginTop: 9 },
  estimateSplit: { fontFamily: FONT.adultBold, fontSize: 12, lineHeight: 18, color: C.ink2, marginTop: 5 },
  sectionHead: {
    fontFamily: FONT.adultBold,
    fontSize: 12,
    color: C.muted,
    marginTop: 16,
    marginBottom: 5,
  },
  bodyLine: { fontFamily: FONT.adultRegular, fontSize: 14, lineHeight: 20, color: C.ink2 },
  quiet: { fontFamily: FONT.adultRegular, fontSize: 12, lineHeight: 18, color: C.muted, marginTop: 12 },
  nextCard: {
    backgroundColor: C.primaryWash2,
    borderWidth: 1,
    borderColor: C.primaryBorderSoft,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 16,
  },
  nextHead: {
    fontFamily: FONT.adultBold,
    fontSize: 12,
    color: C.actionBg,
  },
  nextBody: { fontFamily: FONT.adultBold, fontSize: 14, lineHeight: 19, color: C.ink, marginTop: 2 },
  tieCard: {
    backgroundColor: C.tealWash,
    borderWidth: 1,
    borderColor: C.successBorderTint,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 8,
  },
  tieHead: {
    fontFamily: FONT.adultBold,
    fontSize: 12,
    color: C.teal,
  },
  tieBody: { fontFamily: FONT.adultBold, fontSize: 14, lineHeight: 19, color: C.ink, marginTop: 2 },
  explainer: {
    backgroundColor: C.divider,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 12,
  },
  explainerLine: { fontFamily: FONT.adultRegular, fontSize: 12, lineHeight: 18, color: C.ink2 },
  explainerNote: { fontFamily: FONT.adultRegular, fontSize: 12, lineHeight: 16, color: C.muted, marginTop: 2 },
});
