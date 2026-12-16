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

/**
 * Matches the real `GET /api/admin-svc/platform/system-health` raw response shape
 * (`services/admin-svc/src/routes/platform.ts:716-741`, 7.4).
 * `state` is optional because the raw service response does not carry a top-level
 * `state` field (callers may pass `state: "unavailable" | "permission_limited"`
 * when the HTTP fetch failed or was denied).
 */
export interface PlatformSystemHealthInput {
  state?: "ok" | "unavailable" | "permission_limited";
  error?: string;
  degraded?: boolean;
  /** Raw service sends string statuses ("ok" | "unavailable"); objects also accepted. */
  sources?: Record<string, string | { state?: string; error?: string }>;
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
  aiRequests24h?: number | null;
  aiEstimatedCostUsd24h?: number | null;
  aiAvgLatencyMs24h?: number | null;
  aiPrevious24h?: {
    requestCount: number | null;
    estimatedCostUsd: number | null;
    avgLatencyMs: number | null;
    windowStart: string;
    windowEnd: string;
  } | null;
  aiPrevious24hState?: "ok" | "unavailable";
}

/**
 * Matches the real `GET /api/admin-svc/platform/usage-trends` raw response shape
 * (`services/admin-svc/src/routes/platform.ts:816-824`, 7.4/7.5.3).
 */
export interface PlatformUsageTrendsInput {
  state?: "ok" | "unavailable" | "permission_limited";
  error?: string;
  days?: number;
  points?: Array<{ day: string; newUsers: number; newLearners: number }>;
  previousTotals?: {
    newUsers: number;
    newLearners: number;
    windowStart: string;
    windowEnd: string;
  } | null;
  previousTotalsState?: "ok" | "unavailable";
}

function asFiniteNumOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function asFiniteNum(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

/**
 * 7.5.3: Raw-response adapter for `GET /api/admin-svc/platform/system-health`.
 * Zero demo fallback; preserves every service field including `nonprofit`,
 * `foundation`, `sponsor`, `unknown`, `aiPrevious24h`, and raw string `sources`.
 */
export function adaptPlatformSystemHealthResponse(raw: unknown): PlatformSystemHealthInput {
  if (!raw || typeof raw !== "object") {
    return { state: "unavailable" };
  }
  const w = raw as Record<string, unknown>;
  if (w.state === "unavailable" || w.state === "permission_limited") {
    return { state: w.state };
  }
  if (typeof w.error === "string" && w.sources === undefined && w.tenantsTotal === undefined && w.tenantCounts === undefined) {
    return { state: "unavailable", error: w.error };
  }
  const tc = w.tenantCounts && typeof w.tenantCounts === "object" ? (w.tenantCounts as Record<string, unknown>) : null;
  const prev = w.aiPrevious24h && typeof w.aiPrevious24h === "object" ? (w.aiPrevious24h as Record<string, unknown>) : null;
  return {
    state: "ok",
    degraded: Boolean(w.degraded),
    sources: w.sources && typeof w.sources === "object" ? (w.sources as Record<string, string | { state?: string; error?: string }>) : undefined,
    tenantsTotal: asFiniteNumOrNull(w.tenantsTotal),
    tenantCounts: tc
      ? {
          district: asFiniteNum(tc.district),
          school: asFiniteNum(tc.school),
          family: asFiniteNum(tc.family),
          nonprofit: asFiniteNum(tc.nonprofit),
          foundation: asFiniteNum(tc.foundation),
          sponsor: asFiniteNum(tc.sponsor),
          unknown: asFiniteNum(tc.unknown),
        }
      : null,
    aiRequests24h: asFiniteNumOrNull(w.aiRequests24h),
    aiEstimatedCostUsd24h: asFiniteNumOrNull(w.aiEstimatedCostUsd24h),
    aiAvgLatencyMs24h: asFiniteNumOrNull(w.aiAvgLatencyMs24h),
    aiPrevious24h: prev
      ? {
          requestCount: asFiniteNumOrNull(prev.requestCount),
          estimatedCostUsd: asFiniteNumOrNull(prev.estimatedCostUsd),
          avgLatencyMs: asFiniteNumOrNull(prev.avgLatencyMs),
          windowStart: typeof prev.windowStart === "string" ? prev.windowStart : "",
          windowEnd: typeof prev.windowEnd === "string" ? prev.windowEnd : "",
        }
      : null,
    aiPrevious24hState:
      w.aiPrevious24hState === "ok" || w.aiPrevious24hState === "unavailable"
        ? w.aiPrevious24hState
        : undefined,
  };
}

/**
 * 7.5.3: Raw-response adapter for `GET /api/admin-svc/platform/usage-trends`.
 * Zero demo fallback; error bodies without `points` resolve to `state: "unavailable"`.
 */
export function adaptPlatformUsageTrendsResponse(raw: unknown): PlatformUsageTrendsInput {
  if (!raw || typeof raw !== "object") {
    return { state: "unavailable", days: 0, points: [] };
  }
  const w = raw as Record<string, unknown>;
  if (w.state === "unavailable" || w.state === "permission_limited") {
    return { state: w.state, days: asFiniteNum(w.days), points: [] };
  }
  if (!Array.isArray(w.points)) {
    return {
      state: "unavailable",
      error: typeof w.error === "string" ? w.error : "missing_points",
      days: asFiniteNum(w.days),
      points: [],
    };
  }
  const prev = w.previousTotals && typeof w.previousTotals === "object" ? (w.previousTotals as Record<string, unknown>) : null;
  return {
    state: "ok",
    days: asFiniteNum(w.days) || w.points.length,
    points: w.points.map((p: any) => ({
      day: typeof p?.day === "string" ? p.day : "",
      newUsers: asFiniteNum(p?.newUsers),
      newLearners: asFiniteNum(p?.newLearners),
    })),
    previousTotals: prev
      ? {
          newUsers: asFiniteNum(prev.newUsers),
          newLearners: asFiniteNum(prev.newLearners),
          windowStart: typeof prev.windowStart === "string" ? prev.windowStart : "",
          windowEnd: typeof prev.windowEnd === "string" ? prev.windowEnd : "",
        }
      : null,
    previousTotalsState:
      w.previousTotalsState === "ok" || w.previousTotalsState === "unavailable"
        ? w.previousTotalsState
        : undefined,
  };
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
  const healthIsErrorBody =
    typeof health.error === "string" &&
    health.sources === undefined &&
    health.tenantsTotal === undefined &&
    health.tenantCounts === undefined;
  const healthState: "ok" | "unavailable" | "permission_limited" =
    health.state ?? (healthIsErrorBody ? "unavailable" : "ok");
  const trendPoints = Array.isArray(trends.points) ? trends.points : [];
  const trendDays = typeof trends.days === "number" && trends.days > 0 ? trends.days : trendPoints.length;
  const trendsState: "ok" | "unavailable" | "permission_limited" =
    trends.state ?? (Array.isArray(trends.points) ? "ok" : "unavailable");

  const tenantsVal: DashboardValue =
    healthState !== "ok"
      ? { state: healthState }
      : typeof health.tenantsTotal === "number"
        ? { state: "ok", value: health.tenantsTotal }
        : { state: "unavailable" };

  const aiReqVal: DashboardValue =
    healthState !== "ok"
      ? { state: healthState }
      : typeof health.aiRequests24h === "number"
        ? { state: "ok", value: health.aiRequests24h }
        : { state: "unavailable" };

  const aiCostVal: DashboardValue =
    healthState !== "ok"
      ? { state: healthState }
      : typeof health.aiEstimatedCostUsd24h === "number"
        ? { state: "ok", value: health.aiEstimatedCostUsd24h }
        : { state: "unavailable" };

  const newUsersTotal = trendPoints.reduce((sum, p) => sum + p.newUsers, 0);
  const newLearnersTotal = trendPoints.reduce((sum, p) => sum + p.newLearners, 0);
  const newUsersVal: DashboardValue =
    trendsState !== "ok" ? { state: trendsState } : { state: "ok", value: newUsersTotal };
  const newLearnersVal: DashboardValue =
    trendsState !== "ok" ? { state: trendsState } : { state: "ok", value: newLearnersTotal };

  const newUsersComparison = compareValues({
    current: newUsersVal,
    previous: trends.previousTotals?.newUsers,
    previousOk: trends.previousTotalsState === "ok",
    periodLabel: `vs previous ${trendDays} days (UTC)`,
    windowStart: trends.previousTotals?.windowStart,
    windowEnd: trends.previousTotals?.windowEnd,
    fallbackReason: trends.previousTotalsState === "unavailable" ? "source_unreadable" : "earlier_window_not_read",
  });
  const newLearnersComparison = compareValues({
    current: newLearnersVal,
    previous: trends.previousTotals?.newLearners,
    previousOk: trends.previousTotalsState === "ok",
    periodLabel: `vs previous ${trendDays} days (UTC)`,
    windowStart: trends.previousTotals?.windowStart,
    windowEnd: trends.previousTotals?.windowEnd,
    fallbackReason: trends.previousTotalsState === "unavailable" ? "source_unreadable" : "earlier_window_not_read",
  });

  const kpis: RebuiltPlatformKpi[] = [
    {
      id: "platform_tenants",
      label: "Tenants",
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
      href: "/platform/ai-governance",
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
      href: "/platform/ai-governance",
    },
    {
      id: "platform_new_users",
      label: "New users",
      unit: "count",
      figure: newUsersVal,
      direction: "up_good",
      comparison: newUsersComparison,
      // E4: sparkline appears only with its own series AND only when a comparison exists.
      ...(trendsState === "ok" && trendPoints.length > 0 && newUsersComparison.kind === "real"
        ? {
            series: {
              granularity: "day" as const,
              labels: trendPoints.map((p) => p.day),
              points: trendPoints.map<DashboardValue>((p) => ({ state: "ok", value: p.newUsers })),
            },
          }
        : {}),
      periodLabel: `Last ${trendDays} days (UTC)`,
      asOf,
      href: "/platform/tenants",
    },
    {
      id: "platform_new_learners",
      label: "New learners",
      unit: "count",
      figure: newLearnersVal,
      direction: "up_good",
      comparison: newLearnersComparison,
      ...(trendsState === "ok" && trendPoints.length > 0 && newLearnersComparison.kind === "real"
        ? {
            series: {
              granularity: "day" as const,
              labels: trendPoints.map((p) => p.day),
              points: trendPoints.map<DashboardValue>((p) => ({ state: "ok", value: p.newLearners })),
            },
          }
        : {}),
      periodLabel: `Last ${trendDays} days (UTC)`,
      asOf,
      href: "/platform/tenants",
    },
  ];

  // platform.ts:687 already sets tenantCounts.sponsor = nonprofit + foundation;
  // use tc.sponsor directly so sponsor tenants are never double-counted.
  const tc = health.tenantCounts;
  const sponsorTotal = tc ? tc.sponsor : 0;
  const tenantMix: StackedBarPanelData<string> = {
    kind: "stacked_bar",
    total: tenantsVal,
    basis: { kind: "complete" },
    segments: tc
      ? [
          { id: "district", label: "Districts", value: { state: "ok", value: tc.district }, tone: "ok" },
          { id: "school", label: "Schools", value: { state: "ok", value: tc.school }, tone: "neutral" },
          { id: "sponsor", label: "Sponsors", value: { state: "ok", value: sponsorTotal }, tone: "ok" },
          { id: "family", label: "Families", value: { state: "ok", value: tc.family }, tone: "neutral" },
          ...(tc.unknown > 0
            ? [{ id: "unknown", label: "Other", value: { state: "ok" as const, value: tc.unknown }, tone: "warn" as const }]
            : []),
        ]
      : [],
  };

  const usageTrend: TrendPanelData<string> = {
    kind: "trend",
    variant: "area",
    granularity: "day",
    labels: trendPoints.map((p) => p.day),
    series: [
      {
        id: "new_users",
        label: "New users",
        direction: "up_good",
        points: trendPoints.map<DashboardValue>((p) => ({ state: "ok", value: p.newUsers })),
      },
      {
        id: "new_learners",
        label: "New learners",
        direction: "up_good",
        points: trendPoints.map<DashboardValue>((p) => ({ state: "ok", value: p.newLearners })),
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
