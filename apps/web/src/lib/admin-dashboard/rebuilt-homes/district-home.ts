/**
 * D14 Step 3 rebuilt District home view-model builder.
 *
 * Pure: consumes `DistrictSourceBag` + verified `CustomerAdminScope`, returns
 * `@aivo/admin-contracts` D14 KPIs, panels, and attention strip.
 * Flag-off `buildDistrictViewModel` in `../district-builders.ts` stays intact.
 */
import type {
  AcademicPeriod,
  DashboardValue,
  RankedRowsPanelData,
  RingPanelData,
  TrendPanelData,
} from "@aivo/admin-contracts";
import type { DistrictSourceBag } from "../sources/district";
import type { CustomerAdminScope } from "../types";
import {
  buildComparison,
  capAttention,
  defaultRebuiltHostLabels,
  formatUnresolvedTermLabel,
  formatUtcAsOf,
  panelReadMeta,
  toDashboardValue,
  type PanelReadMeta,
  type RebuiltAttentionItem,
  type RebuiltAttentionStrip,
  type RebuiltHostLabels,
  type RebuiltKpiCard,
} from "./shared";

export interface DistrictOverviewOptionalFields {
  activeInPeriod?: number | null;
  previousActiveInPeriod?: number | null;
  newInPeriod?: number | null;
  previousNewInPeriod?: number | null;
  previousWindow?: { windowStart: string; windowEnd: string };
  activityState?: "ok" | "unavailable";
}

export interface RebuiltDistrictHomeViewModel {
  home: "district";
  tenantId: string;
  displayName: string | null;
  period: AcademicPeriod;
  periodLabel: string;
  asOf: ReturnType<typeof formatUtcAsOf>;
  kpis: RebuiltKpiCard<string>[];
  trend: TrendPanelData<string> & PanelReadMeta;
  seatRing: RingPanelData<string> & PanelReadMeta;
  learnersBySchool: RankedRowsPanelData<string> & PanelReadMeta;
  attention: RebuiltAttentionStrip<string>;
  labels: RebuiltHostLabels;
}

export function buildRebuiltDistrictHomeViewModel(params: {
  bag: DistrictSourceBag;
  scope: CustomerAdminScope;
  period: AcademicPeriod;
  readAt: string;
  /** Optional Item 1.1 learner-activity fields from `?includeActivity=1`. */
  learnerActivity?: DistrictOverviewOptionalFields | null;
}): RebuiltDistrictHomeViewModel {
  const { bag, scope, period, readAt, learnerActivity } = params;
  const asOf = formatUtcAsOf(readAt);
  const pr = bag.periodResolution;
  const periodDays =
    pr?.windowDays ??
    bag.participationTrend?.data?.windowDays ??
    (period === "7d" ? 7 : period === "30d" ? 30 : 90);
  const termUnresolved = pr && pr.resolved === false;
  const periodLabel =
    period === "term"
      ? termUnresolved
        ? formatUnresolvedTermLabel("term", pr.windowDays, pr.reasonCode)
        : pr?.resolved && typeof pr.windowDays === "number" && pr.windowDays > 0
          ? `This term (${pr.windowDays} days, UTC)`
          : "Current term (window unavailable)"
      : period === "year"
        ? termUnresolved
          ? formatUnresolvedTermLabel("year", pr.windowDays, pr.reasonCode)
          : pr?.resolved && typeof pr.windowDays === "number" && pr.windowDays > 0
            ? `This school year (${pr.windowDays} days, UTC)`
            : "Current school year (window unavailable)"
        : `Last ${periodDays} days (UTC)`;
  const prevPeriodLabel = `vs previous ${periodDays} days (UTC)`;

  const learnersVal = toDashboardValue(bag.learners, (d) => d.total);
  const schoolsVal = toDashboardValue(bag.schools, (d) => d.total);

  const act = learnerActivity ?? (bag.learners?.data as unknown as DistrictOverviewOptionalFields | undefined);
  // E4: distinguish "not read" (not_configured when includeActivity was not requested)
  // from "failed" (unavailable when activityState === "unavailable" or source failed).
  const activeFigure: DashboardValue =
    act?.activityState === "unavailable"
      ? { state: "unavailable" }
      : typeof act?.activeInPeriod === "number"
        ? bag.learners?.state === "stale"
          ? { state: "stale", value: act.activeInPeriod, snapshotAt: bag.learners.sourceAsOf ?? bag.learners.readAt }
          : { state: "ok", value: act.activeInPeriod }
        : bag.learners?.state === "unavailable" || bag.learners?.state === "permission_limited"
          ? { state: bag.learners.state }
          : { state: "not_configured" };

  // E4: never show a 30-day delta under a 7- or 90-day label. Only fall back to
  // delta30d when the measured window itself is 30 days; otherwise mark not read.
  const newLearnersFigure: DashboardValue =
    typeof act?.newInPeriod === "number"
      ? bag.learners?.state === "stale"
        ? { state: "stale", value: act.newInPeriod, snapshotAt: bag.learners.sourceAsOf ?? bag.learners.readAt }
        : { state: "ok", value: act.newInPeriod }
      : periodDays === 30
        ? toDashboardValue(bag.learners, (d) => d.delta30d)
        : bag.learners?.state === "unavailable" || bag.learners?.state === "permission_limited"
          ? { state: bag.learners.state }
          : { state: "not_configured" };

  const complianceFigure = toDashboardValue(bag.compliance, (d) => d.score, { emptyWhenNull: true });
  const seatLimitVal = toDashboardValue(bag.organizationSummary, (d) => d.seatLimit, { emptyWhenNull: true });

  const seatPctVal: DashboardValue =
    learnersVal.state === "ok" && seatLimitVal.state === "ok" && seatLimitVal.value > 0
      ? { state: "ok", value: Math.round((learnersVal.value / seatLimitVal.value) * 100) }
      : learnersVal.state !== "ok"
        ? { state: learnersVal.state === "stale" || learnersVal.state === "partial" || learnersVal.state === "estimated" ? "unavailable" : learnersVal.state } as DashboardValue
        : seatLimitVal.state === "empty"
          ? { state: "not_configured" }
          : { state: "unavailable" };

  const trendDays = bag.participationTrend?.data?.trendDays ?? [];

  const kpis: RebuiltKpiCard<string>[] = [
    {
      id: "enrolled_learners",
      label: "Enrolled learners",
      unit: "count",
      figure: learnersVal,
      direction: "up_good",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/district/learners",
    },
    {
      id: "active_learners",
      label: "Active learners",
      unit: "count",
      figure: activeFigure,
      direction: "up_good",
      comparison: buildComparison({
        current: activeFigure,
        previous: act?.previousActiveInPeriod,
        previousAvailable: act?.activityState === "ok",
        periodLabel: prevPeriodLabel,
        windowStart: act?.previousWindow?.windowStart,
        windowEnd: act?.previousWindow?.windowEnd,
        missingReason: act?.activityState === "unavailable" ? "source_unreadable" : "earlier_window_not_read",
      }),
      // E4: no mastery sparkline on Active learners (sparklines appear only with
      // their own series and only where a real comparison exists).
      periodLabel,
      asOf,
      href: "/admin/district/learners",
    },
    {
      id: "new_learners",
      label: "New learners",
      unit: "count",
      figure: newLearnersFigure,
      direction: "up_good",
      comparison: buildComparison({
        current: newLearnersFigure,
        previous: act?.previousNewInPeriod,
        previousAvailable: typeof act?.previousNewInPeriod === "number",
        periodLabel: prevPeriodLabel,
        windowStart: act?.previousWindow?.windowStart,
        windowEnd: act?.previousWindow?.windowEnd,
        missingReason: "earlier_window_not_read",
      }),
      periodLabel,
      asOf,
      href: "/admin/district/learners",
    },
    {
      id: "active_schools",
      label: "Active schools",
      unit: "count",
      figure: schoolsVal,
      direction: "up_good",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/district/schools",
    },
    {
      id: "seat_utilization",
      label: "Seat utilization",
      unit: "percent",
      figure: seatPctVal,
      direction: "neutral",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
    },
    {
      id: "compliance_score",
      label: "Compliance readiness",
      unit: "percent",
      figure: complianceFigure,
      direction: "up_good",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/compliance",
    },
  ];

  const trend: TrendPanelData<string> & PanelReadMeta = {
    kind: "trend",
    variant: "line",
    granularity: "day",
    labels: trendDays.map((d) => d.day),
    series: [
      {
        id: "mastery",
        label: "Average mastery",
        direction: "up_good",
        points: trendDays.map<DashboardValue>((d) =>
          d.observed && typeof d.mastery === "number" ? { state: "ok", value: d.mastery } : { state: "empty" },
        ),
      },
      {
        id: "on_track",
        label: "On track",
        direction: "up_good",
        points: trendDays.map<DashboardValue>((d) =>
          d.observed && typeof d.onTrack === "number" ? { state: "ok", value: d.onTrack } : { state: "empty" },
        ),
      },
    ],
    ...panelReadMeta(bag.participationTrend),
  };

  const seatRing: RingPanelData<string> & PanelReadMeta = {
    kind: "ring",
    value: learnersVal,
    total: seatLimitVal,
    pct: seatPctVal,
    summary:
      learnersVal.state === "ok" && seatLimitVal.state === "ok"
        ? `${learnersVal.value} of ${seatLimitVal.value} seats assigned`
        : "Seat allocation summary",
    ...panelReadMeta(bag.organizationSummary),
  };

  const bySchool = bag.learnersBySchool?.data;
  // No total read means no share: the rows are empty then, and a share is
  // never computed against an assumed zero.
  const totalAssigned = bySchool?.total;
  const learnersBySchool: RankedRowsPanelData<string> & PanelReadMeta = {
    kind: "ranked_rows",
    direction: "neutral",
    total: toDashboardValue(bag.learnersBySchool, (d) => d.total),
    rows: (bySchool?.slices ?? []).map((slice) => ({
      id: slice.schoolId,
      label: slice.kind === "other" ? `Other (${slice.schoolsInGroup ?? 0} schools)` : (slice.name ?? "Unnamed school"),
      value: { state: "ok", value: slice.learners },
      sharePct:
        typeof totalAssigned === "number" && totalAssigned > 0
          ? { state: "ok", value: Math.round((slice.learners / totalAssigned) * 100) }
          : { state: "empty" },
      ...(slice.kind === "school" ? { href: `/admin/district/schools/${slice.schoolId}` } : {}),
    })),
    ...panelReadMeta(bag.learnersBySchool),
  };

  const attentionItems: RebuiltAttentionItem<string>[] = [];
  if (bag.districtSped?.data && bag.districtSped.data.upcomingIepReviews > 0) {
    attentionItems.push({
      id: "district-sped-reviews",
      severity: "warning",
      title: "IEP reviews due or overdue",
      detail: `${bag.districtSped.data.upcomingIepReviews} plan reviews overdue (past 365 days) or due within 120 days across schools`,
      count: bag.districtSped.data.upcomingIepReviews,
      href: "/admin/district/sped",
    });
  }
  const unrostered = bag.rosterHealth?.data?.schoolsNotRostered;
  if (typeof unrostered === "number" && unrostered > 0) {
    attentionItems.push({
      id: "district-roster-gaps",
      severity: "warning",
      title: "Schools awaiting rostering",
      detail: `${unrostered} schools have no roster sync yet`,
      count: unrostered,
      href: "/admin/district/integrations",
    });
  }
  if (bag.compliance?.state === "not_configured" || bag.compliance?.data?.state === "not_configured") {
    attentionItems.push({
      id: "district-compliance-setup",
      severity: "notice",
      title: "Compliance controls not configured",
      detail: "Add district compliance evidence to enable readiness scoring",
      href: "/admin/compliance",
    });
  }

  return {
    home: "district",
    tenantId: scope.tenantId,
    displayName: scope.displayName ?? null,
    period,
    periodLabel,
    asOf,
    kpis,
    trend,
    seatRing,
    learnersBySchool,
    attention: capAttention(attentionItems, "/admin/district/activity"),
    labels: defaultRebuiltHostLabels(),
  };
}
