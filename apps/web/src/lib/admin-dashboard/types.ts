/**
 * Customer-admin dashboard view model (redesign SPEC §3/§8).
 *
 * PURE data, built server-side by the registry from role-authorized source
 * reads. Components are projections: if a figure isn't in the view model it
 * doesn't render, and no component re-derives a number from raw arrays.
 *
 * All human-facing copy travels as next-intl KEYS (+ ICU params) — never
 * pre-rendered English — because every customer string must localize
 * (ground rule 15). Values that are already data (names, counts formatted
 * per-locale at render time) travel as data.
 *
 * The read-state vocabulary, severity ordering, periods and envelope shapes
 * are the SHARED contract in @aivo/admin-contracts — one meaning across
 * both admin surfaces, no drift.
 */
import type {
  AcademicPeriod,
  AdminAttentionSeverity,
  AdminPageHealth,
  AdminReadState,
  AdminSnapshotView,
  AdminSourceResult,
  CustomerAdminRole,
  PeriodResolution,
} from "@aivo/admin-contracts";
import type { MetricFormat, OrgKind } from "@aivo/admin-contracts";

export type {
  AcademicPeriod,
  AdminAttentionSeverity,
  AdminPageHealth,
  AdminReadState,
  AdminSnapshotView,
  AdminSourceResult,
  CustomerAdminRole,
  OrgKind,
};

/** A localizable line: next-intl key + ICU params. */
export interface IntlText {
  key: string;
  params?: Record<string, string | number>;
}

/**
 * A raw number plus its metric definition (UX pack A-2 / UX-07). Travels
 * beside a pre-formatted `value`/`text` so the component can format it in
 * the viewer's ACTIVE locale with the shared `formatMetric` — the
 * pre-formatted string is the deterministic en-US fallback, not the
 * customer presentation.
 */
export interface MetricValue {
  value: number;
  format: MetricFormat;
}

/** The verified scope a dashboard is built for. Derived from the session, never the request. */
export interface CustomerAdminScope {
  kind: "organization" | "school" | "caseload";
  /** The customer ORGANIZATION (tenants.id) — never a school id. */
  tenantId: string;
  /**
   * The selected CAMPUS (schools.id) for school-scoped roles, resolved from
   * the session's verified school claims — or the legacy tenant alias when
   * `schoolIdSource === "legacy_tenant_alias"` (single-school deployments
   * whose sessions predate school claims; services map the alias through
   * `school_tenant_aliases`). Never assumed equal to `tenantId`. Absent
   * when campus resolution failed closed (campusDenial set on the
   * resolution) — source gating then yields nothing.
   */
  schoolId?: string;
  /** Durable in-tenant assignment set from the verified session claims. */
  availableSchoolIds?: readonly string[];
  /** How `schoolId` was chosen (selected / primary / sole / legacy alias). */
  schoolIdSource?: import("@aivo/admin-contracts").SchoolIdSource | null;
  /** Organization terminology family; defaults to "district" until the org read resolves. */
  orgKind: OrgKind;
  /** Real display name of the org/school when the summary source resolved. */
  displayName: string | null;
}

// ---------------------------------------------------------------------------
// Widgets
// ---------------------------------------------------------------------------

export interface KpiView {
  /** Existing review windows, never derived from the combined display value. */
  reviewWindows?: {
    overdue: number;
    due30: number;
    reviewMethod: "districtIep.canonical" | "districtIep" | "schoolIep";
  };
  id: string;
  label: IntlText;
  /**
   * Pre-formatted display value. NULL exactly when the state makes a number
   * dishonest (unavailable / permission_limited / not_configured / empty
   * without a countable zero) — the card renders its state word instead.
   */
  value: string | null;
  /** The same figure as a raw number + format; present exactly when `value` is. */
  metric?: MetricValue;
  /** Optional unit line under the value (localized). */
  caption?: IntlText;
  state: AdminReadState;
  /**
   * INTERNAL source identity (logs/telemetry/tests). Never rendered to
   * customers — the components render `sourceCategory` instead (WS-H).
   */
  source: string;
  readAt: string;
  sourceAsOf?: string;
  /** For state=stale: when the served last-known-good value was verified. */
  snapshotAt?: string;
  /** Customer-facing data category (localized) — the ONLY source identity rendered. */
  sourceCategory?: IntlText;
  /** Setup treatment for a genuinely-not-configured capability (WS-D rule 4). */
  setup?: { word: IntlText; cta: IntlText; href: string };
  /** Access copy for permission_limited (no counts, no internal details). */
  accessCaption?: IntlText;
  /** Present on every derived figure (how the number was produced). */
  methodology?: IntlText;
  /** Scope chip: whose data this is. */
  scope: IntlText;
  /** Period chip — only on period-bearing KPIs; snapshot KPIs carry the snapshot label. */
  period: IntlText;
  /** Real drill-down destination; absent = static card with NO link affordance. */
  href?: string;
  /** Set ONLY when a documented threshold is crossed (thresholds.ts). */
  status?: "warn" | "danger";
  /** Signed delta vs a REAL comparison series; absent when no comparison exists. */
  deltaPct?: number;
}

export interface AttentionItemView {
  id: string;
  severity: AdminAttentionSeverity;
  /**
   * "business" (default): a real district obligation derived from readable
   * data. "setup": a one-time configuration task (◇ treatment). Service
   * outages are NEVER attention items — they belong to the data status
   * banner (WS-B).
   */
  kind?: "business" | "setup";
  title: IntlText;
  /** One-line operational impact. */
  impact: IntlText;
  count?: number;
  /** Scope chip (organization / school / caseload / N schools). */
  scope: IntlText;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  /** Age or deadline line (localized, derived from SOURCE timestamps). */
  age?: IntlText;
  /** Valid drill-down destination the current role may open (always present). */
  href: string;
  /** Label for the drill-down (owning console). */
  consoleLabel: IntlText;
}

export type PanelTone = "ok" | "warn" | "danger" | "neutral";

interface PanelBase {
  id: string;
  title: IntlText;
  /** Unit label (localized). */
  unit: IntlText;
  period: IntlText;
  scope: IntlText;
  state: AdminReadState;
  /** INTERNAL source identity — never rendered; see sourceCategory. */
  source: string;
  readAt: string;
  sourceAsOf?: string;
  snapshotAt?: string;
  sourceCategory?: IntlText;
  missingSources?: string[];
  /**
   * One-sentence textual reading of the data. Rendered ONLY when the panel
   * is readable — a failed panel shows its state explanation, never a
   * data-shaped sentence (WS-E rule 1/2).
   */
  insight: IntlText;
  drill?: { href: string; label: IntlText };
  methodology?: IntlText;
  /**
   * How every plotted value formats — axes, totals, legend, insight params
   * and the "View as table" output share this ONE definition, formatted in
   * the viewer's locale (UX pack A-2).
   */
  format: MetricFormat;
  /**
   * Why an unreadable panel carries no data when the BUILDER withheld it
   * (e.g. "invalid_series": the source broke the series contract, so
   * nothing is drawn rather than something plausible and wrong).
   */
  reasonCode?: string;
}

export interface TrendPanelView extends PanelBase {
  kind: "trend";
  /** X labels (ISO day keys — formatted per locale at render). */
  labels: string[];
  series: Array<{
    label: IntlText;
    /** NULL points are unobserved days — rendered as gaps, never zeros. */
    values: Array<number | null>;
  }>;
  /** Observation counts per label (drives gap rendering + table parity). */
  observations?: number[];
}

export interface BarsPanelView extends PanelBase {
  kind: "bars";
  data: Array<{ label: IntlText | { raw: string }; value: number; tone?: PanelTone }>;
}

export interface DonutPanelView extends PanelBase {
  kind: "donut";
  slices: Array<{ label: IntlText | { raw: string }; value: number }>;
  centerLabel: IntlText;
  footnote?: IntlText;
}

export type PanelView = TrendPanelView | BarsPanelView | DonutPanelView;

export interface QueueCellView {
  /** Either raw data text (names, dates) or a localizable key. */
  text?: string;
  textKey?: IntlText;
  /** A numeric cell's raw value + format, for locale-aware rendering. */
  metric?: MetricValue;
  tone?: PanelTone;
  strong?: boolean;
}

export interface QueueRowView {
  id: string;
  /**
   * The record this row names, in the console that owns it — present ONLY
   * when that destination exists and the role may open it. Carries the
   * dashboard's campus (`?school=` for an explicitly selected campus) and
   * return context (`?from=`); the destination re-authorizes the read.
   */
  href?: string;
  /** Named action for the record link (e.g. "Open {name}"), when the row names it. */
  actionLabel?: IntlText;
  cells: QueueCellView[];
}

export interface QueueView {
  title: IntlText;
  columns: IntlText[];
  rows: QueueRowView[];
  /** Index of the cell that names the record — where the record link renders. */
  identityColumn: number;
  /** Total rows in the read — rows above are the top slice ("showing N of M"). */
  totalInRead: number;
  /** True when the underlying aggregation itself was truncated server-side. */
  aggregationPartial?: boolean;
  console: { href: string; label: IntlText };
  state: AdminReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  snapshotAt?: string;
  sourceCategory?: IntlText;
  emptyLabel: IntlText;
}

export interface ActivityRowView {
  id: string;
  /** Raw action code; the component localizes via `admin.activity.<code>` with fallback. */
  action: string;
  fallbackTitle: string;
  subtitle: string | null;
  actorName: string | null;
  at: string;
}

export interface ActivityView {
  rows: ActivityRowView[];
  state: AdminReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  snapshotAt?: string;
  sourceCategory?: IntlText;
  href?: string;
}

export interface SignalRowView {
  id: string;
  label: IntlText;
  /** Null renders the state word, never a number. */
  value: string | null;
  state: AdminReadState;
  href?: string;
}

export interface QuickActionView {
  id: string;
  label: IntlText;
  href: string;
}

export interface InheritedPolicyView {
  id: string;
  label: IntlText;
  /** Inherited value as display text (already resolved server-side). */
  value: IntlText | { raw: string };
  /** Organization display name shown in "Managed by {org}". */
  organizationName: string;
  policyVersion?: string;
  sourceAsOf?: string;
  /** True only when a REAL exception workflow exists (today: none). */
  exceptionRequestable: boolean;
  /** Explanatory destination (district policy console / help page). */
  href: string;
}

// ---------------------------------------------------------------------------
// School serve posture (adult-console follow-up)
// ---------------------------------------------------------------------------

/**
 * A tutor's serve state over the readiness window, derived ONLY from the
 * provenance stamped on lesson sessions. There is no "assumed healthy" value:
 * a tutor with no sessions is `no_recent_sessions`, and sessions that were
 * never stamped are `unstamped` — both are honest unknowns, not readiness.
 */
export type TutorServeState =
  | "no_recent_sessions"
  | "unstamped"
  | "generated"
  | "mixed"
  | "authored"
  | "fallback";

export interface TutorReadinessRowView {
  tutorSlug: string;
  /** Tutor identity from the shared registry (never a fixture). */
  name: string;
  emoji: string;
  subject: string;
  state: TutorServeState;
  statusLabel: IntlText;
  tone: PanelTone;
  /** Sessions seen in the window (stamped + unstamped). */
  sessions: number;
  /** The served serve-mode + source line, or the honest unknown. */
  detail: IntlText;
  /** Counts by the REAL persisted contentSource enum; empty when unstamped. */
  bySource: Array<{ contentSource: string; count: number }>;
  /** Most recent typed fallback reason in the window; null when none. */
  fallbackReason: string | null;
  /** Newest stamped serve; null when the tutor had no sessions. */
  lastServedAt: string | null;
}

export interface TutorReadinessGridView {
  title: IntlText;
  scope: IntlText;
  period: IntlText;
  rows: TutorReadinessRowView[];
  /** Tutors with at least one session in the window. */
  tutorsWithActivity: number;
  state: AdminReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  snapshotAt?: string;
  sourceCategory?: IntlText;
  footnote: IntlText;
  methodology?: IntlText;
}

export type ConsentBucketId = "active" | "pending" | "declined";

export interface ConsentRollupRowView {
  id: ConsentBucketId;
  label: IntlText;
  /** Null when suppressed or unreadable — never a fabricated zero. */
  value: string | null;
  suppressed: boolean;
  tone: PanelTone;
}

export interface ConsentRollupView {
  title: IntlText;
  scope: IntlText;
  period: IntlText;
  rows: ConsentRollupRowView[];
  /** Population the rollup covers (learner brain states read). Null if unreadable. */
  learnersTotal: number | null;
  /**
   * Profiles whose approval status is none of the three buckets. Disclosed so
   * the three rows are never mistaken for the whole population; null when
   * unreadable or withheld by small-cell suppression.
   */
  unclassified: number | null;
  /** Buckets withheld because the population is under the small-cell threshold. */
  suppressedCells: ConsentBucketId[];
  smallCellThreshold: number;
  state: AdminReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  snapshotAt?: string;
  sourceCategory?: IntlText;
  note: IntlText;
  methodology?: IntlText;
}

// ---------------------------------------------------------------------------
// District content certification (read-only)
// ---------------------------------------------------------------------------

export type CertificationFieldId = "modelPolicy" | "promptFamily" | "schema" | "evaluator";

export interface CertificationFieldView {
  id: CertificationFieldId;
  label: IntlText;
  /** The sealed identifier; null renders "not yet certified", never a guess. */
  value: string | null;
}

export interface ContentCertificationView {
  title: IntlText;
  /** What the serve mode is, said plainly. */
  serveModeLabel: IntlText;
  /** Raw env value when it is not a recognized mode (shown verbatim). */
  serveModeRaw: string | null;
  certification: "certified" | "not_certified" | "not_required";
  statusLabel: IntlText;
  fields: CertificationFieldView[];
  sealedAt: string | null;
  /** Why the scorecard is not trusted (localized); null when it is. */
  reasonLabel: IntlText | null;
  /** The auto-rollback guarantee — always shown, it is the standing rule. */
  rollbackNote: IntlText;
  state: AdminReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  snapshotAt?: string;
  sourceCategory?: IntlText;
}

// ---------------------------------------------------------------------------
// The dashboard view model
// ---------------------------------------------------------------------------

/**
 * Customer-safe projection of ONE parent operational incident (WS-B/WS-C).
 * This is everything the data-status banner and its details drawer may
 * say: no failure domains, no request ids, no internal source keys — the
 * support reference is the only correlation token, and it is customer-safe
 * by construction.
 */
export interface IncidentBannerView {
  /**
   * Non-reversible signature of the ongoing condition. Stable while the
   * incident is unchanged (live regions must not re-announce it on every
   * server render); changes when the affected set or category changes.
   */
  signature: string;
  customerCategory: "delayed" | "unavailable";
  /** Distinct dashboard sections affected. */
  affectedCount: number;
  showingStale: boolean;
  fullyUnavailable: boolean;
  retryable: boolean;
  retryAfterMs?: number;
  supportReference?: string;
  /** Newest VERIFIED data timestamp being served stale, when any. */
  lastSuccessfulAt?: string;
  detectedAt: string;
  /** Friendly affected areas for the drawer: category label + status. */
  affectedAreas: Array<{
    category: IntlText;
    status: "stale" | "unavailable";
    lastSuccessfulAt?: string;
  }>;
}

export interface CustomerAdminDashboardViewModel {
  role: CustomerAdminRole;
  scope: CustomerAdminScope;
  period: AcademicPeriod;
  /** True when at least one widget reacts to the period control. */
  periodAware: boolean;
  /**
   * What window the backend ACTUALLY applied (read-back truth for the
   * toolbar). Null when no overview read reported one (e.g. every source
   * failed) — the toolbar then renders no window claim at all.
   */
  periodResolution: PeriodResolution | null;
  /**
   * INTERNAL diagnostics (telemetry, tests). Components must not render
   * its reporting counts or source names — the customer-facing status is
   * `pageHealth` + `incidents` (WS-I).
   */
  snapshot: AdminSnapshotView;
  /** Customer-facing page condition (Current / Some data delayed / ...). */
  pageHealth: AdminPageHealth;
  /** Parent operational incidents — one banner each, biggest first. */
  incidents: IncidentBannerView[];
  /** Newest verified stale timestamp across all sources (health line). */
  lastVerifiedAt: string | null;
  /**
   * Drawer-only section census (sections, not internal sources): setup and
   * access items are excluded from both sides. Never the primary status.
   */
  sectionCensus: { reporting: number; countable: number };
  /** True when the independent IEP figure is current while an incident runs. */
  independentIepCurrent: boolean;
  attention: AttentionItemView[];
  allClear: boolean;
  /** Capped at MAX_PRIMARY_KPIS in the builder — never by CSS. */
  kpis: KpiView[];
  panels: PanelView[];
  queue: QueueView | null;
  activity: ActivityView | null;
  signals: SignalRowView[];
  quickActions: QuickActionView[];
  readOnly: boolean;
  inheritedPolicies: InheritedPolicyView[];
  /**
   * District-only: the compliance evidence detail behind the methodology
   * drawer (SPEC §12). Null for school/SPED compositions and when the
   * compliance source was not readable.
   */
  complianceDetail: import("@/lib/api").DistrictOverview["compliance"] | null;
}
