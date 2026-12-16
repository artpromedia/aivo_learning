/**
 * D14 Step 3 rebuilt Special Education home view-model builder.
 *
 * Condition 8 (`lead-status.md:576, 685-686`): NO learner's name reaches this
 * view model — every review-deadline row states what is due and when, and links
 * to the plan reviews queue page (`/admin/school/sped/reviews`). Flag-off
 * `buildSpedViewModel` in `../sped-builders.ts` stays untouched.
 */
import type { AcademicPeriod, DashboardValue, StackedBarPanelData } from "@aivo/admin-contracts";
import type { SpedSourceBag } from "../sources/sped";
import type { CustomerAdminScope } from "../types";
import {
  capAttention,
  defaultRebuiltHostLabels,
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

export interface RebuiltSpedHomeViewModel {
  home: "sped";
  tenantId: string;
  schoolId: string | null;
  displayName: string | null;
  period: AcademicPeriod;
  periodLabel: string;
  asOf: ReturnType<typeof formatUtcAsOf>;
  kpis: RebuiltKpiCard<string>[];
  reviewDeadlineMix: StackedBarPanelData<string> & PanelReadMeta;
  /** Plan-review queue preview with NO learner names (Condition 8). */
  planReviewsQueue: {
    rows: RebuiltQueueRow<string>[];
    totalObligations: DashboardValue;
    queueHref: string;
  } & PanelReadMeta;
  attention: RebuiltAttentionStrip<string>;
  labels: RebuiltHostLabels;
}

export function buildRebuiltSpedHomeViewModel(params: {
  bag: SpedSourceBag;
  scope: CustomerAdminScope;
  period: AcademicPeriod;
  readAt: string;
}): RebuiltSpedHomeViewModel {
  const { bag, scope, period, readAt } = params;
  const asOf = formatUtcAsOf(readAt);
  const periodLabel = "Current snapshot (UTC)";

  const windows = bag.reviewDeadlines?.data?.windows;
  const reviews = bag.reviewDeadlines?.data?.upcomingReviews ?? [];

  // Never fall back to activeIepGoals (a different figure) or 0 when service
  // windows are absent — return `not_configured` (not read) instead.
  const activeIepsVal: DashboardValue =
    bag.reviewDeadlines?.state === "ok" && !windows
      ? { state: "not_configured" }
      : toDashboardValue(bag.reviewDeadlines, (d) => d.windows?.activeIeps);
  // E4: never fall back to 0 or to the capped upcomingReviews preview list when
  // service windows are absent — return `not_configured` (not read) instead.
  const overdueVal: DashboardValue =
    bag.reviewDeadlines?.state === "ok" && !windows
      ? { state: "not_configured" }
      : toDashboardValue(bag.reviewDeadlines, (d) => d.windows?.reviewsOverdue);
  const due30Val: DashboardValue =
    bag.reviewDeadlines?.state === "ok" && !windows
      ? { state: "not_configured" }
      : toDashboardValue(bag.reviewDeadlines, (d) => d.windows?.reviewsDue30);
  const activeInterventionsVal = toDashboardValue(bag.interventions, (d) => d.activeTotal);
  const consentActiveVal = toDashboardValue(bag.consent, (d) => d.activeTotal);

  const kpis: RebuiltKpiCard<string>[] = [
    {
      id: "sped_active_ieps",
      label: "Active IEPs",
      unit: "count",
      figure: activeIepsVal,
      direction: "neutral",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel,
      asOf,
      href: "/admin/school/sped/reviews",
    },
    {
      id: "sped_reviews_overdue",
      label: "Overdue IEP reviews (past 365 days)",
      unit: "count",
      figure: overdueVal,
      direction: "down_good",
      comparison: { kind: "none", reason: "countdown_metric" },
      periodLabel,
      asOf,
      href: "/admin/school/sped/reviews?filter=overdue",
    },
    {
      id: "sped_reviews_due_30d",
      label: "Reviews due within 30 days",
      unit: "count",
      figure: due30Val,
      direction: "down_good",
      comparison: { kind: "none", reason: "countdown_metric" },
      periodLabel,
      asOf,
      href: "/admin/school/sped/reviews?filter=due30",
    },
    {
      id: "sped_active_interventions",
      label: "Active interventions",
      unit: "count",
      figure: activeInterventionsVal,
      direction: "neutral",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel,
      asOf,
      href: "/admin/school/sped/interventions",
    },
    {
      id: "sped_consent_active",
      label: "Active parent consents",
      unit: "count",
      figure: consentActiveVal,
      direction: "up_good",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel,
      asOf,
    },
  ];

  // school-overview.ts:435-451 computes cumulative windows ([now, +7d), [now, +30d),
  // [now, +120d)), so reviewsDue7 <= reviewsDue30 <= reviewsDue120 always holds on
  // consistent service output. Reject an inconsistent window as `unavailable` rather
  // than clamping negative bands to 0.
  const inconsistentWindow =
    Boolean(windows) &&
    (windows!.reviewsDue30 < windows!.reviewsDue7 || windows!.reviewsDue120 < windows!.reviewsDue30);

  const totalObligations: DashboardValue =
    bag.reviewDeadlines?.state === "ok" && !windows
      ? { state: "not_configured" }
      : inconsistentWindow
        ? { state: "unavailable" }
        : toDashboardValue(bag.reviewDeadlines, (d) =>
            d.windows ? d.windows.reviewsOverdue + d.windows.reviewsDue120 : null,
          );
  const due7Val: DashboardValue =
    bag.reviewDeadlines?.state === "ok" && !windows
      ? { state: "not_configured" }
      : inconsistentWindow
        ? { state: "unavailable" }
        : toDashboardValue(bag.reviewDeadlines, (d) => d.windows?.reviewsDue7);
  const due8to30Val: DashboardValue =
    bag.reviewDeadlines?.state === "ok" && !windows
      ? { state: "not_configured" }
      : inconsistentWindow
        ? { state: "unavailable" }
        : toDashboardValue(bag.reviewDeadlines, (d) =>
            d.windows ? d.windows.reviewsDue30 - d.windows.reviewsDue7 : null,
          );
  const dueLaterVal: DashboardValue =
    bag.reviewDeadlines?.state === "ok" && !windows
      ? { state: "not_configured" }
      : inconsistentWindow
        ? { state: "unavailable" }
        : toDashboardValue(bag.reviewDeadlines, (d) =>
            d.windows ? d.windows.reviewsDue120 - d.windows.reviewsDue30 : null,
          );
  const overdueSegVal: DashboardValue = inconsistentWindow ? { state: "unavailable" } : overdueVal;

  const reviewReadMeta = panelReadMeta(bag.reviewDeadlines);
  const reviewDeadlineMix: StackedBarPanelData<string> & PanelReadMeta = {
    kind: "stacked_bar",
    total: totalObligations,
    basis: { kind: "complete" },
    segments: [
      { id: "overdue", label: "Overdue (past 365 days)", value: overdueSegVal, tone: "danger" },
      { id: "due_7d", label: "Due in 7 days", value: due7Val, tone: "warn" },
      { id: "due_30d", label: "Due in 8–30 days", value: due8to30Val, tone: "neutral" },
      { id: "due_120d", label: "Due in 31–120 days", value: dueLaterVal, tone: "ok" },
    ],
    ...reviewReadMeta,
  };

  // Condition 8: NO learner name anywhere in the queue rows.
  // 7.4: align row overdue/due-today boundary with KPI (never "Due in 0 days").
  const queueRows: RebuiltQueueRow<string>[] = reviews.slice(0, 5).map((r, index) => {
    const isOverdue = r.overdue || r.daysUntilReview < 0;
    const dueLabel = isOverdue
      ? r.daysUntilReview === 0
        ? "Overdue (< 1 day)"
        : `Overdue by ${Math.abs(r.daysUntilReview)} days`
      : r.daysUntilReview === 0
        ? "Due today"
        : `Due in ${r.daysUntilReview} days`;
    return {
      id: `sped-review-${index + 1}`,
      obligation: "IEP review",
      dueLabel,
      tone: isOverdue ? "danger" : r.daysUntilReview <= 7 ? "warn" : "neutral",
      href: isOverdue
        ? "/admin/school/sped/reviews?filter=overdue"
        : "/admin/school/sped/reviews",
    };
  });

  const attentionItems: RebuiltAttentionItem<string>[] = [];
  if (windows && !inconsistentWindow && windows.reviewsOverdue > 0) {
    attentionItems.push({
      id: "sped-overdue",
      severity: "critical",
      title: "Overdue IEP reviews (past 365 days)",
      detail: `${windows.reviewsOverdue} annual reviews are overdue within the past 365 days`,
      count: windows.reviewsOverdue,
      href: "/admin/school/sped/reviews?filter=overdue",
    });
  }
  if (windows && !inconsistentWindow && windows.reviewsDue7 > 0) {
    attentionItems.push({
      id: "sped-due-7d",
      severity: "warning",
      title: "Reviews due within 7 days",
      detail: `${windows.reviewsDue7} reviews are due this week`,
      count: windows.reviewsDue7,
      href: "/admin/school/sped/reviews?filter=due7",
    });
  }
  if (bag.consent?.data && bag.consent.data.consentGapCount > 0) {
    attentionItems.push({
      id: "sped-consent-pending",
      severity: "notice",
      title: "Parent consent gaps",
      detail: `${bag.consent.data.consentGapCount} learners need guardian consent recorded`,
      count: bag.consent.data.consentGapCount,
    });
  }

  return {
    home: "sped",
    tenantId: scope.tenantId,
    schoolId: scope.schoolId ?? null,
    displayName: scope.displayName ?? null,
    period,
    periodLabel,
    asOf,
    kpis,
    reviewDeadlineMix,
    planReviewsQueue: {
      rows: queueRows,
      totalObligations,
      queueHref: "/admin/school/sped/reviews",
      ...reviewReadMeta,
    },
    attention: capAttention(attentionItems, "/admin/school/sped/reviews"),
    labels: defaultRebuiltHostLabels(),
  };
}
