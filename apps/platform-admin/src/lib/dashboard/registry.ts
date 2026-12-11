import {
  INVALID_SERIES_REASON,
  METRIC_FORMATS,
  isSafeRecordId,
  recordHref,
  summarizeSeatUtilization,
  withParams,
  validateCategoryData,
  validateTrendSeries,
} from "@aivo/admin-contracts";
import { hasPermission } from "@aivo/security/permissions";
import {
  canManage, canSee, NAV_PERMISSION, navManagePermission, type PlatformRole,
} from "@/lib/rbac/roles";
import { emailStatusTotal, type EmailEventRow, type OverviewSourceResult } from "@/lib/platform-api/types";
import {
  SEVERITY_RANK, type AttentionItem, type AttentionSeverity, type DashboardViewModel, type KpiView,
  type BarsPanel, type PanelView, type Period, type QueueRecordLink, type QueueView, type QuickAction, type SignalRow,
  type SourceBag, type SourceKey, type TrendPanel, PERIOD_DAYS,
} from "./types";
import { THRESHOLDS, daysUntil } from "./thresholds";
import { ageBetween, fmtInt, fmtMoney, fmtMoneyCents, isReadable, pctOf, snapshotOf, utcTime, worstState } from "./provenance";

/**
 * Role-aware dashboard registry (command-center spec, Phase 3).
 *
 * One composition system, nine role dashboards. The registry answers, per
 * role: which SOURCES may be read (each mapped to its owning console navKey
 * and dropped — never fetched — when `canSee` says no), and how the fetched
 * bag assembles into the view model (KPIs ≤6, 2–3 panels, work queue,
 * activity, signals, quick actions).
 *
 * Authorization doctrine: this file NEVER widens access. `ROLE_SOURCES` is
 * intent; `sourcesForRole` filters it through the same `canSee` the nav and
 * route gates use. Where the design brief wanted a widget whose owning
 * console a role cannot see (e.g. DevOps × email outbox, Marketing × Pad
 * waitlist), the widget is absent for that role — RBAC wins over the brief.
 */

/** Which console "owns" each source — the visibility gate for fetching it. */
export const SOURCE_NAV: Record<SourceKey, string> = {
  metrics: "overview",
  trends: "overview",
  health: "system-health",
  tenants: "tenants",
  seats: "seats",
  emails: "emails",
  billing: "billing",
  jobs: "jobs",
  security: "security",
  learners: "learners",
  pilots: "pilots",
  audit: "audit",
  support: "support",
  content: "content",
  aiCosts: "ai-governance",
  couponAnalytics: "coupons",
  padWaitlist: "padwaitlist",
  curriculum: "curriculum-mappings",
  impersonations: "impersonation",
};

/** Sources each role's dashboard WANTS (before the canSee filter). */
export const ROLE_SOURCES: Record<PlatformRole, SourceKey[]> = {
  super: ["metrics", "trends", "health", "seats", "emails", "billing", "jobs", "security", "pilots", "aiCosts", "audit", "curriculum"],
  devops: ["metrics", "trends", "health", "jobs", "emails", "aiCosts", "audit"],
  engineering: ["metrics", "trends", "health", "jobs", "emails", "aiCosts", "audit"],
  finance: ["billing", "seats", "pilots", "couponAnalytics", "padWaitlist"],
  sales: ["tenants", "pilots", "seats", "trends"],
  marketing: ["emails", "padWaitlist", "content", "curriculum"],
  security: ["security", "impersonations", "audit", "aiCosts", "learners"],
  support: ["support", "learners", "impersonations", "tenants"],
  care: ["support", "learners", "tenants"],
};

/** The sources actually fetched: role intent ∩ console visibility ∩ effective permissions. */
export function sourcesForRole(role: PlatformRole, permissions?: readonly string[]): SourceKey[] {
  return ROLE_SOURCES[role].filter((key) => {
    const navKey = SOURCE_NAV[key];
    if (!canSee(role, navKey)) return false;
    if (!permissions) return true;
    const perm = NAV_PERMISSION[navKey];
    return perm ? hasPermission(permissions, perm) : true;
  });
}

/** Roles whose dashboard reacts to the period control (trend widgets). */
export function isPeriodAware(role: PlatformRole, permissions?: readonly string[]): boolean {
  return sourcesForRole(role, permissions).includes("trends");
}

export type RegistryTranslator = (key: string, values?: Record<string, string | number>) => string;

const MESSAGE_PREFIX = "\u001edashboard:";

function message(key: string, values?: Record<string, string | number>): string {
  return MESSAGE_PREFIX + JSON.stringify([key, values]);
}

export function localizeDashboard<T extends DashboardViewModel>(vm: T, t: RegistryTranslator): T {
  function localize(value: unknown): unknown {
    if (typeof value === "string" && value.startsWith(MESSAGE_PREFIX)) {
      const [key, values] = JSON.parse(value.slice(MESSAGE_PREFIX.length)) as [string, Record<string, string | number> | null];
      return t(key, values ? Object.fromEntries(Object.entries(values).map(([name, argument]) => [name, typeof argument === "number" ? argument : String(localize(argument))])) : undefined);
    }
    if (Array.isArray(value)) return value.map(localize);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, localize(child)]));
    }
    return value;
  }
  const localized = localize(vm) as T;
  return { ...localized, attention: sortAttention(localized.attention) };
}

const SNAPSHOT = message("copy.currentSnapshot");

export interface BuildInput {
  command?: boolean;
  role: PlatformRole;
  permissions?: readonly string[];
  operator: { email: string; operatorId: string };
  period: Period;
  bag: SourceBag;
  /** The orchestrator's read timestamp (one clock for the whole request). */
  readAt: string;
}

/* ── shared helpers ────────────────────────────────────────────────────────── */

type AnyResult = OverviewSourceResult<unknown>;

function provenance(r: AnyResult) {
  return { source: r.source, readAt: r.readAt, ...(r.sourceAsOf ? { sourceAsOf: r.sourceAsOf } : {}) };
}

/** A counted KPI from a list source: value only when the read is countable. */
function countKpi(
  r: OverviewSourceResult<unknown[]> | undefined,
  view: Omit<KpiView, "value" | "state" | "source" | "readAt" | "sourceAsOf" | "periodLabel"> & { periodLabel?: string },
  count: (rows: never[]) => number,
): KpiView | null {
  if (!r) return null;
  const countable = isReadable(r.state) && r.data != null;
  const n = countable ? count(r.data as never[]) : null;
  return {
    ...view,
    periodLabel: view.periodLabel ?? SNAPSHOT,
    value: n == null ? null : fmtInt(n),
    state: r.state,
    ...provenance(r),
  };
}

function pushUnreadableAttention(
  items: AttentionItem[],
  key: SourceKey,
  r: AnyResult | undefined,
  opts: { consoleLabel: string; href: string; critical?: boolean },
): void {
  if (!r || isReadable(r.state) || r.state === "permission_limited") return;
  const why =
    r.state === "not_configured"
      ? message("copy.notConfiguredInThisEnvironment")
      : message("copy.responseMissing", { reason: r.reasonCode ?? message("copy.unknownReason") });
  items.push({
    id: `unreadable-${key}`,
    severity: opts.critical ? "high" : "medium",
    title: message("attention.unreadable", { source: r.source }),
    detail: message("copy.unreadableDetail", { reason: why }),
    consoleLabel: opts.consoleLabel,
    source: r.source,
    href: opts.href,
  });
}

function sortAttention(items: AttentionItem[]): AttentionItem[] {
  return [...items].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      (b.count ?? 0) - (a.count ?? 0) ||
      a.title.localeCompare(b.title),
  );
}

const sev = (critical: boolean, high: AttentionSeverity = "high"): AttentionSeverity => (critical ? "critical" : high);

/**
 * Where "back" returns to from a record opened off this dashboard: the
 * overview at the SAME period (UX pack A-1 — the operator must not have to
 * reconstruct their investigation). Consoles validate it with
 * safeReturnPath before honoring it.
 */
export function overviewReturnPath(period: Period): string {
  return `/platform?period=${period}`;
}

/**
 * Series contract at the builder boundary (UX pack A-2). A trend whose
 * source guarantees a dense daily window (usage-trends, the coupon ledger)
 * must arrive dense, aligned and finite; anything else is withheld as an
 * unreadable panel with a reason — never drawn as a plausible wrong line.
 */
function withTrendContract(panel: TrendPanel, dayKeys: string[]): TrendPanel {
  if (!isReadable(panel.state)) return panel;
  const check = validateTrendSeries(
    { labels: dayKeys, series: panel.series },
    { dayKeys: "iso", contiguousDays: true, allowGaps: false },
  );
  if (check.ok) return panel;
  return {
    ...panel,
    state: "unavailable",
    reasonCode: INVALID_SERIES_REASON,
    insight: message("copy.malformedSeries"),
    labels: [],
    series: panel.series.map((s) => ({ ...s, values: [] })),
  };
}

/** Category contract: every plotted value finite and non-negative. */
function withBarsContract(panel: BarsPanel): BarsPanel {
  if (!isReadable(panel.state)) return panel;
  const blocking = validateCategoryData(panel.data.map((d) => ({ label: d.label || "—", value: d.value }))).issues.filter(
    (i) => i.code === "non_finite" || i.code === "negative_value",
  );
  if (blocking.length === 0) return panel;
  return {
    ...panel,
    state: "unavailable",
    reasonCode: INVALID_SERIES_REASON,
    insight: message("copy.malformedValues"),
    data: [],
  };
}

/* ── module builders (each returns null when its source is absent) ─────────── */

function healthAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.health;
  if (!r) return;
  pushUnreadableAttention(items, "health", r, { consoleLabel: message("copy.systemHealth"), href: "/platform/system-health", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const down = r.data.filter((h) => h.status === "down");
  const degraded = r.data.filter((h) => h.status === "degraded");
  if (down.length > 0) {
    items.push({
      id: "services-down", severity: "critical", title: message("attention.servicesDown"), count: down.length,
      detail: message("copy.servicesNotResponding", { names: `${down.map((d) => d.service).slice(0, 3).join(", ")}${down.length > 3 ? "…" : ""}` }),
      consoleLabel: message("copy.systemHealth"), source: r.source, href: "/platform/system-health",
    });
  }
  if (degraded.length > 0) {
    items.push({
      id: "services-degraded", severity: "high", title: message("attention.servicesDegraded"), count: degraded.length,
      detail: message("copy.servicesDegraded", { names: `${degraded.map((d) => d.service).slice(0, 3).join(", ")}${degraded.length > 3 ? "…" : ""}` }),
      consoleLabel: message("copy.systemHealth"), source: r.source, href: "/platform/system-health",
    });
  }
}

function securityAttention(items: AttentionItem[], bag: SourceBag, readAt: string): void {
  const r = bag.security;
  if (!r) return;
  pushUnreadableAttention(items, "security", r, { consoleLabel: message("copy.security"), href: "/platform/security", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const open = r.data.filter((i) => i.status !== "resolved");
  const critical = open.filter((i) => i.severity === "critical");
  const high = open.filter((i) => i.severity === "high");
  if (critical.length > 0) {
    const oldest = critical.reduce((a, b) => (a.openedAt < b.openedAt ? a : b));
    items.push({
      id: "incidents-critical", severity: "critical", title: message("attention.incidentsCritical"), count: critical.length,
      detail: critical[0].title, consoleLabel: message("copy.security"), source: r.source,
      age: ageBetween(oldest.openedAt, readAt), href: "/platform/security?tab=Open",
    });
  }
  if (high.length > 0) {
    items.push({
      id: "incidents-high", severity: "high", title: message("attention.incidentsHigh"), count: high.length,
      detail: high[0].title, consoleLabel: message("copy.security"), source: r.source, href: "/platform/security?tab=Open",
    });
  }
}

function jobsAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.jobs;
  if (!r) return;
  pushUnreadableAttention(items, "jobs", r, { consoleLabel: message("copy.jobs"), href: "/platform/jobs", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const failed = r.data.filter((j) => j.status === "failed");
  if (failed.length > 0) {
    items.push({
      id: "jobs-failed", severity: "high", title: message("attention.jobsFailed"), count: failed.length,
      detail: message("copy.jobsNeedRerun", { names: `${failed.map((j) => j.name).slice(0, 3).join(", ")}${failed.length > 3 ? "…" : ""}` }),
      consoleLabel: message("copy.jobs"), source: r.source, href: "/platform/jobs?tab=Failed",
    });
  }
}

function emailAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.emails;
  if (!r) return;
  pushUnreadableAttention(items, "emails", r, { consoleLabel: message("panel.emailMix"), href: "/platform/emails", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const failed = emailStatusTotal(r.data, FAILED_EMAIL);
  if (failed > 0) {
    items.push({
      id: "emails-failed",
      severity: failed >= THRESHOLDS.emailFailureHighCount ? "high" : "medium",
      title: message("attention.emailsFailed"), count: failed,
      detail: message("copy.deliveryFailureHint"),
      consoleLabel: message("panel.emailMix"), source: r.source, href: "/platform/emails?tab=Failed",
    });
  }
}

/** Sum that is unknown (null) when any addend is unknown. */
function sumKnown(values: Array<number | null>): number | null {
  let total = 0;
  for (const v of values) {
    if (v == null || !Number.isFinite(v)) return null;
    total += v;
  }
  return total;
}

function billingAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.billing;
  if (!r) return;
  pushUnreadableAttention(items, "billing", r, { consoleLabel: message("copy.billing"), href: "/platform/billing", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const pastDue = r.data.filter((b) => b.status === "past_due");
  if (pastDue.length > 0) {
    const exposure = pastDue.some((b) => "currency" in b) ? null : sumKnown(pastDue.map((b) => b.mrr));
    items.push({
      id: "billing-past-due", severity: "high", title: message("attention.billingPastDue"), count: pastDue.length,
      detail: exposure == null
        ? message("copy.pastDueRevenueUnknown", { count: pastDue.length })
        : message("copy.mrrAtRisk", { amount: fmtMoney(exposure), count: pastDue.length }),
      consoleLabel: message("copy.billing"), source: r.source, href: "/platform/billing?tab=Past%20due",
    });
  }
}

function seatsAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.seats;
  if (!r) return;
  pushUnreadableAttention(items, "seats", r, { consoleLabel: message("copy.seats"), href: "/platform/seats", critical: false });
  if (!isReadable(r.state) || !r.data) return;
  const over = r.data.rows.filter((s) => s.status === "over");
  const overCount = r.data.totals?.overCap ?? over.length;
  if (overCount > 0) {
    items.push({
      id: "seats-over", severity: "high", title: message("attention.seatsOver"), count: overCount,
      // Totals cover every tenant; names only exist for the bounded row page.
      detail: over.length === 0
        ? message("copy.seatsOverCapCount", { count: overCount })
        : message("copy.seatsOverCap", { names: `${over.map((s) => s.name).slice(0, 3).join(", ")}${overCount > Math.min(3, over.length) ? "…" : ""}` }),
      consoleLabel: message("copy.seats"), source: r.source, href: "/platform/seats?tab=Over%20capacity",
    });
  }
}

function pilotAttention(items: AttentionItem[], bag: SourceBag, readAt: string, horizonDays: number): void {
  const r = bag.pilots;
  if (!r) return;
  pushUnreadableAttention(items, "pilots", r, { consoleLabel: message("copy.pilots"), href: "/platform/pilots", critical: false });
  if (!isReadable(r.state) || !r.data) return;
  const now = new Date(readAt);
  const expiring = r.data.filter((p) => {
    if (p.status !== "active") return false;
    const d = daysUntil(p.expiresAt, now);
    return d != null && d >= 0 && d <= horizonDays;
  });
  if (expiring.length > 0) {
    items.push({
      id: "pilots-expiring", severity: "medium", title: message("attention.pilotsExpiring", { days: horizonDays }), count: expiring.length,
      detail: `${expiring.map((p) => p.districtName ?? p.tenantId).slice(0, 3).join(", ")}${expiring.length > 3 ? "…" : ""}.`,
      consoleLabel: message("copy.pilots"), source: r.source, href: "/platform/pilots?tab=Active",
    });
  }
}

const FAILED_EMAIL: EmailEventRow["status"][] = ["failed", "dead_letter", "bounced", "complained"];
const PENDING_EMAIL: EmailEventRow["status"][] = ["pending", "sending"];

/* ── per-source KPI/panel/queue builders (shared across roles) ─────────────── */

function servicesKpi(bag: SourceBag): KpiView | null {
  const r = bag.health;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const ok = readable ? r.data!.filter((h) => h.status === "ok").length : null;
  const total = readable ? r.data!.length : null;
  const anyDown = readable && r.data!.some((h) => h.status === "down");
  const anyDegraded = readable && r.data!.some((h) => h.status === "degraded");
  return {
    id: "services-healthy", label: message("copy.servicesHealthy"),
    value: readable ? `${ok}/${total}` : null,
    caption: readable && total === 0 ? message("copy.noProbesReported") : undefined,
    periodLabel: SNAPSHOT, state: r.state, ...provenance(r),
    href: "/platform/system-health",
    status: anyDown ? "danger" : anyDegraded ? "warn" : undefined,
  };
}

function seatUtilKpi(bag: SourceBag): KpiView | null {
  const r = bag.seats;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  let value: string | null = null;
  let caption: string | undefined;
  let status: KpiView["status"];
  if (readable) {
    // Whole-population matched finite-cap aggregate (PD-A09): uncapped and
    // zero-cap tenants never enter the numerator or the denominator.
    const summary = r.data!.totals ?? (r.data!.truncated ? null : summarizeSeatUtilization(r.data!.rows));
    const util = summary?.utilizationPct ?? null;
    if (summary && util != null) {
      value = `${util}%`;
      const excluded = summary.uncapped.tenants + summary.zeroCap.tenants;
      const counts = { used: fmtInt(summary.capped.used), capacity: fmtInt(summary.capped.capacity) };
      caption = excluded > 0
        ? message("copy.seatsUsedCapacityExcluding", { ...counts, count: excluded })
        : message("copy.seatsUsedCapacity", counts);
      status = summary.overCap > 0 ? "danger" : util >= THRESHOLDS.seatUtilizationWarnPct ? "warn" : undefined;
    } else {
      caption = !summary ? message("copy.capacityNotReported") : summary.tenants === 0 ? message("copy.noSeatRowsReported") : message("copy.capacityNotReported");
    }
  }
  return {
    id: "seat-utilization", label: message("copy.seatUtilization"), value, caption,
    periodLabel: SNAPSHOT,
    state: readable && value == null ? "unavailable" : r.state,
    ...provenance(r), href: "/platform/seats",
    methodology: message("copy.seatUtilizationHint"),
    status,
  };
}

function mrrKpi(bag: SourceBag): KpiView | null {
  const r = bag.billing;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  // An account without a reported amount makes the sum unknowable — it is
  // never silently counted as $0 (PD-02).
  const total = readable && !r.data!.some((b) => "currency" in b) ? sumKnown(r.data!.map((b) => b.mrr)) : null;
  const unreported = readable ? r.data!.filter((b) => b.mrr == null).length : 0;
  return {
    id: "mrr", label: message("copy.mrr"),
    value: total == null ? null : fmtMoney(total),
    caption: readable
      ? unreported > 0
        ? message("copy.mrrNotReported", { count: unreported })
        : message("copy.billingAccountCount", { count: r.data!.length })
      : undefined,
    periodLabel: SNAPSHOT, state: readable && total == null ? "unavailable" : r.state, ...provenance(r), href: "/platform/billing",
    methodology: message("copy.mrrBasis"),
  };
}

function growthPanel(bag: SourceBag, period: Period): PanelView | null {
  const r = bag.trends;
  if (!r) return null;
  const days = PERIOD_DAYS[period];
  const readable = isReadable(r.state) && r.data != null;
  const points = readable ? r.data!.points : [];
  const newLearners = points.reduce((s, p) => s + p.newLearners, 0);
  const newUsers = points.reduce((s, p) => s + p.newUsers, 0);
  return withTrendContract({
    kind: "trend", id: "growth", title: message("panel.growth"),
    unit: message("copy.signupsday"), periodLabel: message("copy.period", { days }),
    format: METRIC_FORMATS.count,
    state: r.state, ...provenance(r),
    insight: readable
      ? message("copy.growthWindow", { learners: newLearners, users: newUsers })
      : message("copy.growthUnavailable"),
    drill: { href: "/platform/learners", label: message("copy.openLearners") },
    labels: points.map((p) => p.day.slice(5)),
    series: [
      { label: message("copy.newLearners"), values: points.map((p) => p.newLearners) },
      { label: message("copy.newUsers"), values: points.map((p) => p.newUsers) },
    ],
  }, points.map((p) => p.day));
}

function revenueMixPanel(bag: SourceBag): PanelView | null {
  const r = bag.billing;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const current = readable ? r.data!.filter((b) => b.status === "current").length : 0;
  const pastDue = readable ? r.data!.filter((b) => b.status === "past_due").length : 0;
  const canceled = readable ? r.data!.filter((b) => b.status === "canceled").length : 0;
  return withBarsContract({
    kind: "bars", id: "revenue-mix", title: message("panel.revenueMix"),
    unit: message("copy.accounts"), periodLabel: SNAPSHOT, format: METRIC_FORMATS.count, state: r.state, ...provenance(r),
    insight: readable
      ? pastDue > 0
        ? message("copy.pastDueCount", { count: pastDue, total: r.data!.length })
        : message("copy.billingCurrent")
      : message("copy.billingAccountsUnreadable"),
    drill: { href: "/platform/billing", label: message("copy.openBilling") },
    data: [
      { label: message("copy.current"), value: current, tone: "ok" },
      { label: message("copy.pastDue"), value: pastDue, tone: pastDue > 0 ? "warn" : "neutral" },
      { label: message("copy.canceled"), value: canceled, tone: "neutral" },
    ],
  });
}

function aiCostPanel(bag: SourceBag): PanelView | null {
  const r = bag.aiCosts;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const top = readable
    ? [...r.data!].sort((a, b) => b.costUsd24h - a.costUsd24h).slice(0, 6)
    : [];
  const flagged = readable ? r.data!.filter((t) => t.warned || t.exceeded).length : 0;
  return withBarsContract({
    kind: "bars", id: "ai-cost-by-tenant", title: message("panel.aiCostByTenant"),
    unit: message("copy.usd24hEstimated"), periodLabel: message("copy.last24h"), format: METRIC_FORMATS.usd,
    state: readable ? "estimated" : r.state,
    ...provenance(r),
    methodology: message("copy.tenantCostBasis"),
    insight: readable
      ? flagged > 0
        ? message("copy.aiBudgetCount", { count: flagged })
        : message("copy.noTenantIsNearItsAIBudget")
      : message("copy.aiCostSourceUnreadable"),
    drill: { href: "/platform/ai-governance", label: message("copy.openAIGovernance") },
    data: top.map((t) => ({
      label: t.tenant,
      value: Math.round(t.costUsd24h),
      tone: t.exceeded ? "danger" : t.warned ? "warn" : "neutral",
    })),
  });
}

function emailMixPanel(bag: SourceBag): PanelView | null {
  const r = bag.emails;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const summary = readable ? r.data! : { total: 0, byStatus: {} };
  const sent = emailStatusTotal(summary, ["sent"]);
  const pending = emailStatusTotal(summary, PENDING_EMAIL);
  const failed = emailStatusTotal(summary, FAILED_EMAIL);
  return {
    kind: "donut", id: "email-mix", title: message("panel.emailMix"),
    unit: message("copy.messages"), periodLabel: message("copy.latestOutboxRead"), format: METRIC_FORMATS.count, state: r.state, ...provenance(r),
    insight: readable
      ? failed > 0
        ? message("copy.failedDeliveryCount", { count: failed })
        : message("copy.outboxHealthy")
      : message("copy.emailOutboxUnreadable"),
    drill: { href: "/platform/emails", label: message("copy.openEmailDelivery") },
    slices: [
      { label: message("copy.sent"), value: sent },
      { label: message("copy.pending"), value: pending },
      { label: message("copy.failed"), value: failed },
    ].filter((s) => s.value > 0),
    centerLabel: message("copy.messages"),
  };
}

function seatsPanel(bag: SourceBag): PanelView | null {
  const r = bag.seats;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const top = readable
    ? [...r.data!.rows]
        .filter((s) => s.utilizationPct != null)
        .sort((a, b) => (b.utilizationPct ?? 0) - (a.utilizationPct ?? 0))
        .slice(0, 6)
    : [];
  return withBarsContract({
    kind: "bars", id: "seat-util-by-tenant", title: message("panel.seatUtilizationByTenant"),
    unit: message("copy.OfCap"), periodLabel: SNAPSHOT, format: METRIC_FORMATS.percent, state: r.state, ...provenance(r),
    insight: readable
      ? top.some((s) => s.status === "over")
        ? message("copy.seatCapExceeded")
        : message("copy.noTenantExceedsItsSeatCap")
      : message("copy.seatSourceUnreadable"),
    drill: { href: "/platform/seats", label: message("copy.openSeats") },
    data: top.map((s) => ({
      label: s.name,
      value: Math.round(s.utilizationPct ?? 0),
      tone: s.status === "over" ? "danger" : s.status === "warn" ? "warn" : "ok",
    })),
  });
}

function auditActivity(bag: SourceBag, role: PlatformRole, permissions?: readonly string[]) {
  const r = bag.audit;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const canViewAudit = canSee(role, "audit") && (!permissions || !NAV_PERMISSION.audit || hasPermission(permissions, NAV_PERMISSION.audit));
  return {
    rows: readable
      ? r.data!.slice(0, 6).map((a) => ({
          id: a.id, action: a.action, actor: a.actor, outcome: a.outcome,
          at: a.occurredAt ? utcTime(a.occurredAt) : "—",
        }))
      : [],
    state: r.state, source: r.source, readAt: r.readAt,
    ...(r.sourceAsOf ? { sourceAsOf: r.sourceAsOf } : {}),
    href: canViewAudit ? "/platform/audit" : undefined,
  };
}

/* ── per-role assemblies ───────────────────────────────────────────────────── */

const TONE_BY_STATUS: Record<string, "ok" | "warn" | "danger" | "neutral"> = {
  ok: "ok", current: "ok", active: "ok", sent: "ok", resolved: "ok", published: "ok",
  running: "warn", warn: "warn", trial: "warn", past_due: "warn", in_review: "warn",
  investigating: "warn", escalated: "warn", pending: "neutral",
  failed: "danger", over: "danger", suspended: "danger", canceled: "danger",
  open: "danger", urgent: "danger", high: "danger", critical: "danger",
};

const cellTone = (s: string) => TONE_BY_STATUS[s] ?? "neutral";

function buildSuper(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  healthAttention(items, bag);
  securityAttention(items, bag, readAt);
  jobsAttention(items, bag);
  emailAttention(items, bag);
  billingAttention(items, bag);
  seatsAttention(items, bag);
  pilotAttention(items, bag, readAt, THRESHOLDS.pilotExpiryWatchDays);
  pushUnreadableAttention(items, "metrics", bag.metrics, { consoleLabel: message("copy.overview"), href: "/platform/system-health", critical: true });
  if (bag.metrics?.state === "partial") {
    items.push({
      id: "metrics-partial", severity: "high", title: message("attention.metricsPartial"),
      count: bag.metrics.missingSources?.length,
      detail: message("copy.partialSources", { sources: (bag.metrics.missingSources ?? []).join(", ") || message("copy.unknownReason") }),
      consoleLabel: message("copy.overview"), source: bag.metrics.source, href: "/platform/system-health",
    });
  }

  const m = bag.metrics;
  const mReadable = m ? isReadable(m.state) && m.data != null : false;
  const md = mReadable ? m!.data! : null;

  const kpis: (KpiView | null)[] = [
    m
      ? {
          id: "learners", label: message("copy.learners"),
          value: md?.learnersTotal == null ? null : fmtInt(md.learnersTotal),
          caption: message("copy.acrossAllOrganizations"),
          periodLabel: SNAPSHOT,
          state: md?.learnersTotal == null ? worstState(m.state, "unavailable") : m.state,
          ...provenance(m), href: "/platform/learners",
        }
      : null,
    m
      ? {
          id: "customer-orgs", label: message("copy.customerOrganizations"),
          value:
            md?.tenantsTotal == null || md.tenantCounts == null
              ? null
              : fmtInt(md.tenantsTotal - md.tenantCounts.family),
          caption:
            md?.tenantCounts == null
              ? message("copy.tenanttypeSplitUnavailable")
              : message("copy.excludedFamilies", { count: fmtInt(md.tenantCounts.family) }),
          periodLabel: SNAPSHOT,
          state:
            md?.tenantsTotal == null || md?.tenantCounts == null
              ? worstState(m.state, "unavailable")
              : m.state,
          ...provenance(m), href: "/platform/tenants",
          methodology: message("copy.organizationCountBasis"),
        }
      : null,
    input.command ? servicesKpi(bag) : null,
    seatUtilKpi(bag),
    mrrKpi(bag),
    m
      ? {
          id: "ai-spend", label: message("copy.aiSpend"),
          value: md?.aiEstimatedCostUsd24h == null ? null : fmtMoney(md.aiEstimatedCostUsd24h),
          periodLabel: message("copy.last24h"),
          state: md?.aiEstimatedCostUsd24h == null ? worstState(m.state, "unavailable") : "estimated",
          ...provenance(m), href: "/platform/ai-governance",
          methodology: message("copy.modelCostBasis"),
        }
      : null,
    m
      ? {
          id: "lesson-completion", label: message("copy.lessonCompletion"),
          value: (() => {
            const p = pctOf(md?.lessonRunsCompleted ?? null, md?.lessonRunsTotal ?? null);
            return p == null ? null : `${p}%`;
          })(),
          caption: md?.lessonRunsCompleted == null ? undefined : message("copy.completedCount", { count: md.lessonRunsCompleted }),
          periodLabel: SNAPSHOT,
          state:
            pctOf(md?.lessonRunsCompleted ?? null, md?.lessonRunsTotal ?? null) == null
              ? worstState(m.state, "unavailable")
              : m.state,
          ...provenance(m),
          methodology: message("copy.completionRateBasis"),
        }
      : null,
  ];

  return {
    role: input.role, period,
    attention: sortAttention(items), allClear: items.length === 0,
    kpis: kpis.filter((k): k is KpiView => k != null && (!input.command || k.id !== "lesson-completion")).slice(0, 6),
    panels: [growthPanel(bag, period), revenueMixPanel(bag), aiCostPanel(bag)].filter((p): p is PanelView => p != null),
    queue: null, // the attention queue IS super's work queue
    activity: auditActivity(bag, input.role, input.permissions),
    signals: [
      md?.usersTotal != null ? { label: message("copy.users"), value: fmtInt(md.usersTotal) } : null,
      md?.aiModelsActive24h != null ? { label: message("copy.aiModelsActive24h"), value: fmtInt(md.aiModelsActive24h) } : null,
      bag.billing && isReadable(bag.billing.state) && bag.billing.data
        ? { label: message("copy.canceledSubscriptions"), value: fmtInt(bag.billing.data.filter((b) => b.status === "canceled").length), href: "/platform/subscriptions?tab=Canceled" }
        : null,
      bag.curriculum && isReadable(bag.curriculum.state) && bag.curriculum.data
        ? { label: message("copy.curriculumJurisdictions"), value: fmtInt(bag.curriculum.data.length), href: "/platform/curriculum-mappings" }
        : null,
      bag.emails && isReadable(bag.emails.state) && bag.emails.data
        ? { label: message("copy.pendingEmails"), value: fmtInt(emailStatusTotal(bag.emails.data, PENDING_EMAIL)), href: "/platform/emails" }
        : null,
      bag.pilots && isReadable(bag.pilots.state) && bag.pilots.data
        ? { label: message("copy.expiredPilots"), value: fmtInt(bag.pilots.data.filter((p) => p.status === "expired").length), href: "/platform/pilots?tab=Expired" }
        : null,
    ].filter((s): s is SignalRow => s != null),
    quickActions: [{ label: message("copy.provisionOrganization"), href: "/platform/provision" }],
  };
}

function buildOps(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  healthAttention(items, bag);
  jobsAttention(items, bag);
  pushUnreadableAttention(items, "metrics", bag.metrics, { consoleLabel: message("copy.overview"), href: "/platform/system-health", critical: true });
  pushUnreadableAttention(items, "aiCosts", bag.aiCosts, { consoleLabel: message("copy.aiGovernance"), href: "/platform/ai-governance" });

  const m = bag.metrics;
  const md = m && isReadable(m.state) && m.data != null ? m.data : null;

  const kpis: (KpiView | null)[] = [
    servicesKpi(bag),
    countKpi(bag.jobs, {
      id: "jobs-failed", label: message("attention.jobsFailed"), href: "/platform/jobs?tab=Failed",
      caption: message("copy.needARerun"),
    }, (rows: JobRowLike[]) => rows.filter((j) => j.status === "failed").length),
    countKpi(bag.jobs, {
      id: "jobs-running", label: message("copy.runningJobs"), href: "/platform/jobs",
    }, (rows: JobRowLike[]) => rows.filter((j) => j.status === "running").length),
    m
      ? {
          id: "ai-requests", label: message("copy.aiRequests"),
          value: md?.aiRequests24h == null ? null : fmtInt(md.aiRequests24h),
          periodLabel: message("copy.last24h"),
          state: md?.aiRequests24h == null ? worstState(m.state, "unavailable") : m.state,
          ...provenance(m), href: "/platform/ai-governance",
          caption:
            md?.aiRequests24h === 0
              ? message("copy.noRequestsInThisPeriod")
              : md?.aiModelsActive24h != null
                ? message("copy.activeModelCount", { count: md.aiModelsActive24h })
                : undefined,
        }
      : null,
    m
      ? {
          id: "ai-latency", label: message("copy.aiAvgLatency"),
          value: md?.aiAvgLatencyMs24h == null ? null : message("copy.latencyMilliseconds", { count: fmtInt(md.aiAvgLatencyMs24h) }),
          periodLabel: message("copy.last24h"),
          state: md?.aiAvgLatencyMs24h == null ? worstState(m.state, "unavailable") : m.state,
          ...provenance(m), href: "/platform/ai-governance",
          methodology: message("copy.latencyBasis"),
        }
      : null,
  ];

  const jobsQueue = buildJobsQueue(bag);
  const mark = (k: KpiView | null) => k;

  return {
    role: input.role, period,
    attention: sortAttention(items), allClear: items.length === 0,
    kpis: kpis.map(mark).filter((k): k is KpiView => k != null).slice(0, 6),
    panels: [growthPanel(bag, period), aiCostPanel(bag)].filter((p): p is PanelView => p != null),
    queue: jobsQueue,
    activity: auditActivity(bag, input.role, input.permissions),
    signals: [
      md?.aiModelsActive24h != null ? { label: message("copy.aiModelsActive24h"), value: fmtInt(md.aiModelsActive24h) } : null,
      bag.jobs && isReadable(bag.jobs.state) && bag.jobs.data
        ? { label: message("copy.healthyJobs"), value: fmtInt(bag.jobs.data.filter((j) => j.status === "ok").length), href: "/platform/jobs" }
        : null,
      bag.health && isReadable(bag.health.state) && bag.health.data
        ? { label: message("copy.operationalServices"), value: fmtInt(bag.health.data.filter((h) => h.status === "ok").length), href: "/platform/system-health" }
        : null,
    ].filter((s): s is SignalRow => s != null),
    quickActions: [],
  };
}

interface JobRowLike { status: string; name: string; schedule: string; lastRun: string; id: string }

function buildJobsQueue(bag: SourceBag): QueueView | null {
  const r = bag.jobs;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const rows = readable ? [...r.data!].sort((a, b) => (a.status === "failed" ? -1 : 0) - (b.status === "failed" ? -1 : 0)) : [];
  const shown = rows.slice(0, 5);
  return {
    title: message("queue.jobQueue"),
    columns: [message("copy.job"), message("copy.schedule"), message("copy.lastRun"), message("copy.status")],
    // The jobs console has no per-job record view, so rows carry no record
    // link — the console link (filtered to Failed) is the honest destination.
    identityColumn: 0,
    rows: shown.map((j) => ({
      id: j.id,
      cells: [
        { text: j.name, strong: true },
        { text: j.schedule },
        { text: j.lastRun === "—" ? "—" : utcTime(j.lastRun) },
        { text: message(`status.${j.status}`), tone: cellTone(j.status) },
      ],
    })),
    totalInRead: rows.length,
    console: { href: "/platform/jobs?tab=Failed", label: message("copy.openJobsConsole") },
    state: r.state, source: r.source, readAt: r.readAt,
    emptyLabel: message("copy.noJobsReportedInThisRead"),
  };
}

function buildFinance(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  billingAttention(items, bag);
  seatsAttention(items, bag);
  pilotAttention(items, bag, readAt, THRESHOLDS.pilotExpiryWatchDays);
  pushUnreadableAttention(items, "couponAnalytics", bag.couponAnalytics, { consoleLabel: message("copy.coupons"), href: "/platform/coupons" });
  pushUnreadableAttention(items, "padWaitlist", bag.padWaitlist, { consoleLabel: message("copy.padWaitlist"), href: "/platform/pad-waitlist" });
  const ca = bag.couponAnalytics;
  if (ca && isReadable(ca.state) && ca.data) {
    const attempts30 = ca.data.last30Days.reduce((s, d) => s + d.succeeded + d.failed, 0);
    const failed30 = ca.data.last30Days.reduce((s, d) => s + d.failed, 0);
    if (
      attempts30 >= THRESHOLDS.couponFailureMinAttempts &&
      failed30 / Math.max(1, attempts30) >= THRESHOLDS.couponFailureRatioWarn
    ) {
      items.push({
        id: "coupon-failures", severity: "medium", title: message("attention.couponFailures"), count: failed30,
        detail: message("copy.redemptionFailures", { failed: failed30, attempts: attempts30 }),
        consoleLabel: message("copy.coupons"), source: ca.source, href: "/platform/coupons",
      });
    }
  }

  const pilots = bag.pilots;
  const pReadable = pilots ? isReadable(pilots.state) && pilots.data != null : false;
  const active = pReadable ? pilots!.data!.filter((p) => p.status === "active") : [];
  const now = new Date(readAt);
  const expiringSoon = active.filter((p) => {
    const d = daysUntil(p.expiresAt, now);
    return d != null && d >= 0 && d <= THRESHOLDS.pilotExpiryWatchDays;
  }).length;

  const pw = bag.padWaitlist;
  const pwReadable = pw ? isReadable(pw.state) && pw.data != null : false;

  const kpis: (KpiView | null)[] = [
    mrrKpi(bag),
    countKpi(bag.billing, {
      id: "past-due", label: message("queue.pastDueAccounts"), href: "/platform/billing?tab=Past%20due",
    }, (rows: { status: string }[]) => rows.filter((b) => b.status === "past_due").length),
    seatUtilKpi(bag),
    pilots
      ? {
          id: "active-pilots", label: message("copy.activePilots"),
          value: pReadable ? fmtInt(active.length) : null,
          caption: pReadable ? message("copy.expiringSoonCount", { count: expiringSoon, days: THRESHOLDS.pilotExpiryWatchDays }) : undefined,
          periodLabel: SNAPSHOT, state: pilots.state, ...provenance(pilots), href: "/platform/pilots?tab=Active",
        }
      : null,
    ca
      ? {
          id: "redemptions-30d", label: message("panel.redemptions"),
          value:
            isReadable(ca.state) && ca.data
              ? fmtInt(ca.data.last30Days.reduce((s, d) => s + d.succeeded, 0))
              : null,
          periodLabel: message("copy.last30d"), state: ca.state, ...provenance(ca), href: "/platform/coupons",
          methodology: message("copy.redemptionsBasis"),
        }
      : null,
    pw
      ? {
          id: "pad-deposits", label: message("copy.padDepositsHeld"),
          value: pwReadable ? fmtInt(pw.data!.kpis.depositsHeld) : null,
          caption: pwReadable ? message("copy.heldAmount", { amount: fmtMoneyCents(pw.data!.kpis.depositValueCents) }) : undefined,
          periodLabel: SNAPSHOT, state: pw.state, ...provenance(pw), href: "/platform/pad-waitlist?tab=Deposits",
        }
      : null,
  ];

  const billingQueue: QueueView | null = bag.billing
    ? (() => {
        const r = bag.billing!;
        const readable = isReadable(r.state) && r.data != null;
        const pastDue = readable ? r.data!.filter((b) => b.status === "past_due") : [];
        return {
          title: message("queue.pastDueAccounts"),
          columns: [message("copy.tenant"), message("copy.plan"), message("copy.mrr"), message("copy.status")],
          identityColumn: 0,
          rows: pastDue.slice(0, 5).map((b, i) => ({
            id: `${b.tenant}-${i}`,
            cells: [
              { text: b.tenant, strong: true },
              { text: b.plan },
              { text: b.mrr == null ? message("copy.notReported") : fmtMoney(b.mrr) },
              { text: message(`status.${b.status}`), tone: "warn" as const },
            ],
          })),
          totalInRead: pastDue.length,
          console: { href: "/platform/billing?tab=Past%20due", label: message("copy.openBilling") },
          state: r.state, source: r.source, readAt: r.readAt,
          emptyLabel: message("copy.noPastdueAccountsInThisRead"),
        };
      })()
    : null;

  const redemptionsPanel: PanelView | null = ca
    ? withTrendContract({
        kind: "trend", id: "redemptions", title: message("panel.redemptions"),
        unit: message("copy.redemptionsday"), periodLabel: message("copy.last30dFixedBySource"),
        format: METRIC_FORMATS.count,
        state: ca.state, ...provenance(ca),
        insight:
          isReadable(ca.state) && ca.data
            ? message("copy.lifetimeRedemptions", { succeeded: fmtInt(ca.data.totals.succeeded), failed: fmtInt(ca.data.totals.failed) })
            : message("copy.redemptionLedgerUnreadable"),
        drill: { href: "/platform/coupons", label: message("copy.openCoupons") },
        labels: (ca.data?.last30Days ?? []).map((d) => d.day.slice(5)),
        series: [
          { label: message("copy.succeeded"), values: (ca.data?.last30Days ?? []).map((d) => d.succeeded) },
          { label: message("copy.failed"), values: (ca.data?.last30Days ?? []).map((d) => d.failed) },
        ],
      }, (ca.data?.last30Days ?? []).map((d) => d.day))
    : null;

  return {
    role: input.role, period,
    attention: sortAttention(items), allClear: items.length === 0,
    kpis: kpis.filter((k): k is KpiView => k != null).slice(0, 6),
    panels: [revenueMixPanel(bag), redemptionsPanel, seatsPanel(bag)].filter((p): p is PanelView => p != null),
    queue: billingQueue,
    activity: null,
    signals: [
      bag.billing && isReadable(bag.billing.state) && bag.billing.data
        ? { label: message("copy.activeSubscriptions"), value: fmtInt(bag.billing.data.filter((b) => b.status === "current").length), href: "/platform/subscriptions" }
        : null,
      bag.billing && isReadable(bag.billing.state) && bag.billing.data
        ? { label: message("copy.canceledSubscriptions"), value: fmtInt(bag.billing.data.filter((b) => b.status === "canceled").length), href: "/platform/subscriptions?tab=Canceled" }
        : null,
      pwReadable ? { label: message("copy.padWaitlistSignups"), value: fmtInt(pw!.data!.kpis.signups), href: "/platform/pad-waitlist" } : null,
      pwReadable ? { label: message("copy.depositValueHeld"), value: fmtMoneyCents(pw!.data!.kpis.depositValueCents) } : null,
    ].filter((s): s is SignalRow => s != null),
    quickActions: [],
  };
}

function buildSales(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  pilotAttention(items, bag, readAt, THRESHOLDS.pilotExpirySalesDays);
  pushUnreadableAttention(items, "tenants", bag.tenants, { consoleLabel: message("copy.tenants"), href: "/platform/tenants", critical: true });
  const t = bag.tenants;
  const s = bag.seats;
  if (t && isReadable(t.state) && t.data && s && isReadable(s.state) && s.data) {
    const usedByTenant = new Map(s.data.rows.map((row) => [row.tenantId, row.used]));
    const stalling = t.data.filter((x) => x.status === "trial" && (usedByTenant.get(x.id) ?? (input.command ? null : 0)) === 0);
    if (stalling.length > 0) {
      items.push({
        id: "trials-stalling", severity: "medium", title: message("attention.trialsStalling"), count: stalling.length,
        detail: message("copy.tenantsNotActivated", { names: `${stalling.map((x) => x.name).slice(0, 3).join(", ")}${stalling.length > 3 ? "…" : ""}` }),
        consoleLabel: message("copy.tenants"), source: t.source, href: "/platform/tenants?tab=Trial",
      });
    }
    const over = s.data.rows.filter((row) => row.status === "over");
    if (over.length > 0) {
      items.push({
        id: "seats-over-upsell", severity: "info", title: message("attention.seatsOverUpsell"), count: over.length,
        detail: message("copy.expansionHint"),
        consoleLabel: message("copy.seats"), source: s.source, href: "/platform/seats?tab=Over%20capacity",
      });
    }
  }

  const tReadable = t ? isReadable(t.state) && t.data != null : false;
  const now = new Date(readAt);
  const newOrgs30 = tReadable
    ? t!.data!.filter((x) => {
        const created = Date.parse(x.created);
        return !Number.isNaN(created) && now.getTime() - created <= 30 * 86_400_000;
      }).length
    : null;

  const pilots = bag.pilots;
  const pReadable = pilots ? isReadable(pilots.state) && pilots.data != null : false;
  const activePilots = pReadable ? pilots!.data!.filter((p) => p.status === "active") : [];
  const expiring30 = activePilots.filter((p) => {
    const d = daysUntil(p.expiresAt, now);
    return d != null && d >= 0 && d <= THRESHOLDS.pilotExpirySalesDays;
  }).length;

  const kpis: (KpiView | null)[] = [
    countKpi(bag.tenants, {
      id: "active-tenants", label: message("copy.activeTenants"), href: "/platform/tenants?tab=Active",
    }, (rows: { status: string }[]) => rows.filter((x) => x.status === "active").length),
    countKpi(bag.tenants, {
      id: "trials", label: message("copy.trialTenants"), href: "/platform/tenants?tab=Trial",
    }, (rows: { status: string }[]) => rows.filter((x) => x.status === "trial").length),
    pilots
      ? {
          id: "active-pilots", label: message("copy.activePilots"),
          value: pReadable ? fmtInt(activePilots.length) : null,
          periodLabel: SNAPSHOT, state: pilots.state, ...provenance(pilots), href: "/platform/pilots?tab=Active",
        }
      : null,
    pilots
      ? {
          id: "pilots-expiring", label: message("copy.pilotsExpiring"),
          value: pReadable ? fmtInt(expiring30) : null,
          caption: message("copy.withinDays", { days: THRESHOLDS.pilotExpirySalesDays }),
          periodLabel: SNAPSHOT, state: pilots.state, ...provenance(pilots), href: "/platform/pilots?tab=Active",
          status: pReadable && expiring30 > 0 ? "warn" : undefined,
        }
      : null,
    seatUtilKpi(bag),
    t
      ? {
          id: "new-orgs", label: message("copy.newOrganizations"),
          value: newOrgs30 == null ? null : fmtInt(newOrgs30),
          periodLabel: message("copy.last30d"), state: t.state, ...provenance(t), href: "/platform/tenants",
          methodology: message("copy.newTenantsBasis"),
        }
      : null,
  ];

  const pilotQueue: QueueView | null = pilots
    ? {
        title: message("queue.pilotPipeline"),
        columns: [message("copy.district"), message("copy.seatsUsed"), message("copy.expires"), message("copy.status")],
        identityColumn: 0,
        rows: (pReadable ? [...activePilots].sort((a, b) => (a.expiresAt ?? "9999") < (b.expiresAt ?? "9999") ? -1 : 1) : [])
          .slice(0, 5)
          .map((p) => ({
            id: p.tenantId,
            ...(canSee(input.role, "pilots") && isSafeRecordId(p.tenantId)
              ? {
                  record: {
                    href: withParams("/platform/pilots?tab=Active", {
                      pilot: p.tenantId,
                      from: overviewReturnPath(period),
                    }),
                    label: message("copy.openPilot"),
                  },
                }
              : {}),
            cells: [
              { text: p.districtName ?? p.tenantId, strong: true },
              { text: p.seatLimit == null ? fmtInt(p.seatsUsed) : `${fmtInt(p.seatsUsed)} / ${fmtInt(p.seatLimit)}` },
              { text: p.expiresAt ? p.expiresAt.slice(0, 10) : "—" },
              { text: message(`status.${p.status}`), tone: cellTone(p.status) },
            ],
          })),
        totalInRead: activePilots.length,
        console: { href: "/platform/pilots", label: message("copy.openPilots") },
        state: pilots.state, source: pilots.source, readAt: pilots.readAt,
        emptyLabel: message("copy.noActivePilotsInThisRead"),
      }
    : null;

  const tenantMixPanel: PanelView | null = t
    ? withBarsContract({
        kind: "bars", id: "tenant-mix", title: message("panel.tenantStatus"),
        unit: message("copy.tenantsMore"), periodLabel: SNAPSHOT, format: METRIC_FORMATS.count, state: t.state, ...provenance(t),
        insight: tReadable
          ? message("copy.trialCount", { count: t.data!.filter((x) => x.status === "trial").length })
          : message("copy.tenantSourceUnreadable"),
        drill: { href: "/platform/tenants", label: message("copy.openTenants") },
        data: [
          { label: message("copy.active"), value: tReadable ? t.data!.filter((x) => x.status === "active").length : 0, tone: "ok" },
          { label: message("copy.trial"), value: tReadable ? t.data!.filter((x) => x.status === "trial").length : 0, tone: "warn" },
          { label: message("copy.suspended"), value: tReadable ? t.data!.filter((x) => x.status === "suspended").length : 0, tone: "danger" },
        ],
      })
    : null;

  return {
    role: input.role, period,
    attention: sortAttention(items), allClear: items.length === 0,
    kpis: kpis.filter((k): k is KpiView => k != null).slice(0, 6),
    panels: [growthPanel(bag, period), tenantMixPanel].filter((p): p is PanelView => p != null),
    queue: pilotQueue,
    activity: null,
    signals: ([
      tReadable ? { label: message("copy.suspendedTenants"), value: fmtInt(t!.data!.filter((x) => x.status === "suspended").length), href: "/platform/tenants?tab=Suspended" } : null,
      pReadable ? { label: message("copy.expiredPilots"), value: fmtInt(pilots!.data!.filter((p) => p.status === "expired").length), href: "/platform/pilots?tab=Expired" } : null,
    ] as (SignalRow | null)[]).filter((x): x is SignalRow => x != null),
    quickActions: [{ label: message("copy.provisionOrganization"), href: "/platform/provision" }],
  };
}

function buildMarketing(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period } = input;
  const items: AttentionItem[] = [];
  emailAttention(items, bag);
  pushUnreadableAttention(items, "content", bag.content, { consoleLabel: message("copy.content"), href: "/platform/content" });
  const c = bag.content;
  if (c && isReadable(c.state) && c.data) {
    const inReview = c.data.filter((x) => x.status === "in_review");
    if (inReview.length > 0) {
      items.push({
        id: "content-review", severity: "medium", title: message("attention.contentReview"), count: inReview.length,
        detail: `${inReview.map((x) => x.title).slice(0, 3).join(", ")}${inReview.length > 3 ? "…" : ""}.`,
        consoleLabel: message("copy.content"), source: c.source, href: "/platform/content?tab=In%20review",
      });
    }
  }

  const e = bag.emails;
  const eReadable = e ? isReadable(e.state) && e.data != null : false;
  const sent = eReadable ? emailStatusTotal(e!.data!, ["sent"]) : 0;
  const failed = eReadable ? emailStatusTotal(e!.data!, FAILED_EMAIL) : 0;
  const attempts = sent + failed;

  const kpis: (KpiView | null)[] = [
    e
      ? {
          id: "email-delivery-rate", label: message("copy.emailDeliveryRate"),
          value: eReadable ? (attempts > 0 ? `${Math.round((sent / attempts) * 100)}%` : null) : null,
          caption: eReadable && attempts === 0 ? message("copy.noSettledSendsInTheRead") : message("copy.emailResultCounts", { sent, failed }),
          periodLabel: message("copy.latestOutboxRead"),
          state: eReadable && attempts === 0 ? "empty" : e.state,
          ...provenance(e), href: "/platform/emails",
          methodology: message("copy.deliveryRateBasis"),
        }
      : null,
    e
      ? {
          id: "emails-failed", label: message("copy.failedEmails"), href: "/platform/emails?tab=Failed",
          periodLabel: message("copy.latestOutboxRead"),
          value: eReadable ? fmtInt(failed) : null,
          state: e.state,
          ...provenance(e),
        }
      : null,
    countKpi(bag.content, {
      id: "content-review", label: message("copy.contentInReview"), href: "/platform/content?tab=In%20review",
    }, (rows: { status: string }[]) => rows.filter((x) => x.status === "in_review").length),
    countKpi(bag.curriculum, {
      id: "mapping-coverage", label: message("copy.curriculumJurisdictions"), href: "/platform/curriculum-mappings",
      caption: message("copy.mappedToAFramework"),
    }, (rows: unknown[]) => rows.length),
  ];

  const contentQueue: QueueView | null = c
    ? (() => {
        const readable = isReadable(c.state) && c.data != null;
        const inReview = readable ? c.data!.filter((x) => x.status === "in_review") : [];
        return {
          title: message("queue.contentReview"),
          columns: [message("copy.title"), message("copy.owner"), message("copy.updated"), message("copy.status")],
          identityColumn: 0,
          rows: inReview.slice(0, 5).map((x) => ({
            id: x.id,
            cells: [
              { text: x.title, strong: true },
              { text: x.owner },
              { text: x.updatedAt },
              { text: message("copy.inReview"), tone: "warn" as const },
            ],
          })),
          totalInRead: inReview.length,
          console: { href: "/platform/content?tab=In%20review", label: message("copy.openContent") },
          state: c.state, source: c.source, readAt: c.readAt,
          emptyLabel: message("copy.reviewQueueEmpty"),
        };
      })()
    : null;

  const contentMixPanel: PanelView | null = c
    ? withBarsContract({
        kind: "bars", id: "content-mix", title: message("panel.contentPipeline"),
        unit: message("copy.packs"), periodLabel: SNAPSHOT, format: METRIC_FORMATS.count, state: c.state, ...provenance(c),
        insight:
          isReadable(c.state) && c.data
            ? message("copy.contentCounts", { published: c.data.filter((x) => x.status === "published").length, review: c.data.filter((x) => x.status === "in_review").length })
            : message("copy.contentSourceUnreadable"),
        drill: { href: "/platform/content", label: message("copy.openContent") },
        data: [
          { label: message("copy.published"), value: c.data?.filter((x) => x.status === "published").length ?? 0, tone: "ok" },
          { label: message("copy.inReviewMore"), value: c.data?.filter((x) => x.status === "in_review").length ?? 0, tone: "warn" },
          { label: message("copy.draft"), value: c.data?.filter((x) => x.status === "draft").length ?? 0, tone: "neutral" },
        ],
      })
    : null;

  return {
    role: input.role, period,
    attention: sortAttention(items), allClear: items.length === 0,
    kpis: kpis.filter((k): k is KpiView => k != null).slice(0, 6),
    panels: [emailMixPanel(bag), contentMixPanel].filter((p): p is PanelView => p != null),
    queue: contentQueue,
    activity: null,
    signals: ([
      c && isReadable(c.state) && c.data ? { label: message("copy.publishedPacks"), value: fmtInt(c.data.filter((x) => x.status === "published").length), href: "/platform/content?tab=Published" } : null,
      c && isReadable(c.state) && c.data ? { label: message("copy.draftPacks"), value: fmtInt(c.data.filter((x) => x.status === "draft").length), href: "/platform/content?tab=Draft" } : null,
      eReadable ? { label: message("copy.pendingEmails"), value: fmtInt(emailStatusTotal(e!.data!, PENDING_EMAIL)), href: "/platform/emails" } : null,
    ] as (SignalRow | null)[]).filter((x): x is SignalRow => x != null),
    quickActions: [],
  };
}

function buildSecurity(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  securityAttention(items, bag, readAt);
  pushUnreadableAttention(items, "impersonations", bag.impersonations, { consoleLabel: message("copy.impersonation"), href: "/platform/impersonation" });
  pushUnreadableAttention(items, "audit", bag.audit, { consoleLabel: message("copy.audit"), href: "/platform/audit", critical: true });
  pushUnreadableAttention(items, "aiCosts", bag.aiCosts, { consoleLabel: message("copy.aiGovernance"), href: "/platform/ai-governance" });
  const imp = bag.impersonations;
  const impReadable = imp ? isReadable(imp.state) && imp.data != null : false;
  const activeImp = impReadable ? imp!.data!.filter((s) => s.status === "active") : [];
  if (activeImp.length > 0) {
    items.push({
      id: "impersonations-active", severity: "medium", title: message("attention.impersonationsActive"), count: activeImp.length,
      detail: message("copy.actingAsCustomer", { actors: activeImp.map((s) => s.actor).slice(0, 2).join(", ") }),
      consoleLabel: message("copy.impersonation"), source: imp!.source, href: "/platform/impersonation",
    });
  }
  const ai = bag.aiCosts;
  if (ai && isReadable(ai.state) && ai.data) {
    const exceeded = ai.data.filter((t) => t.exceeded);
    const warned = ai.data.filter((t) => t.warned && !t.exceeded);
    if (exceeded.length > 0) {
      items.push({
        id: "ai-exceeded", severity: "high", title: message("attention.aiExceeded"), count: exceeded.length,
        detail: message("copy.tenantsExceededBudget", { names: `${exceeded.map((t) => t.tenant).slice(0, 3).join(", ")}${exceeded.length > 3 ? "…" : ""}` }),
        consoleLabel: message("copy.aiGovernance"), source: ai.source, href: "/platform/ai-governance",
      });
    }
    if (warned.length > 0) {
      items.push({
        id: "ai-warned", severity: "medium", title: message("attention.aiWarned"), count: warned.length,
        detail: message("copy.budgetWarningHint"),
        consoleLabel: message("copy.aiGovernance"), source: ai.source, href: "/platform/ai-governance",
      });
    }
  }

  const sec = bag.security;
  const secReadable = sec ? isReadable(sec.state) && sec.data != null : false;
  const open = secReadable ? sec!.data!.filter((i) => i.status !== "resolved") : [];

  const kpis: (KpiView | null)[] = [
    sec
      ? {
          id: "open-incidents", label: message("copy.openIncidents"),
          value: secReadable ? fmtInt(open.length) : null,
          caption: secReadable
            ? message("copy.incidentSeverityCounts", { critical: open.filter((i) => i.severity === "critical").length, high: open.filter((i) => i.severity === "high").length })
            : undefined,
          periodLabel: SNAPSHOT, state: sec.state, ...provenance(sec), href: "/platform/security?tab=Open",
          status: open.some((i) => i.severity === "critical") ? "danger" : open.length > 0 ? "warn" : undefined,
        }
      : null,
    imp
      ? {
          id: "active-impersonations", label: message("copy.activeImpersonations"),
          value: impReadable ? fmtInt(activeImp.length) : null,
          periodLabel: SNAPSHOT, state: imp.state, ...provenance(imp), href: "/platform/impersonation",
          status: activeImp.length > 0 ? "warn" : undefined,
        }
      : null,
    countKpi(bag.audit, {
      id: "audit-failures", label: message("copy.failedAuditedActions"), href: "/platform/audit",
      periodLabel: message("copy.latestAuditRead"), caption: message("copy.outcomeFailureInTheRead"),
    }, (rows: { outcome: string }[]) => rows.filter((a) => a.outcome === "failure").length),
    ai
      ? {
          id: "ai-flags", label: message("copy.aiBudgetFlags"),
          value:
            isReadable(ai.state) && ai.data
              ? fmtInt(ai.data.filter((t) => t.warned || t.exceeded).length)
              : null,
          caption:
            isReadable(ai.state) && ai.data
              ? message("copy.exceededCount", { count: ai.data.filter((t) => t.exceeded).length })
              : undefined,
          periodLabel: message("copy.last24h"), state: ai.state, ...provenance(ai), href: "/platform/ai-governance",
          status:
            isReadable(ai.state) && ai.data && ai.data.some((t) => t.exceeded)
              ? "danger"
              : isReadable(ai.state) && ai.data && ai.data.some((t) => t.warned)
                ? "warn"
                : undefined,
        }
      : null,
    countKpi(bag.learners, {
      id: "learners-review", label: message("copy.learnersInReview"), href: "/platform/learners?tab=Needs%20review",
      caption: message("copy.inLatestDirectoryRead"),
    }, (rows: { status: string }[]) => rows.filter((l) => l.status === "review").length),
  ];

  const incidentQueue: QueueView | null = sec
    ? {
        title: message("queue.incidentQueue"),
        columns: [message("copy.severity"), message("copy.incident"), message("copy.opened"), message("copy.status")],
        // The incident title (not the severity chip) names the record.
        identityColumn: 1,
        rows: open.slice(0, 5).map((i) => ({
          id: i.id,
          cells: [
            { text: message(`status.${i.severity}`), tone: cellTone(i.severity) },
            { text: i.title, strong: true },
            { text: i.openedAt ? i.openedAt.slice(0, 10) : "—" },
            { text: message(`status.${i.status}`), tone: cellTone(i.status) },
          ],
        })),
        totalInRead: open.length,
        console: { href: "/platform/security", label: message("copy.openSecurityOps") },
        state: sec.state, source: sec.source, readAt: sec.readAt,
        emptyLabel: message("copy.noOpenIncidentsInThisRead"),
      }
    : null;

  const incidentsPanel: PanelView | null = sec
    ? withBarsContract({
        kind: "bars", id: "incidents-by-severity", title: message("panel.incidentsBySeverity"),
        unit: message("copy.incidents"), periodLabel: SNAPSHOT, format: METRIC_FORMATS.count, state: sec.state, ...provenance(sec),
        insight: secReadable
          ? open.length === 0
            ? message("copy.noOpenIncidents")
            : message("copy.openIncidentCount", { count: open.length })
          : message("copy.incidentSourceUnreadable"),
        drill: { href: "/platform/security", label: message("copy.openSecurityOps") },
        data: (["critical", "high", "medium", "low"] as const).map((s) => ({
          label: message(`status.${s}`),
          value: open.filter((i) => i.severity === s).length,
          tone: s === "critical" || s === "high" ? "danger" : s === "medium" ? "warn" : "neutral",
        })),
      })
    : null;

  return {
    role: input.role, period,
    attention: sortAttention(items), allClear: items.length === 0,
    kpis: kpis.filter((k): k is KpiView => k != null).slice(0, 6),
    panels: [incidentsPanel, aiCostPanel(bag)].filter((p): p is PanelView => p != null),
    queue: incidentQueue,
    activity: auditActivity(bag, input.role, input.permissions),
    signals: ([
      secReadable ? { label: message("copy.resolvedIncidentsInRead"), value: fmtInt(sec!.data!.filter((i) => i.status === "resolved").length), href: "/platform/security?tab=Resolved" } : null,
      impReadable ? { label: message("copy.endedImpersonationsInRead"), value: fmtInt(imp!.data!.filter((s) => s.status === "ended").length), href: "/platform/impersonation" } : null,
    ] as (SignalRow | null)[]).filter((x): x is SignalRow => x != null),
    quickActions: [],
  };
}

/** Record link into the support case drawer — only for roles that reach the console. */
function supportCaseRecord(role: PlatformRole, caseId: string, period: Period): { record?: QueueRecordLink } {
  if (!canSee(role, "support")) return {};
  const href = recordHref("/platform/support", caseId, { returnTo: overviewReturnPath(period) });
  return href ? { record: { href, label: message("copy.openCase") } } : {};
}

function buildSupportLike(input: BuildInput, withImpersonation: boolean): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, operator, role } = input;
  const items: AttentionItem[] = [];
  pushUnreadableAttention(items, "support", bag.support, { consoleLabel: message("copy.support"), href: "/platform/support", critical: true });
  pushUnreadableAttention(items, "learners", bag.learners, { consoleLabel: message("copy.learners"), href: "/platform/learners" });
  const sp = bag.support;
  const spReadable = sp ? isReadable(sp.state) && sp.data != null : false;
  const rows = spReadable ? sp!.data! : [];
  const openish = rows.filter((r) => r.status === "open" || r.status === "in_progress" || r.status === "escalated");
  const urgentUnassigned = rows.filter((r) => r.priority === "urgent" && !r.assigneeId && r.status !== "resolved" && r.status !== "closed");
  if (urgentUnassigned.length > 0) {
    items.push({
      id: "urgent-unassigned", severity: "high", title: message("attention.urgentUnassigned"), count: urgentUnassigned.length,
      detail: `${urgentUnassigned.map((r) => r.subject).slice(0, 2).join(", ")}${urgentUnassigned.length > 2 ? "…" : ""}.`,
      consoleLabel: message("copy.support"), source: sp!.source, href: "/platform/support?tab=Open",
    });
  }
  const escalated = rows.filter((r) => r.status === "escalated");
  if (escalated.length > 0) {
    items.push({
      id: "escalations", severity: "medium", title: message("attention.escalations"), count: escalated.length,
      detail: message("copy.escalationHint"),
      consoleLabel: message("copy.support"), source: sp!.source, href: "/platform/support?tab=Escalated",
    });
  }
  const t = bag.tenants;
  if (t && isReadable(t.state) && t.data && spReadable) {
    const suspendedIds = new Set(t.data.filter((x) => x.status === "suspended").map((x) => x.id));
    const affected = openish.filter((r) => r.tenantId && suspendedIds.has(r.tenantId));
    if (affected.length > 0) {
      items.push({
        id: "suspended-with-cases", severity: "medium", title: message("attention.suspendedWithCases"), count: affected.length,
        detail: message("copy.suspendedTenantHint"),
        consoleLabel: message("copy.support"), source: sp!.source, href: "/platform/support",
      });
    }
  }

  const imp = withImpersonation ? bag.impersonations : undefined;
  const impReadable = imp ? isReadable(imp.state) && imp.data != null : false;
  const ownActive = impReadable
    ? imp!.data!.filter((s) => s.status === "active" && (s.actor === operator.email || s.actor === operator.operatorId))
    : [];

  const kpis: (KpiView | null)[] = [
    sp
      ? {
          id: "open-cases", label: message("copy.openCases"),
          value: spReadable ? fmtInt(openish.length) : null,
          periodLabel: SNAPSHOT, state: sp.state, ...provenance(sp), href: "/platform/support?tab=Open",
        }
      : null,
    countKpi(bag.support, {
      id: "urgent-cases", label: message("copy.urgentCases"), href: "/platform/support",
    }, (r: { priority: string; status: string }[]) => r.filter((x) => x.priority === "urgent" && x.status !== "resolved" && x.status !== "closed").length),
    countKpi(bag.support, {
      id: "escalated-cases", label: message("copy.escalated"), href: "/platform/support?tab=Escalated",
    }, (r: { status: string }[]) => r.filter((x) => x.status === "escalated").length),
    countKpi(bag.support, {
      id: "unassigned-cases", label: message("copy.unassigned"), href: "/platform/support?tab=Open",
    }, (r: { assigneeId: string | null; status: string }[]) => r.filter((x) => !x.assigneeId && x.status !== "resolved" && x.status !== "closed").length),
    countKpi(bag.learners, {
      id: "learners-review", label: message("copy.learnersInReview"), href: "/platform/learners?tab=Needs%20review",
      caption: message("copy.inLatestDirectoryRead"),
    }, (r: { status: string }[]) => r.filter((x) => x.status === "review").length),
    imp
      ? {
          id: "own-impersonations", label: message("copy.yourActiveImpersonations"),
          value: impReadable ? fmtInt(ownActive.length) : null,
          periodLabel: SNAPSHOT, state: imp.state, ...provenance(imp), href: "/platform/impersonation",
          methodology: message("copy.operatorSessionsBasis"),
        }
      : null,
  ];

  const ticketQueue: QueueView | null = sp
    ? {
        title: message("queue.caseQueue"),
        columns: [message("copy.case"), message("copy.tenant"), message("copy.priority"), message("copy.status")],
        identityColumn: 0,
        rows: [...openish]
          .sort((a, b) => {
            const rank = (row: typeof a) => row.priority === "urgent" ? (input.command && !row.assigneeId ? 2 : 1) : 0;
            return rank(b) - rank(a);
          })
          .slice(0, 5)
          .map((r) => ({
            id: r.id,
            // The support console opens a case by id (?record=) in its case
            // drawer; admin-svc re-authorizes the read (requireSupportAgent +
            // tenant scope). A visible link is never the permission check.
            ...supportCaseRecord(role, r.id, period),
            cells: [
              { text: r.subject, strong: true },
              { text: r.tenant },
              { text: message(`status.${r.priority}`), tone: cellTone(r.priority) },
              { text: message(`status.${r.status}`), tone: cellTone(r.status) },
            ],
          })),
        totalInRead: openish.length,
        console: { href: "/platform/support", label: message("copy.openSupport") },
        state: sp.state, source: sp.source, readAt: sp.readAt,
        ...(sp.sourceAsOf ? { sourceAsOf: sp.sourceAsOf } : {}),
        emptyLabel: message("copy.noOpenCasesInThisRead"),
      }
    : null;

  return {
    role: input.role, period,
    attention: sortAttention(items), allClear: items.length === 0,
    kpis: kpis.filter((k): k is KpiView => k != null).slice(0, 6),
    panels: [],
    queue: ticketQueue,
    activity: null,
    signals: ([
      spReadable ? { label: message("copy.resolvedCasesInRead"), value: fmtInt(rows.filter((r) => r.status === "resolved" || r.status === "closed").length), href: "/platform/support?tab=Resolved" } : null,
    ] as (SignalRow | null)[]).filter((x): x is SignalRow => x != null),
    quickActions: withImpersonation ? [{ label: message("copy.startImpersonation"), href: "/platform/impersonation" }] : [],
  };
}

/* ── entry point ───────────────────────────────────────────────────────────── */

export function buildViewModel(input: BuildInput): DashboardViewModel {
  const body = (() => {
    switch (input.role) {
      case "super": return buildSuper(input);
      case "devops":
      case "engineering": return buildOps(input);
      case "finance": return buildFinance(input);
      case "sales": return buildSales(input);
      case "marketing": return buildMarketing(input);
      case "security": return buildSecurity(input);
      case "support": return buildSupportLike(input, true);
      case "care": return buildSupportLike(input, false);
    }
  })();

  const results = Object.values(input.bag).filter((r): r is OverviewSourceResult<unknown> => r != null);
  const keys = sourcesForRole(input.role, input.permissions);
  const readOnly = !keys.some((k) => {
    const navKey = SOURCE_NAV[k];
    if (!canManage(input.role, navKey)) return false;
    if (!input.permissions) return true;
    const perm = navManagePermission(navKey);
    return perm ? hasPermission(input.permissions, perm) : true;
  });

  // A role that cannot act on a quick action's destination never receives it.
  const canActOn = (navKey: string) => {
    if (!canManage(input.role, navKey)) return false;
    if (!input.permissions) return true;
    const perm = navManagePermission(navKey);
    return perm ? hasPermission(input.permissions, perm) : true;
  };
  const quickActions: QuickAction[] = body.quickActions.filter((qa) => {
    if (qa.href.startsWith("/platform/provision")) return canActOn("provision");
    if (qa.href.startsWith("/platform/impersonation")) return canActOn("impersonation");
    return true;
  });

  return {
    ...body,
    quickActions,
    periodAware: isPeriodAware(input.role, input.permissions),
    snapshot: snapshotOf(results, input.readAt),
    readOnly,
  };
}
