/**
 * D14 Step 3 rebuilt School home view-model builder.
 *
 * Condition 8 (`lead-status.md:576, 685-686`): NO learner's name reaches this
 * view model — not in queue row text, not in sublabels, not in action labels.
 * Queue rows state what is due and when, and link to the plan reviews queue
 * page (`/admin/school/sped/reviews`). Flag-off `buildSchoolViewModel` in
 * `../school-builders.ts` is untouched.
 */
import type {
  AcademicPeriod,
  DashboardValue,
  RankedRowsPanelData,
  TrendPanelData,
} from "@aivo/admin-contracts";
import type { SchoolSourceBag } from "../sources/school";
import type { CustomerAdminScope } from "../types";
import {
  buildComparison,
  capAttention,
  defaultRebuiltHostLabels,
  formatReviewDueLabel,
  formatUnresolvedTermLabel,
  formatUtcAsOf,
  panelReadMeta,
  toDashboardValue,
  type PanelReadMeta,
  type RebuiltAttentionItem,
  type RebuiltAttentionStrip,
  type RebuiltHostLabels,
  type RebuiltKpiCard,
  type RebuiltQueueRow,
} from "./shared";

export interface SchoolOverviewPreviousFields {
  activeLearnersInPeriod?: number | null;
  previousActiveLearnersInPeriod?: number | null;
  previousCompletionRate?: number | null;
  previousSessionsInWindow?: number | null;
  previousWindow?: { windowStart: string; windowEnd: string };
  previousWindowState?: "ok" | "unavailable";
}

export interface RebuiltSchoolHomeViewModel {
  home: "school";
  tenantId: string;
  schoolId: string | null;
  displayName: string | null;
  period: AcademicPeriod;
  periodLabel: string;
  asOf: ReturnType<typeof formatUtcAsOf>;
  kpis: RebuiltKpiCard<string>[];
  trend: TrendPanelData<string> & PanelReadMeta;
  classHealth: RankedRowsPanelData<string> & PanelReadMeta;
  /** Plan-review queue preview with NO learner names (Condition 8). */
  planReviewsQueue: {
    rows: RebuiltQueueRow<string>[];
    totalObligations: DashboardValue;
    queueHref: string;
  } & PanelReadMeta;
  attention: RebuiltAttentionStrip<string>;
  labels: RebuiltHostLabels;
}

export function buildRebuiltSchoolHomeViewModel(params: {
  bag: SchoolSourceBag;
  scope: CustomerAdminScope;
  period: AcademicPeriod;
  readAt: string;
  previousWindow?: SchoolOverviewPreviousFields | null;
}): RebuiltSchoolHomeViewModel {
  const { bag, scope, period, readAt, previousWindow } = params;
  const asOf = formatUtcAsOf(readAt);
  const pr = bag.periodResolution;
  const windowDays = pr?.windowDays ?? bag.lessonActivity?.data?.windowDays;
  // 7.4: when `term` or `year` falls back because no calendar term was found
  // (`pr.resolved === false` / `reasonCode === "no_term_calendar"`), label it
  // as the fallback day window with an explicit note — never "This term".
  const termUnresolved = pr && pr.resolved === false;
  const periodLabel =
    period === "7d"
      ? "Last 7 days (UTC)"
      : period === "30d"
        ? "Last 30 days (UTC)"
        : period === "term"
          ? termUnresolved
            ? formatUnresolvedTermLabel("term", windowDays, pr.reasonCode)
            : pr?.resolved && typeof windowDays === "number" && windowDays > 0
              ? `This term (${windowDays} days, UTC)`
              : "Current term (window unavailable)"
          : period === "year"
            ? termUnresolved
              ? formatUnresolvedTermLabel("year", windowDays, pr.reasonCode)
              : pr?.resolved && typeof windowDays === "number" && windowDays > 0
                ? `This school year (${windowDays} days, UTC)`
                : "Current school year (window unavailable)"
            : `Last ${windowDays ?? 90} days (UTC)`;
  const prevPeriodLabel =
    period === "7d"
      ? "vs previous 7 days (UTC)"
      : period === "30d"
        ? "vs previous 30 days (UTC)"
        : typeof windowDays === "number" && windowDays > 0
          ? `vs previous ${windowDays} days (UTC)`
          : "vs previous equal window (UTC)";

  const prev = previousWindow ?? (bag.lessonActivity?.data as unknown as SchoolOverviewPreviousFields | undefined);
  const prevAvailable = prev?.previousWindowState === "ok";

  const learnersVal = toDashboardValue(bag.learners, (d) => d.total);
  const completionVal = toDashboardValue(bag.lessonActivity, (d) => d.completionRate, { emptyWhenNull: true });
  // E4: Active learners must NEVER fall back to a count of sessions (`sessionsInWindow`).
  const activeLearnersVal: DashboardValue =
    typeof prev?.activeLearnersInPeriod === "number"
      ? bag.lessonActivity?.state === "stale"
        ? {
            state: "stale",
            value: prev.activeLearnersInPeriod,
            snapshotAt: bag.lessonActivity.sourceAsOf ?? bag.lessonActivity.readAt,
          }
        : { state: "ok", value: prev.activeLearnersInPeriod }
      : bag.lessonActivity?.state === "unavailable" || bag.lessonActivity?.state === "permission_limited"
        ? { state: bag.lessonActivity.state }
        : { state: "not_configured" };
  const teachersVal = toDashboardValue(bag.staff, (d) => d.total);
  // E4: never fall back to the capped upcomingReviews preview list when windows are absent.
  const overdueReviewsVal: DashboardValue =
    bag.schoolIep?.state === "ok" && !bag.schoolIep.data?.windows
      ? { state: "not_configured" }
      : toDashboardValue(bag.schoolIep, (d) => d.windows?.reviewsOverdue);

  const trendRows = bag.lessonActivity?.data?.termTrend ?? [];
  const completionSeries =
    bag.lessonActivity?.state === "ok" && trendRows.length > 0
      ? {
          granularity: "day" as const,
          labels: trendRows.map((d) => d.day),
          points: trendRows.map<DashboardValue>((d) =>
            d.sessions > 0 && typeof d.completionRate === "number"
              ? { state: "ok", value: d.completionRate }
              : { state: "empty" },
          ),
        }
      : undefined;

  const prevMissingReason =
    prev?.previousWindowState === "ok"
      ? "missing_earlier_window"
      : prev?.previousWindowState === "unavailable"
        ? "source_unreadable"
        : "earlier_window_not_read";

  const completionComparison = buildComparison({
    current: completionVal,
    previous: prev?.previousCompletionRate,
    previousAvailable: prevAvailable,
    periodLabel: prevPeriodLabel,
    windowStart: prev?.previousWindow?.windowStart,
    windowEnd: prev?.previousWindow?.windowEnd,
    missingReason: prevMissingReason,
  });

  const kpis: RebuiltKpiCard<string>[] = [
    {
      id: "school_learners",
      label: "Enrolled learners",
      unit: "count",
      figure: learnersVal,
      direction: "up_good",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/school/learners",
    },
    {
      id: "school_active_learners",
      label: "Active learners",
      unit: "count",
      figure: activeLearnersVal,
      direction: "up_good",
      comparison: buildComparison({
        current: activeLearnersVal,
        previous: prev?.previousActiveLearnersInPeriod,
        previousAvailable: prevAvailable,
        periodLabel: prevPeriodLabel,
        windowStart: prev?.previousWindow?.windowStart,
        windowEnd: prev?.previousWindow?.windowEnd,
        missingReason: prevMissingReason,
      }),
      periodLabel,
      asOf,
      href: "/admin/school/learners",
    },
    {
      id: "school_completion_rate",
      label: "Lesson completion rate",
      unit: "percent",
      figure: completionVal,
      direction: "up_good",
      comparison: completionComparison,
      // E4: sparkline appears only with its own series AND only where a real comparison exists.
      ...(completionSeries && completionComparison.kind === "real" ? { series: completionSeries } : {}),
      periodLabel,
      asOf,
      href: "/admin/school/classes",
    },
    {
      id: "school_teachers",
      label: "Active teachers",
      unit: "count",
      figure: teachersVal,
      direction: "up_good",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/school/staff",
    },
    {
      id: "school_overdue_reviews",
      label: "Overdue IEP reviews (past 365 days)",
      unit: "count",
      figure: overdueReviewsVal,
      direction: "down_good",
      comparison: { kind: "none", reason: "countdown_metric" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/school/sped/reviews?filter=overdue",
    },
  ];

  const trend: TrendPanelData<string> & PanelReadMeta = {
    kind: "trend",
    variant: "line",
    granularity: "day",
    labels: trendRows.map((d) => d.day),
    series: [
      {
        id: "completion_rate",
        label: "Completion rate",
        direction: "up_good",
        points: trendRows.map<DashboardValue>((d) =>
          d.sessions > 0 && typeof d.completionRate === "number"
            ? { state: "ok", value: d.completionRate }
            : { state: "empty" },
        ),
      },
    ],
    ...panelReadMeta(bag.lessonActivity),
  };

  const classHealth: RankedRowsPanelData<string> & PanelReadMeta = {
    kind: "ranked_rows",
    direction: "up_good",
    rows: (bag.classHealth?.data ?? []).slice(0, 6).map((c) => ({
      id: c.id,
      label: c.name,
      value:
        typeof c.avgMastery === "number"
          ? { state: "ok", value: c.avgMastery }
          : { state: "empty" },
      // 7.4: `no_data` classes get `neutral` tone, never `ok` ("On track").
      tone:
        c.status === "needs_support"
          ? "danger"
          : c.status === "at_risk"
            ? "warn"
            : c.status === "no_data"
              ? "neutral"
              : "ok",
      href: `/admin/school/classes/${c.id}`,
    })),
    ...panelReadMeta(bag.classHealth),
  };

  // Condition 8: NO learner name anywhere in the queue rows.
  // 7.5.3: align overdue boundary with KPI (`reviewDate < readAt`) — never "Due in 0 days".
  const upcomingReviews = bag.schoolIep?.data?.upcomingReviews ?? [];
  const queueRows: RebuiltQueueRow<string>[] = upcomingReviews.slice(0, 5).map((r, index) => {
    const { isOverdue, dueLabel } = formatReviewDueLabel(r.reviewDate, r.daysUntilReview, readAt);
    return {
      id: `plan-review-${index + 1}`,
      obligation: "IEP review",
      dueLabel,
      tone: isOverdue ? "danger" : r.daysUntilReview <= 7 ? "warn" : "neutral",
      href: isOverdue
        ? "/admin/school/sped/reviews?filter=overdue"
        : "/admin/school/sped/reviews",
    };
  });

  // Never fall back to the capped upcomingReviews preview list when service
  // windows are absent — return `not_configured` (not read) instead.
  const totalObligations: DashboardValue =
    bag.schoolIep?.state === "ok" && !bag.schoolIep.data?.windows
      ? { state: "not_configured" }
      : toDashboardValue(bag.schoolIep, (d) =>
          d.windows ? d.windows.reviewsOverdue + d.windows.reviewsDue120 : undefined,
        );

  const attentionItems: RebuiltAttentionItem<string>[] = [];
  if (overdueReviewsVal.state === "ok" && overdueReviewsVal.value > 0) {
    attentionItems.push({
      id: "school-overdue-iep",
      severity: "critical",
      title: "Overdue IEP reviews",
      detail: `${overdueReviewsVal.value} annual plan reviews are past due`,
      count: overdueReviewsVal.value,
      href: "/admin/school/sped/reviews?filter=overdue",
    });
  }
  const needsSupportClasses = (bag.classHealth?.data ?? []).filter((c) => c.status === "needs_support").length;
  if (needsSupportClasses > 0) {
    attentionItems.push({
      id: "school-classes-support",
      severity: "warning",
      title: "Classes needing support",
      detail: `${needsSupportClasses} classes are below mastery or completion target`,
      count: needsSupportClasses,
      href: "/admin/school/classes",
    });
  }

  return {
    home: "school",
    tenantId: scope.tenantId,
    schoolId: scope.schoolId ?? null,
    displayName: scope.displayName ?? null,
    period,
    periodLabel,
    asOf,
    kpis,
    trend,
    classHealth,
    planReviewsQueue: {
      rows: queueRows,
      totalObligations,
      queueHref: "/admin/school/sped/reviews",
      ...panelReadMeta(bag.schoolIep),
    },
    attention: capAttention(attentionItems, "/admin/school/sped/reviews"),
    labels: defaultRebuiltHostLabels(),
  };
}
