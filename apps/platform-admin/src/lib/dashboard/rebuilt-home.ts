/**
 * D14 Step 3 rebuilt Platform home view-model builder (`apps/platform-admin`).
 *
 * Depends on NOTHING that exists only when `AIVO_PLATFORM_CONTROL_PLANE_V2`
 * is on (`followup-devin-2.md:49`). Consumes `system-health` and `usage-trends`
 * payloads (including Option 1 items 1.2, 1.3, 1.6) and emits `@aivo/admin-contracts`
 * D14 KPIs with explicit direction, comparison, series, and UTC `asOf`.
 */
import type {
  DashboardAsOf,
  DashboardPanelTone,
  DashboardValue,
  KpiComparison,
  KpiComparisonNoneReason,
  KpiDirection,
  SharedKpiFields,
  StackedBarPanelData,
  TrendPanelData,
} from "@aivo/admin-contracts";

export interface PlatformSystemHealthInput {
  state: "ok" | "unavailable" | "permission_limited";
  tenantsTotal?: number | null;
  tenantCounts?: {
    district: number;
    school: number;
    family: number;
    nonprofit: number;
    foundation: number;
    sponsor: number;
    unknown: number;
  } | null;
  ai24h?: {
    requestCount: number | null;
    estimatedCostUsd: number | null;
    avgLatencyMs: number | null;
  } | null;
  aiPrevious24h?: {
    requestCount: number;
    estimatedCostUsd: number;
    avgLatencyMs: number;
    windowStart: string;
    windowEnd: string;
  } | null;
  aiPrevious24hState?: "ok" | "unavailable";
}

export interface PlatformUsageTrendsInput {
  state: "ok" | "unavailable" | "permission_limited";
  days: number;
  points: Array<{ day: string; newUsers: number; newLearners: number }>;
  previousTotals?: {
    newUsers: number;
    newLearners: number;
    windowStart: string;
    windowEnd: string;
  } | null;
  previousTotalsState?: "ok" | "unavailable";
}

export interface RebuiltPlatformKpi extends SharedKpiFields<string> {
  id: string;
  label: string;
  unit: "count" | "currency_usd";
  periodLabel: string;
  href: string;
}

export interface RebuiltPlatformHomeViewModel {
  home: "platform";
  asOf: DashboardAsOf<string>;
  kpis: RebuiltPlatformKpi[];
  tenantMix: StackedBarPanelData<string>;
  usageTrend: TrendPanelData<string>;
  labels: {
    tableOnly: string;
    tone: Record<DashboardPanelTone, string>;
    direction: Record<KpiDirection, string>;
    change: { omitted: Record<KpiComparisonNoneReason, string> };
  };
}

const UTC_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function utcAsOf(iso: string): DashboardAsOf<string> {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { at: iso, label: `As of ${iso} (UTC)` };
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = UTC_MONTHS[d.getUTCMonth()];
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return { at: d.toISOString(), label: `As of ${dd} ${mm} ${d.getUTCFullYear()}, ${hh}:${mi} UTC` };
}

function compareValues(params: {
  current: DashboardValue;
  previous: number | null | undefined;
  previousOk: boolean;
  periodLabel: string;
  windowStart?: string;
  windowEnd?: string;
  fallbackReason?: KpiComparisonNoneReason;
}): KpiComparison<string> {
  const { current, previous, previousOk, periodLabel, windowStart, windowEnd, fallbackReason } = params;
  if (current.state !== "ok") {
    return { kind: "none", reason: current.state === "empty" ? "missing_earlier_window" : "source_unreadable" };
  }
  if (!previousOk || previous === null || previous === undefined || !windowStart || !windowEnd) {
    return { kind: "none", reason: fallbackReason ?? "source_unreadable" };
  }
  const deltaAbsolute = Math.round((current.value - previous) * 100) / 100;
  const deltaPct = previous === 0 ? null : Math.round(((current.value - previous) / previous) * 1000) / 10;
  return {
    kind: "real",
    previousValue: previous,
    deltaAbsolute,
    deltaPct,
    periodLabel,
    windowStart,
    windowEnd,
  };
}

export function buildRebuiltPlatformHomeViewModel(params: {
  health: PlatformSystemHealthInput;
  trends: PlatformUsageTrendsInput;
  readAt: string;
}): RebuiltPlatformHomeViewModel {
  const { health, trends, readAt } = params;
  const asOf = utcAsOf(readAt);

  const tenantsVal: DashboardValue =
    health.state !== "ok"
      ? { state: health.state }
      : typeof health.tenantsTotal === "number"
        ? { state: "ok", value: health.tenantsTotal }
        : { state: "unavailable" };

  const aiReqVal: DashboardValue =
    health.state !== "ok"
      ? { state: health.state }
      : typeof health.ai24h?.requestCount === "number"
        ? { state: "ok", value: health.ai24h.requestCount }
        : { state: "unavailable" };

  const aiCostVal: DashboardValue =
    health.state !== "ok"
      ? { state: health.state }
      : typeof health.ai24h?.estimatedCostUsd === "number"
        ? { state: "ok", value: health.ai24h.estimatedCostUsd }
        : { state: "unavailable" };

  const newUsersTotal = trends.points.reduce((sum, p) => sum + p.newUsers, 0);
  const newLearnersTotal = trends.points.reduce((sum, p) => sum + p.newLearners, 0);
  const newUsersVal: DashboardValue =
    trends.state !== "ok" ? { state: trends.state } : { state: "ok", value: newUsersTotal };
  const newLearnersVal: DashboardValue =
    trends.state !== "ok" ? { state: trends.state } : { state: "ok", value: newLearnersTotal };

  const kpis: RebuiltPlatformKpi[] = [
    {
      id: "platform_tenants",
      label: "Active tenants",
      unit: "count",
      figure: tenantsVal,
      direction: "up_good",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/platform/tenants",
    },
    {
      id: "platform_ai_requests_24h",
      label: "AI requests (24h)",
      unit: "count",
      figure: aiReqVal,
      direction: "neutral",
      comparison: compareValues({
        current: aiReqVal,
        previous: health.aiPrevious24h?.requestCount,
        previousOk: health.aiPrevious24hState === "ok",
        periodLabel: "vs previous 24 hours (UTC)",
        windowStart: health.aiPrevious24h?.windowStart,
        windowEnd: health.aiPrevious24h?.windowEnd,
      }),
      periodLabel: "Last 24 hours (UTC)",
      asOf,
      href: "/platform/ai-costs",
    },
    {
      id: "platform_ai_cost_24h",
      label: "AI spend (24h)",
      unit: "currency_usd",
      figure: aiCostVal,
      direction: "down_good",
      comparison: compareValues({
        current: aiCostVal,
        previous: health.aiPrevious24h?.estimatedCostUsd,
        previousOk: health.aiPrevious24hState === "ok",
        periodLabel: "vs previous 24 hours (UTC)",
        windowStart: health.aiPrevious24h?.windowStart,
        windowEnd: health.aiPrevious24h?.windowEnd,
      }),
      periodLabel: "Last 24 hours (UTC)",
      asOf,
      href: "/platform/ai-costs",
    },
    {
      id: "platform_new_users",
      label: "New users",
      unit: "count",
      figure: newUsersVal,
      direction: "up_good",
      comparison: compareValues({
        current: newUsersVal,
        previous: trends.previousTotals?.newUsers,
        previousOk: trends.previousTotalsState === "ok",
        periodLabel: `vs previous ${trends.days} days (UTC)`,
        windowStart: trends.previousTotals?.windowStart,
        windowEnd: trends.previousTotals?.windowEnd,
      }),
      ...(trends.state === "ok" && trends.points.length > 0
        ? {
            series: {
              granularity: "day" as const,
              labels: trends.points.map((p) => p.day),
              points: trends.points.map<DashboardValue>((p) => ({ state: "ok", value: p.newUsers })),
            },
          }
        : {}),
      periodLabel: `Last ${trends.days} days (UTC)`,
      asOf,
      href: "/platform/users",
    },
    {
      id: "platform_new_learners",
      label: "New learners",
      unit: "count",
      figure: newLearnersVal,
      direction: "up_good",
      comparison: compareValues({
        current: newLearnersVal,
        previous: trends.previousTotals?.newLearners,
        previousOk: trends.previousTotalsState === "ok",
        periodLabel: `vs previous ${trends.days} days (UTC)`,
        windowStart: trends.previousTotals?.windowStart,
        windowEnd: trends.previousTotals?.windowEnd,
      }),
      ...(trends.state === "ok" && trends.points.length > 0
        ? {
            series: {
              granularity: "day" as const,
              labels: trends.points.map((p) => p.day),
              points: trends.points.map<DashboardValue>((p) => ({ state: "ok", value: p.newLearners })),
            },
          }
        : {}),
      periodLabel: `Last ${trends.days} days (UTC)`,
      asOf,
      href: "/platform/tenants",
    },
  ];

  const tc = health.tenantCounts;
  const tenantMix: StackedBarPanelData<string> = {
    kind: "stacked_bar",
    total: tenantsVal,
    basis: { kind: "complete" },
    segments: tc
      ? [
          { id: "district", label: "Districts", value: { state: "ok", value: tc.district }, tone: "ok" },
          { id: "school", label: "Schools", value: { state: "ok", value: tc.school }, tone: "neutral" },
          { id: "sponsor", label: "Sponsors", value: { state: "ok", value: tc.sponsor }, tone: "ok" },
          { id: "family", label: "Families", value: { state: "ok", value: tc.family }, tone: "neutral" },
        ]
      : [],
  };

  const usageTrend: TrendPanelData<string> = {
    kind: "trend",
    variant: "area",
    granularity: "day",
    labels: trends.points.map((p) => p.day),
    series: [
      {
        id: "new_users",
        label: "New users",
        direction: "up_good",
        points: trends.points.map<DashboardValue>((p) => ({ state: "ok", value: p.newUsers })),
      },
      {
        id: "new_learners",
        label: "New learners",
        direction: "up_good",
        points: trends.points.map<DashboardValue>((p) => ({ state: "ok", value: p.newLearners })),
      },
    ],
  };

  return {
    home: "platform",
    asOf,
    kpis,
    tenantMix,
    usageTrend,
    labels: {
      tableOnly: "Table view",
      tone: { ok: "Healthy", warn: "Watch", danger: "Critical", neutral: "Info" },
      direction: { up_good: "Higher is better", down_good: "Lower is better", neutral: "Contextual" },
      change: {
        omitted: {
          no_historical_snapshot: "No comparison: point-in-time snapshot.",
          earlier_window_not_read: "No comparison: earlier window not requested.",
          missing_earlier_window: "No comparison: no earlier window recorded.",
          partial_earlier_window: "No comparison: earlier window incomplete.",
          definition_changed: "No comparison: definition changed between periods.",
          stale_current_value: "No comparison: current value is stale.",
          window_withheld: "No comparison: one window is withheld.",
          countdown_metric: "No comparison: countdown figure.",
          source_unreadable: "No comparison: source could not be read.",
        },
      },
    },
  };
}
