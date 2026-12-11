import type { MetricFormat } from "@aivo/admin-contracts";
import type { PlatformRole } from "@/lib/rbac/roles";
import type {
  AiCostRow, AuditRow, BillingRow, ContentItemRow, CouponAnalytics, CurriculumMappingRow,
  EmailOutboxSummary, ImpersonationRow, JobRow, LearnerRow, OverviewReadState, OverviewSourceResult,
  PadWaitlistView, PilotStatusRow, PlatformHealthRow, PlatformMetrics, SeatsRead,
  SecurityIncidentRow, SupportTicketRow, TenantRow, UsageTrends,
} from "@/lib/platform-api/types";

/**
 * Dashboard view-model contract (command-center spec, Phases 3–4).
 *
 * Everything here is PURE data — built server-side by the registry from
 * per-source `OverviewSourceResult`s, rendered by the presentation components,
 * and unit-tested without any network. No component ever re-derives a number:
 * if it isn't in the view model, it doesn't render.
 */

export type Period = "24h" | "7d" | "30d" | "90d";
export const PERIODS: readonly Period[] = ["24h", "7d", "30d", "90d"] as const;
export const DEFAULT_PERIOD: Period = "30d";
export const PERIOD_DAYS: Record<Period, number> = { "24h": 1, "7d": 7, "30d": 30, "90d": 90 };

/** Validate an untrusted `?period=` — anything else falls back to the default. */
export function parsePeriod(raw: string | undefined | null): Period {
  return (PERIODS as readonly string[]).includes(raw ?? "") ? (raw as Period) : DEFAULT_PERIOD;
}

/** Attention severity — sorted critical → high → medium → info. */
export type AttentionSeverity = "critical" | "high" | "medium" | "info";
export const SEVERITY_RANK: Record<AttentionSeverity, number> = { critical: 0, high: 1, medium: 2, info: 3 };

export interface AttentionItem {
  id: string;
  severity: AttentionSeverity;
  title: string;
  /** One-line operational impact. */
  detail: string;
  count?: number;
  /** Owning console/team chip, e.g. "Jobs". */
  consoleLabel: string;
  source: string;
  /** Age derived from SOURCE timestamps (never render time); absent when the source carries none. */
  age?: string;
  /** Destination the current role may open. */
  href: string;
}

/** Sources whose read failed, surfaced as attention + snapshot degradation. */
export interface UnreadableSource {
  source: string;
  state: OverviewReadState;
  reasonCode?: string;
  retryable?: boolean;
}

export interface KpiView {
  id: string;
  label: string;
  /** Formatted value; null exactly when state makes a number dishonest. */
  value: string | null;
  caption?: string;
  /** "Current snapshot" | "Last 24h" | "Last 30d" … always accurate. */
  periodLabel: string;
  state: OverviewReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  /** Present on every derived figure. */
  methodology?: string;
  /** Valid deep link, or absent — an unlinked KPI renders with no affordance. */
  href?: string;
  /** Semantic emphasis ONLY when a configured threshold is crossed. */
  status?: "warn" | "danger";
  /** Period-over-period delta — only when a real comparison series exists. */
  deltaPct?: number;
}

export type PanelTone = "ok" | "warn" | "danger" | "neutral";

export interface PanelBase {
  id: string;
  title: string;
  /** Unit of the plotted values (e.g. "learners/day", "USD", "accounts"). */
  unit: string;
  periodLabel: string;
  state: OverviewReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  /** One-sentence textual reading of the data. */
  insight: string;
  drill?: { href: string; label: string };
  methodology?: string;
  /**
   * How every plotted value formats — axes, totals, legend, insight and the
   * "View as table" output all use this ONE definition (UX pack A-2). The
   * control plane formats in PLATFORM_FORMAT_LOCALE.
   */
  format: MetricFormat;
  /**
   * Why an unreadable panel has no data, when the builder itself withheld it
   * (e.g. "invalid_series": the source broke the series contract, so nothing
   * is drawn rather than something plausible and wrong).
   */
  reasonCode?: string;
}

export interface TrendPanel extends PanelBase {
  kind: "trend";
  labels: string[];
  series: { label: string; values: number[] }[];
}

export interface BarsPanel extends PanelBase {
  kind: "bars";
  data: { label: string; value: number; tone?: PanelTone }[];
}

export interface DonutPanel extends PanelBase {
  kind: "donut";
  slices: { label: string; value: number }[];
  centerLabel: string;
  footnote?: string;
}

export type PanelView = TrendPanel | BarsPanel | DonutPanel;

export interface QueueCell {
  text: string;
  tone?: "ok" | "warn" | "danger" | "neutral";
  strong?: boolean;
}

/**
 * A row's link to the record it names (UX pack A-1). Present ONLY when the
 * owning console can open that record by id for this role; the console and
 * its backend re-authorize the read. `label` is the named action ("Open
 * case") — rendered on the identifying cell, never as a whole-row click.
 */
export interface QueueRecordLink {
  href: string;
  label: string;
}

export interface QueueRow {
  id: string;
  cells: QueueCell[];
  record?: QueueRecordLink;
}

export interface QueueView {
  title: string;
  columns: string[];
  rows: QueueRow[];
  /** Index of the cell that names the record — where `record` links render. */
  identityColumn: number;
  /** Total rows in the read (rows above are the top slice). */
  totalInRead: number;
  console: { href: string; label: string };
  state: OverviewReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  emptyLabel: string;
}

export interface ActivityView {
  rows: { id: string; action: string; actor: string; outcome: "success" | "failure"; at: string }[];
  state: OverviewReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  /** /platform/audit when the role holds the audit console. */
  href?: string;
}

export interface SignalRow {
  label: string;
  value: string;
  href?: string;
}

export type SnapshotState = "live" | "partial" | "stale" | "unavailable";

export interface SnapshotView {
  state: SnapshotState;
  /** Sources that reported (ok/empty/partial/estimated). */
  reporting: number;
  total: number;
  /** Human names of sources that could not be read. */
  missing: string[];
  readAt: string;
}

export interface QuickAction {
  label: string;
  href: string;
}

export interface DashboardViewModel {
  role: PlatformRole;
  /** True when at least one widget reacts to the period control. */
  periodAware: boolean;
  period: Period;
  snapshot: SnapshotView;
  attention: AttentionItem[];
  allClear: boolean;
  kpis: KpiView[];
  panels: PanelView[];
  queue: QueueView | null;
  activity: ActivityView | null;
  signals: SignalRow[];
  quickActions: QuickAction[];
  /** True when the role manages nothing this dashboard links to. */
  readOnly: boolean;
}

/**
 * The per-role source bag. A key is absent when the role may not see the
 * owning console — builders treat absence as "module does not exist", which is
 * different from a present-but-unavailable read.
 */
export type DashboardAccount = Omit<BillingRow, "status"> & {
  status: BillingRow["status"] | "trialing" | "unknown";
  id?: string;
  currency?: string | null;
};

export interface SourceBag {
  metrics?: OverviewSourceResult<PlatformMetrics>;
  trends?: OverviewSourceResult<UsageTrends>;
  health?: OverviewSourceResult<PlatformHealthRow[]>;
  tenants?: OverviewSourceResult<TenantRow[]>;
  seats?: OverviewSourceResult<SeatsRead>;
  emails?: OverviewSourceResult<EmailOutboxSummary>;
  billing?: OverviewSourceResult<DashboardAccount[]>;
  jobs?: OverviewSourceResult<JobRow[]>;
  security?: OverviewSourceResult<SecurityIncidentRow[]>;
  learners?: OverviewSourceResult<LearnerRow[]>;
  pilots?: OverviewSourceResult<PilotStatusRow[]>;
  audit?: OverviewSourceResult<AuditRow[]>;
  support?: OverviewSourceResult<SupportTicketRow[]>;
  content?: OverviewSourceResult<ContentItemRow[]>;
  aiCosts?: OverviewSourceResult<AiCostRow[]>;
  couponAnalytics?: OverviewSourceResult<CouponAnalytics>;
  padWaitlist?: OverviewSourceResult<PadWaitlistView>;
  curriculum?: OverviewSourceResult<CurriculumMappingRow[]>;
  impersonations?: OverviewSourceResult<ImpersonationRow[]>;
}

export type SourceKey = keyof SourceBag;
