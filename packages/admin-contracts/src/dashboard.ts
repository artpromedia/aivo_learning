/**
 * Shared dashboard read-state + view-model contract (admin design docs 05/06/07/08,
 * enterprise-admin redesign SPEC §3).
 *
 * BOTH admin surfaces build their landing dashboards the same way: a server-side
 * orchestrator reads role-authorized sources independently, every source resolves
 * to a typed read-state envelope (never an exception, never a fabricated zero),
 * and a pure registry assembles a role-specific view model that components merely
 * project. apps/platform-admin pioneered the behavior; apps/web `/admin` (the
 * customer console) implements the SAME semantics for district_admin /
 * school_admin / sped_lead. What is shared here is MEANING — states, envelopes,
 * severity, periods — never React, never chrome: the control plane stays plane,
 * the customer console stays warm, and neither can drift from the honesty rules.
 *
 * Binding honesty rules encoded by this contract (SPEC §3):
 *   1. A failed read NEVER renders as 0 — it renders its state word.
 *   2. No observations ≠ 0%: an empty read is `empty`, not a number.
 *   3. `permission_limited` data must stay null — a number the caller may not
 *      see is not "0", it is absent.
 *   4. Derived figures inherit the weakest input state (see worstState) and
 *      always carry methodology.
 *   5. Read time (`readAt`) and source data time (`sourceAsOf`) are different
 *      facts and are never conflated.
 */

/**
 * Every source read resolves to exactly one of these states. The union is the
 * whole error-handling contract: readers catch failures internally and encode
 * the outcome, so orchestrators can `Promise.all` without a rejection path and
 * one failed source degrades one card, never the page.
 */
export type AdminReadState =
  | "ok" //                read succeeded, rows/values present
  | "empty" //             read succeeded and the result is genuinely empty
  | "stale" //             a prior value served with its age
  | "partial" //           the aggregate succeeded but named sub-sources failed
  | "estimated" //         the value is a modelled estimate, not a measurement
  | "not_configured" //    the deployment identifiably lacks this integration/model
  | "permission_limited" //backend refused this caller (403); data MUST stay null
  | "unavailable"; //      read failed (timeout/5xx/network); never rendered as zero

export const ADMIN_READ_STATES: readonly AdminReadState[] = [
  "ok",
  "empty",
  "stale",
  "partial",
  "estimated",
  "not_configured",
  "permission_limited",
  "unavailable",
] as const;

/**
 * The scope a source was read at. Carried on the envelope so every rendered
 * figure can say WHOSE data it is (organization / school / caseload) and so
 * cross-scope leaks are visible in the contract, not just in code review.
 */
export interface AdminSourceScope {
  tenantId?: string;
  schoolId?: string;
  /** SPED caseload scoping: the assignment ids the caller may see. */
  assignmentIds?: string[];
  kind: "organization" | "school" | "caseload";
}

/**
 * The per-source read envelope. `data` is null exactly when the read failed or
 * was refused; a successful-but-empty read keeps `data` (the empty aggregate)
 * with `state: "empty"` so "0 rows read fine" and "read failed" can never be
 * confused downstream.
 */
export interface AdminSourceResult<T> {
  state: AdminReadState;
  data: T | null;
  /** Human-stable source name, e.g. "admin-svc · school overview · rostering". */
  source: string;
  /** When THIS server read the source — ISO 8601 UTC. */
  readAt: string;
  /** Backend-reported data timestamp, only when the backend emitted one. */
  sourceAsOf?: string;
  /** Named sub-sources that failed, for `partial`. */
  missingSources?: string[];
  /** Machine reason, e.g. "http_502", "timeout", "service_url_unset". */
  reasonCode?: string;
  retryable?: boolean;
  /** Present on every derived figure: how the number was produced. */
  methodology?: string;
  scope?: AdminSourceScope;
  /**
   * Transport correlation (P0-D): the request id the failed read carried,
   * so ONE transport failure has ONE root incident identity across the
   * card, the server log line, the span, and the upstream service's log.
   */
  requestId?: string;
  /**
   * Customer-safe support token derived from requestId
   * (supportReferenceFromRequestId) — what a district admin quotes to
   * support; never raw internal diagnostics.
   */
  supportReference?: string;
  /**
   * Groups sources that failed for ONE shared reason (a database incident,
   * an unreachable owning service) so the dashboard presents one parent
   * incident instead of N identical warnings (redesign handoff
   * `failureDomain`). Absent on healthy reads.
   */
  failureDomain?: string;
  /**
   * For state="stale": when the served last-known-good envelope was
   * VERIFIED (saved after a successful authorized read). The UI shows this
   * as the data's honest age; `sourceAsOf` keeps the backend data
   * timestamp when one exists.
   */
  snapshotAt?: string;
  /**
   * Upstream Retry-After hint in milliseconds (429/503 with a parseable
   * header). The retry control's cooldown honors it; absent means the
   * default cooldown applies.
   */
  retryAfterMs?: number;
  /** Contract version the owning service reported for this read, when any. */
  contractVersion?: string;
  /**
   * Customer-facing data-category id for this source (e.g. "enrollment",
   * "rostering", "activity_history"). The ONLY source identity customer
   * surfaces may render — `source` above stays internal (logs, telemetry,
   * tests). Stamped by the readers; absent falls back to a generic
   * platform-records category.
   */
  customerSafeCategory?: string;
}

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

/**
 * The trend windows the customer data layer honors (SPEC §8). The three
 * fixed windows are always available. "term" and "year" resolve SERVER-SIDE
 * against the tenant's REAL school-calendar terms (`school_calendar_terms`,
 * written by the pacing domain): the endpoint reports what it applied in
 * `periodResolution`, and when a tenant has no term calendar it says so and
 * falls back to the default fixed window — it never invents a term.
 */
export type AcademicPeriod = "7d" | "30d" | "90d" | "term" | "year";

export const ACADEMIC_PERIODS: readonly AcademicPeriod[] = [
  "7d",
  "30d",
  "90d",
  "term",
  "year",
] as const;

export const DEFAULT_ACADEMIC_PERIOD: AcademicPeriod = "30d";

/** Fixed-window day counts; term/year have none (calendar-resolved). */
export const ACADEMIC_PERIOD_DAYS: Partial<Record<AcademicPeriod, number>> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

/** Server-side validation for the `?period=` URL param; bad input falls back. */
export function parseAcademicPeriod(raw: string | null | undefined): AcademicPeriod {
  return (ACADEMIC_PERIODS as readonly string[]).includes(raw ?? "")
    ? (raw as AcademicPeriod)
    : DEFAULT_ACADEMIC_PERIOD;
}

/**
 * What window the overview endpoint ACTUALLY applied for the requested
 * period — the read-side truth the toolbar renders. `resolved: false` means
 * the request asked for a calendar window the tenant cannot express
 * (`reasonCode` says why) and the endpoint used the fallback fixed window
 * instead; the UI must say so rather than silently pretending.
 */
export interface PeriodResolution {
  requested: string;
  resolved: boolean;
  /** Days of history actually queried. */
  windowDays: number;
  /** "fixed" for 7d/30d/90d, "school_calendar_terms" for term/year. */
  source: "fixed" | "school_calendar_terms";
  /** Real calendar window (YYYY-MM-DD) when term/year resolved. */
  termStart?: string;
  termEnd?: string;
  academicYear?: string | null;
  reasonCode?: "no_term_calendar" | "no_current_term" | "calendar_unreadable";
}

// ---------------------------------------------------------------------------
// Attention severity
// ---------------------------------------------------------------------------

/**
 * Customer-facing severities (SPEC §10): three words a school administrator
 * can act on. Severity is ALWAYS rendered as word + non-color shape; color is
 * reinforcement, never the only channel.
 */
export type AdminAttentionSeverity = "critical" | "warning" | "notice";

export const ADMIN_SEVERITY_RANK: Record<AdminAttentionSeverity, number> = {
  critical: 0,
  warning: 1,
  notice: 2,
};

/** Sort: severity rank asc → affected count desc → stable id compare. */
export function sortAttentionBy<T extends { severity: AdminAttentionSeverity; count?: number; id: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) =>
      ADMIN_SEVERITY_RANK[a.severity] - ADMIN_SEVERITY_RANK[b.severity]
      || (b.count ?? 0) - (a.count ?? 0)
      || a.id.localeCompare(b.id),
  );
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export type AdminSnapshotState = "live" | "partial" | "stale" | "unavailable";

export interface AdminSnapshotView {
  state: AdminSnapshotState;
  /** Sources that reported (readable states). */
  reporting: number;
  total: number;
  /** Human names of sources that could not be read. */
  missing: string[];
  /** The orchestrator's single read clock for the request — ISO 8601 UTC. */
  readAt: string;
}

// ---------------------------------------------------------------------------
// Customer-admin roles
// ---------------------------------------------------------------------------

/**
 * The three customer-admin dashboard compositions. Sponsor organizations map
 * onto district_admin (identity resolves NONPROFIT_ADMIN / FOUNDATION_ADMIN to
 * it); only terminology adapts, via OrgKind — one interface, no fork.
 */
export type CustomerAdminRole = "district_admin" | "school_admin" | "sped_lead";

export const CUSTOMER_ADMIN_ROLES: readonly CustomerAdminRole[] = [
  "district_admin",
  "school_admin",
  "sped_lead",
] as const;

export function isCustomerAdminRole(value: string | null | undefined): value is CustomerAdminRole {
  return (CUSTOMER_ADMIN_ROLES as readonly string[]).includes(value ?? "");
}

/** Maximum primary KPI cards on any admin dashboard (SPEC §8 / platform rule). */
export const MAX_PRIMARY_KPIS = 6;

// ---------------------------------------------------------------------------
// D14 rebuilt homes: shared view-model types (Phase B step 1)
// ---------------------------------------------------------------------------
//
// Both apps' builders produce these; the parts in `@aivo/admin-ui` only draw
// them. Labels are generic: apps/web passes its translated text type,
// apps/platform-admin passes `string`. Nothing here is worked out in the
// browser: every number, change, share and "as of" text comes from the server.

/** What a rise means for a figure. Every figure declares one; there is no default. */
export type KpiDirection = "up_good" | "down_good" | "neutral";

export const KPI_DIRECTIONS: readonly KpiDirection[] = ["up_good", "down_good", "neutral"] as const;

/**
 * Why a value the read knows is not shown. Three different things, drawn with
 * three different words, and none of them says how small the group is.
 */
export type ValueWithheldReason =
  /** The group is too small to show. */
  | "small_group"
  /** Shown, this figure would let another group's figure be worked out. */
  | "protects_other_group"
  /** The source itself gives no number in this range (e.g. plan reviews 1 to 9). */
  | "below_source_threshold";

export const VALUE_WITHHELD_REASONS: readonly ValueWithheldReason[] = [
  "small_group",
  "protects_other_group",
  "below_source_threshold",
] as const;

/**
 * One figure and its state. A part draws from `state` and never guesses it from
 * a missing number. Loading is a state of the whole home, not of a value.
 */
export type DashboardValue =
  | { state: "ok" | "partial" | "estimated"; value: number }
  | { state: "stale"; value: number; snapshotAt: string }
  /** Read fine, nothing observed. Not zero. */
  | { state: "empty" }
  | { state: "withheld"; reason: ValueWithheldReason }
  /** Read failed, was refused, or the integration is absent. Never zero. */
  | { state: "unavailable" | "permission_limited" | "not_configured" };

export type DashboardValueState = DashboardValue["state"];

export const DASHBOARD_VALUE_STATES: readonly DashboardValueState[] = [
  "ok",
  "partial",
  "estimated",
  "stale",
  "empty",
  "withheld",
  "unavailable",
  "permission_limited",
  "not_configured",
] as const;

/** Why a figure has no change shown. The card then shows no pill and no sparkline. */
export type KpiComparisonNoneReason =
  /** The source is a point-in-time value with no stored history. */
  | "no_historical_snapshot"
  /** The read does not return the earlier window (yet). */
  | "earlier_window_not_read"
  /** Nothing is stored for the earlier window. */
  | "missing_earlier_window"
  /** The earlier window is incomplete (e.g. a new tenant or contract). */
  | "partial_earlier_window"
  /** The figure's definition changed between the windows. */
  | "definition_changed"
  /** The current value is stale. */
  | "stale_current_value"
  /** The figure is withheld in either window. */
  | "window_withheld"
  /** A countdown (e.g. days left in a term). */
  | "countdown_metric"
  /** The current read failed, was refused, or is not configured. */
  | "source_unreadable";

export const KPI_COMPARISON_NONE_REASONS: readonly KpiComparisonNoneReason[] = [
  "no_historical_snapshot",
  "earlier_window_not_read",
  "missing_earlier_window",
  "partial_earlier_window",
  "definition_changed",
  "stale_current_value",
  "window_withheld",
  "countdown_metric",
  "source_unreadable",
] as const;

/**
 * A change, computed only on the server from two real windows of equal length.
 * Replaces the optional `deltaPct?: number` on both apps' KPI views.
 */
export type KpiComparison<TLabel = string> =
  | {
      kind: "real";
      previousValue: number;
      /** current - previous. */
      deltaAbsolute: number;
      /** (current - previous) / previous * 100; null when previous is 0. */
      deltaPct: number | null;
      /** E.g. "vs previous 30 days (UTC)", already translated. */
      periodLabel: TLabel;
      /** ISO 8601 UTC bounds of the earlier window, start inclusive, end exclusive. */
      windowStart: string;
      windowEnd: string;
    }
  | { kind: "none"; reason: KpiComparisonNoneReason };

/** When a figure is as of, with the zone named; the part prints `label` and does not format time. */
export interface DashboardAsOf<TLabel = string> {
  /** ISO 8601 UTC. */
  at: string;
  /** E.g. "As of 13 Dec 2026, 14:00 UTC", already translated. */
  label: TLabel;
}

/** A KPI's sparkline: only where a real series exists. A gap is a point, never zero. */
export interface KpiSeries {
  granularity: "day" | "week";
  /** UTC bucket keys ("YYYY-MM-DD"; for weeks, the Monday), ascending. */
  labels: string[];
  /** One per label. */
  points: DashboardValue[];
}

/** Fields both apps' KPI views adopt for the rebuilt homes. */
export interface SharedKpiFields<TLabel = string> {
  figure: DashboardValue;
  direction: KpiDirection;
  comparison: KpiComparison<TLabel>;
  series?: KpiSeries;
  asOf?: DashboardAsOf<TLabel>;
}

export type DashboardPanelTone = "ok" | "warn" | "danger" | "neutral";

/** `trend`, with an area variant; every chart also renders as a table from the same data. */
export interface TrendPanelData<TLabel = string> {
  kind: "trend";
  variant: "line" | "area";
  granularity: "day" | "week";
  /** UTC bucket keys, ascending. */
  labels: string[];
  series: Array<{ id: string; label: TLabel; direction: KpiDirection; points: DashboardValue[] }>;
}

/** A target ring. With no readable total it draws no percentage. */
export interface RingPanelData<TLabel = string> {
  kind: "ring";
  value: DashboardValue;
  /** A real denominator, never an invented goal. */
  total: DashboardValue;
  /** Computed on the server; `ok` only when value and total are. */
  pct: DashboardValue;
  summary: TLabel;
}

/** A ranked breakdown (schools, tenants, cohorts) with thin bars. */
export interface RankedRowsPanelData<TLabel = string> {
  kind: "ranked_rows";
  direction: KpiDirection;
  /** Bar denominator; when absent, bars scale to the largest `ok` row. */
  total?: DashboardValue;
  rows: Array<{
    id: string;
    label: TLabel;
    sublabel?: TLabel;
    value: DashboardValue;
    /** Share of `total`, computed on the server. */
    sharePct?: DashboardValue;
    tone?: DashboardPanelTone;
    href?: string;
  }>;
}

/** A composition bar. `basis` says whether the total is complete or a row limit. */
export interface StackedBarPanelData<TLabel = string> {
  kind: "stacked_bar";
  total: DashboardValue;
  basis: { kind: "complete" } | { kind: "latest_rows"; limit: number };
  segments: Array<{ id: string; label: TLabel; value: DashboardValue; tone: DashboardPanelTone }>;
}

export type SharedPanelData<TLabel = string> =
  | TrendPanelData<TLabel>
  | RingPanelData<TLabel>
  | RankedRowsPanelData<TLabel>
  | StackedBarPanelData<TLabel>;
