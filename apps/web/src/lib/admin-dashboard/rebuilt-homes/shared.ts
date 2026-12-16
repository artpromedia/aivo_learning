/**
 * D14 Step 3 shared helpers for rebuilt customer-admin home view models.
 *
 * Pure functions only: take server-read source envelopes, return
 * `@aivo/admin-contracts` D14 view-model structures. Nothing here guesses a
 * state from a missing number, fabricates a zero, or formats time in a
 * browser-local zone.
 */
import type {
  AdminReadState,
  AdminSourceResult,
  DashboardAsOf,
  DashboardPanelTone,
  DashboardValue,
  KpiComparison,
  KpiComparisonNoneReason,
  KpiDirection,
  SharedKpiFields,
  ValueWithheldReason,
} from "@aivo/admin-contracts";

export interface RebuiltKpiCard<TLabel = string> extends SharedKpiFields<TLabel> {
  id: string;
  label: TLabel;
  unit: "count" | "percent" | "currency_usd" | "days";
  periodLabel: TLabel;
  href?: string;
}

export interface RebuiltAttentionItem<TLabel = string> {
  id: string;
  severity: "critical" | "warning" | "notice";
  title: TLabel;
  detail: TLabel;
  href?: string;
  count?: number;
}

export interface RebuiltAttentionStrip<TLabel = string> {
  items: RebuiltAttentionItem<TLabel>[];
  overflowCount: number;
  overflowHref?: string;
}

export interface RebuiltQueueRow<TLabel = string> {
  id: string;
  obligation: TLabel;
  dueLabel: TLabel;
  tone: DashboardPanelTone;
  href: string;
}

/**
 * Host label bundle required by `@aivo/admin-ui` (Step 4 acceptance note in
 * `lead-status.md:645`): `tableOnly`, `tone`, `direction`, and `change.omitted`
 * with one sentence per `KpiComparisonNoneReason`.
 */
export interface RebuiltHostLabels {
  tableOnly: string;
  tone: Record<DashboardPanelTone, string>;
  direction: Record<KpiDirection, string>;
  withheld: Record<ValueWithheldReason, string>;
  change: {
    omitted: Record<KpiComparisonNoneReason, string>;
  };
}

export function defaultRebuiltHostLabels(): RebuiltHostLabels {
  return {
    tableOnly: "Table view",
    tone: {
      ok: "On track",
      warn: "Needs attention",
      danger: "Action required",
      neutral: "Informational",
    },
    direction: {
      up_good: "Higher is better",
      down_good: "Lower is better",
      neutral: "Contextual figure",
    },
    // Condition 1 / lead-status.md:661: `small_group` copy must NOT say the
    // group itself is under five, because the sponsor pair rule also maps here.
    withheld: {
      small_group: "Withheld to protect learner privacy",
      protects_other_group: "Withheld so another group cannot be worked out",
      below_source_threshold: "Not reported in this range",
    },
    change: {
      omitted: {
        no_historical_snapshot: "No comparison: this figure is a point-in-time count.",
        earlier_window_not_read: "No comparison: the earlier period was not included in this read.",
        missing_earlier_window: "No comparison: no data was recorded in the earlier period.",
        partial_earlier_window: "No comparison: the earlier period is incomplete.",
        definition_changed: "No comparison: the metric definition changed between periods.",
        stale_current_value: "No comparison: the current figure is from a saved snapshot.",
        window_withheld: "No comparison: one of the two periods is withheld for privacy.",
        countdown_metric: "No comparison: countdown figures do not compare to earlier periods.",
        source_unreadable: "No comparison: the source could not be read.",
      },
    },
  };
}

const UTC_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** Format an ISO-8601 UTC instant as an explicit UTC "As of" line. */
export function formatUtcAsOf(iso: string): DashboardAsOf<string> {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { at: iso, label: `As of ${iso} (UTC)` };
  }
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = UTC_MONTHS[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return {
    at: d.toISOString(),
    label: `As of ${day} ${month} ${year}, ${hh}:${mm} UTC`,
  };
}

export interface PanelReadMeta {
  sourceState: AdminReadState;
  sourceReason?: string | null;
}

/** Extract the read state and reason from an `AdminSourceResult` for panel-level honesty. */
export function panelReadMeta<T>(result: AdminSourceResult<T> | undefined): PanelReadMeta {
  if (!result) return { sourceState: "not_configured", sourceReason: "not_requested" };
  return {
    sourceState: result.state,
    sourceReason: result.reasonCode ?? null,
  };
}

/** Map an `AdminSourceResult<T>` + extractor to a strict `DashboardValue`. */
export function toDashboardValue<T>(
  result: AdminSourceResult<T> | undefined,
  extract: (data: T) => number | null | undefined,
  opts?: { emptyWhenNull?: boolean },
): DashboardValue {
  // E4 / 7.4: an unrequested source (undefined) is "not read" (`not_configured`),
  // never "failed" (`unavailable`).
  if (!result) return { state: "not_configured" };
  const state: AdminReadState = result.state;
  if (state === "unavailable" || state === "permission_limited" || state === "not_configured") {
    return { state };
  }
  if (state === "empty") {
    return { state: "empty" };
  }
  if (result.data === null || result.data === undefined) {
    return { state: "unavailable" };
  }
  const value = extract(result.data);
  if (value === null || value === undefined || Number.isNaN(value)) {
    return opts?.emptyWhenNull ? { state: "empty" } : { state: "unavailable" };
  }
  if (state === "stale") {
    return { state: "stale", value, snapshotAt: result.sourceAsOf ?? result.readAt };
  }
  if (state === "partial" || state === "estimated") {
    return { state, value };
  }
  return { state: "ok", value };
}

/** Build a server-computed comparison from two equal-length windows. */
export function buildComparison(params: {
  current: DashboardValue;
  previous: number | null | undefined;
  previousAvailable: boolean;
  periodLabel: string;
  windowStart?: string;
  windowEnd?: string;
  missingReason?: KpiComparisonNoneReason;
}): KpiComparison<string> {
  const { current, previous, previousAvailable, periodLabel, windowStart, windowEnd, missingReason } = params;
  if (current.state === "stale") {
    return { kind: "none", reason: "stale_current_value" };
  }
  if (current.state === "withheld") {
    return { kind: "none", reason: "window_withheld" };
  }
  if (
    current.state === "unavailable" ||
    current.state === "permission_limited" ||
    current.state === "not_configured"
  ) {
    return { kind: "none", reason: "source_unreadable" };
  }
  if (current.state === "empty") {
    return { kind: "none", reason: missingReason ?? "missing_earlier_window" };
  }
  if (
    current.state !== "ok" &&
    current.state !== "partial" &&
    current.state !== "estimated"
  ) {
    return { kind: "none", reason: "source_unreadable" };
  }
  if (!previousAvailable) {
    return { kind: "none", reason: missingReason ?? "earlier_window_not_read" };
  }
  if (previous === null || previous === undefined || Number.isNaN(previous) || !windowStart || !windowEnd) {
    return { kind: "none", reason: missingReason ?? "missing_earlier_window" };
  }
  const deltaAbsolute = Math.round((current.value - previous) * 100) / 100;
  const deltaPct =
    previous === 0 ? null : Math.round(((current.value - previous) / previous) * 1000) / 10;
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

/** Cap attention items to the brief's limit of 3 and attach overflow link. */
export function capAttention<TLabel = string>(
  items: readonly RebuiltAttentionItem<TLabel>[],
  overflowHref?: string,
): RebuiltAttentionStrip<TLabel> {
  const MAX = 3;
  const capped = items.slice(0, MAX);
  const overflowCount = Math.max(0, items.length - MAX);
  return {
    items: capped,
    overflowCount,
    ...(overflowCount > 0 && overflowHref ? { overflowHref } : {}),
  };
}

/**
 * 7.5.3: choose unresolved-term fallback wording by `reasonCode` so a failed
 * calendar read (`calendar_unreadable`) is never mislabelled "no term calendar found".
 */
export function formatUnresolvedTermLabel(
  period: "term" | "year",
  windowDays: number | undefined,
  reasonCode?: string | null,
): string {
  const days = typeof windowDays === "number" && windowDays > 0 ? windowDays : 30;
  const noun = period === "year" ? "school-year" : "term";
  if (reasonCode === "no_term_calendar" || reasonCode === "no_active_term") {
    return `Last ${days} days (UTC, no ${noun} calendar found)`;
  }
  if (reasonCode === "calendar_unreadable") {
    return `Last ${days} days (UTC, ${noun} calendar unavailable)`;
  }
  return `Last ${days} days (UTC, ${noun} window unavailable)`;
}

/**
 * 7.5.3: compute the overdue boundary from `reviewDate` against `readAt` so
 * queue rows agree with the KPI count (`reviewDate < now`) — a review 6 hours
 * late shows "Overdue (< 1 day)", never "Due today" or "Due in 0 days".
 */
export function formatReviewDueLabel(
  reviewDate: string | null | undefined,
  daysUntilReview: number,
  readAt: string,
): { isOverdue: boolean; dueLabel: string } {
  const readAtMs = Date.parse(readAt);
  const reviewMs = reviewDate ? Date.parse(reviewDate) : Number.NaN;
  const isOverdue =
    Number.isFinite(reviewMs) && Number.isFinite(readAtMs)
      ? reviewMs < readAtMs
      : daysUntilReview < 0;
  if (isOverdue) {
    const absDays = Math.abs(daysUntilReview);
    return {
      isOverdue: true,
      dueLabel: absDays === 0 ? "Overdue (< 1 day)" : `Overdue by ${absDays} days`,
    };
  }
  return {
    isOverdue: false,
    dueLabel: daysUntilReview === 0 ? "Due today" : `Due in ${daysUntilReview} days`,
  };
}
