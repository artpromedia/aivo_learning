import {
  INVALID_SERIES_REASON,
  METRIC_FORMATS,
  isSafeRecordId,
  recordHref,
  withParams,
  validateCategoryData,
  validateTrendSeries,
} from "@aivo/admin-contracts";
import { canManage, canSee, type PlatformRole } from "@/lib/rbac/roles";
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

/** The sources actually fetched: role intent ∩ console visibility. */
export function sourcesForRole(role: PlatformRole): SourceKey[] {
  return ROLE_SOURCES[role].filter((key) => canSee(role, SOURCE_NAV[key]));
}

/** Roles whose dashboard reacts to the period control (trend widgets). */
export function isPeriodAware(role: PlatformRole): boolean {
  return sourcesForRole(role).includes("trends");
}

const SNAPSHOT = "Current snapshot";

interface BuildInput {
  role: PlatformRole;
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
      ? "not configured in this environment"
      : `did not respond (${r.reasonCode ?? "unavailable"})`;
  items.push({
    id: `unreadable-${key}`,
    severity: opts.critical ? "high" : "medium",
    title: `${r.source} unreadable`,
    detail: `The source ${why} — its figures render Unavailable, not zero.`,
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
    insight: "The source returned a malformed series — no figures are shown.",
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
    insight: "The source returned malformed values — no figures are shown.",
    data: [],
  };
}

/* ── module builders (each returns null when its source is absent) ─────────── */

function healthAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.health;
  if (!r) return;
  pushUnreadableAttention(items, "health", r, { consoleLabel: "System health", href: "/platform/system-health", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const down = r.data.filter((h) => h.status === "down");
  const degraded = r.data.filter((h) => h.status === "degraded");
  if (down.length > 0) {
    items.push({
      id: "services-down", severity: "critical", title: "Services down", count: down.length,
      detail: `${down.map((d) => d.service).slice(0, 3).join(", ")}${down.length > 3 ? "…" : ""} not responding.`,
      consoleLabel: "System health", source: r.source, href: "/platform/system-health",
    });
  }
  if (degraded.length > 0) {
    items.push({
      id: "services-degraded", severity: "high", title: "Services degraded", count: degraded.length,
      detail: `${degraded.map((d) => d.service).slice(0, 3).join(", ")}${degraded.length > 3 ? "…" : ""} degraded.`,
      consoleLabel: "System health", source: r.source, href: "/platform/system-health",
    });
  }
}

function securityAttention(items: AttentionItem[], bag: SourceBag, readAt: string): void {
  const r = bag.security;
  if (!r) return;
  pushUnreadableAttention(items, "security", r, { consoleLabel: "Security", href: "/platform/security", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const open = r.data.filter((i) => i.status !== "resolved");
  const critical = open.filter((i) => i.severity === "critical");
  const high = open.filter((i) => i.severity === "high");
  if (critical.length > 0) {
    const oldest = critical.reduce((a, b) => (a.openedAt < b.openedAt ? a : b));
    items.push({
      id: "incidents-critical", severity: "critical", title: "Critical incidents open", count: critical.length,
      detail: critical[0].title, consoleLabel: "Security", source: r.source,
      age: ageBetween(oldest.openedAt, readAt), href: "/platform/security?tab=Open",
    });
  }
  if (high.length > 0) {
    items.push({
      id: "incidents-high", severity: "high", title: "High-severity incidents open", count: high.length,
      detail: high[0].title, consoleLabel: "Security", source: r.source, href: "/platform/security?tab=Open",
    });
  }
}

function jobsAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.jobs;
  if (!r) return;
  pushUnreadableAttention(items, "jobs", r, { consoleLabel: "Jobs", href: "/platform/jobs", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const failed = r.data.filter((j) => j.status === "failed");
  if (failed.length > 0) {
    items.push({
      id: "jobs-failed", severity: "high", title: "Failed jobs", count: failed.length,
      detail: `${failed.map((j) => j.name).slice(0, 3).join(", ")}${failed.length > 3 ? "…" : ""} need a re-run.`,
      consoleLabel: "Jobs", source: r.source, href: "/platform/jobs?tab=Failed",
    });
  }
}

function emailAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.emails;
  if (!r) return;
  pushUnreadableAttention(items, "emails", r, { consoleLabel: "Email delivery", href: "/platform/emails", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const failed = emailStatusTotal(r.data, FAILED_EMAIL);
  if (failed > 0) {
    items.push({
      id: "emails-failed",
      severity: failed >= THRESHOLDS.emailFailureHighCount ? "high" : "medium",
      title: "Failed transactional emails", count: failed,
      detail: "Recipients are not receiving invites/notifications; retry from the outbox.",
      consoleLabel: "Email delivery", source: r.source, href: "/platform/emails?tab=Failed",
    });
  }
}

function billingAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.billing;
  if (!r) return;
  pushUnreadableAttention(items, "billing", r, { consoleLabel: "Billing", href: "/platform/billing", critical: true });
  if (!isReadable(r.state) || !r.data) return;
  const pastDue = r.data.filter((b) => b.status === "past_due");
  if (pastDue.length > 0) {
    const exposure = pastDue.reduce((s, b) => s + b.mrr, 0);
    items.push({
      id: "billing-past-due", severity: "high", title: "Past-due billing accounts", count: pastDue.length,
      detail: `${fmtMoney(exposure)} MRR at risk across ${pastDue.length} account${pastDue.length === 1 ? "" : "s"}.`,
      consoleLabel: "Billing", source: r.source, href: "/platform/billing?tab=Past%20due",
    });
  }
}

function seatsAttention(items: AttentionItem[], bag: SourceBag): void {
  const r = bag.seats;
  if (!r) return;
  pushUnreadableAttention(items, "seats", r, { consoleLabel: "Seats", href: "/platform/seats", critical: false });
  if (!isReadable(r.state) || !r.data) return;
  const over = r.data.filter((s) => s.status === "over");
  if (over.length > 0) {
    items.push({
      id: "seats-over", severity: "high", title: "Tenants over seat capacity", count: over.length,
      detail: `${over.map((s) => s.name).slice(0, 3).join(", ")}${over.length > 3 ? "…" : ""} exceed their cap.`,
      consoleLabel: "Seats", source: r.source, href: "/platform/seats?tab=Over%20capacity",
    });
  }
}

function pilotAttention(items: AttentionItem[], bag: SourceBag, readAt: string, horizonDays: number): void {
  const r = bag.pilots;
  if (!r) return;
  pushUnreadableAttention(items, "pilots", r, { consoleLabel: "Pilots", href: "/platform/pilots", critical: false });
  if (!isReadable(r.state) || !r.data) return;
  const now = new Date(readAt);
  const expiring = r.data.filter((p) => {
    if (p.status !== "active") return false;
    const d = daysUntil(p.expiresAt, now);
    return d != null && d >= 0 && d <= horizonDays;
  });
  if (expiring.length > 0) {
    items.push({
      id: "pilots-expiring", severity: "medium", title: `Pilots expiring within ${horizonDays} days`, count: expiring.length,
      detail: `${expiring.map((p) => p.districtName ?? p.tenantId).slice(0, 3).join(", ")}${expiring.length > 3 ? "…" : ""}.`,
      consoleLabel: "Pilots", source: r.source, href: "/platform/pilots?tab=Active",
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
    id: "services-healthy", label: "Services healthy",
    value: readable ? `${ok}/${total}` : null,
    caption: readable && total === 0 ? "no probes reported" : undefined,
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
    const used = r.data!.reduce((n, s) => n + s.used, 0);
    const cap = r.data!.reduce((n, s) => n + (s.seatLimit ?? 0), 0);
    // Unavailable when the capacity denominator is unknowable (fixes A2) —
    // never a fabricated 0%.
    const util = pctOf(used, cap > 0 ? cap : null);
    if (util != null) {
      value = `${util}%`;
      caption = `${fmtInt(used)} of ${fmtInt(cap)} seats`;
      const over = r.data!.some((s) => s.status === "over");
      status = over ? "danger" : util >= THRESHOLDS.seatUtilizationWarnPct ? "warn" : undefined;
    } else {
      caption = r.data!.length === 0 ? "no seat rows reported" : "capacity not reported";
    }
  }
  return {
    id: "seat-utilization", label: "Seat utilization", value, caption,
    periodLabel: SNAPSHOT,
    state: readable && value == null ? "unavailable" : r.state,
    ...provenance(r), href: "/platform/seats",
    methodology: "Σ seats in use ÷ Σ seat caps across tenants with a configured cap; unavailable when capacity is unreadable.",
    status,
  };
}

function mrrKpi(bag: SourceBag): KpiView | null {
  const r = bag.billing;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const total = readable ? r.data!.reduce((s, b) => s + b.mrr, 0) : null;
  return {
    id: "mrr", label: "MRR",
    value: total == null ? null : fmtMoney(total),
    caption: readable ? `${fmtInt(r.data!.length)} billing accounts` : undefined,
    periodLabel: SNAPSHOT, state: r.state, ...provenance(r), href: "/platform/billing",
    methodology: "Sum of per-account MRR as reported by billing accounts, normalized monthly.",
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
    kind: "trend", id: "growth", title: "Platform growth",
    unit: "sign-ups/day", periodLabel: `Last ${days === 1 ? "24h" : `${days}d`}`,
    format: METRIC_FORMATS.count,
    state: r.state, ...provenance(r),
    insight: readable
      ? `${fmtInt(newLearners)} new learners and ${fmtInt(newUsers)} new users in the window.`
      : "Growth series unreadable — no figures are shown.",
    drill: { href: "/platform/learners", label: "Open learners" },
    labels: points.map((p) => p.day.slice(5)),
    series: [
      { label: "New learners", values: points.map((p) => p.newLearners) },
      { label: "New users", values: points.map((p) => p.newUsers) },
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
    kind: "bars", id: "revenue-mix", title: "Subscription status",
    unit: "accounts", periodLabel: SNAPSHOT, format: METRIC_FORMATS.count, state: r.state, ...provenance(r),
    insight: readable
      ? pastDue > 0
        ? `${fmtInt(pastDue)} of ${fmtInt(r.data!.length)} accounts are past due.`
        : "All billing accounts are current or closed."
      : "Billing accounts unreadable.",
    drill: { href: "/platform/billing", label: "Open billing" },
    data: [
      { label: "Current", value: current, tone: "ok" },
      { label: "Past due", value: pastDue, tone: pastDue > 0 ? "warn" : "neutral" },
      { label: "Canceled", value: canceled, tone: "neutral" },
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
    kind: "bars", id: "ai-cost-by-tenant", title: "AI cost by tenant",
    unit: "USD (24h, estimated)", periodLabel: "Last 24h", format: METRIC_FORMATS.usd,
    state: readable ? "estimated" : r.state,
    ...provenance(r),
    methodology: "Estimated model cost per tenant over the trailing 24h, from metered request counts.",
    insight: readable
      ? flagged > 0
        ? `${fmtInt(flagged)} tenant${flagged === 1 ? "" : "s"} at or over AI budget.`
        : "No tenant is near its AI budget."
      : "AI cost source unreadable.",
    drill: { href: "/platform/ai-governance", label: "Open AI governance" },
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
    kind: "donut", id: "email-mix", title: "Email delivery",
    unit: "messages", periodLabel: "Latest outbox read", format: METRIC_FORMATS.count, state: r.state, ...provenance(r),
    insight: readable
      ? failed > 0
        ? `${fmtInt(failed)} message${failed === 1 ? "" : "s"} failed delivery.`
        : "Outbox healthy — no failed deliveries."
      : "Email outbox unreadable.",
    drill: { href: "/platform/emails", label: "Open email delivery" },
    slices: [
      { label: "Sent", value: sent },
      { label: "Pending", value: pending },
      { label: "Failed", value: failed },
    ].filter((s) => s.value > 0),
    centerLabel: "messages",
  };
}

function seatsPanel(bag: SourceBag): PanelView | null {
  const r = bag.seats;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  const top = readable
    ? [...r.data!]
        .filter((s) => s.utilizationPct != null)
        .sort((a, b) => (b.utilizationPct ?? 0) - (a.utilizationPct ?? 0))
        .slice(0, 6)
    : [];
  return withBarsContract({
    kind: "bars", id: "seat-util-by-tenant", title: "Seat utilization by tenant",
    unit: "% of cap", periodLabel: SNAPSHOT, format: METRIC_FORMATS.percent, state: r.state, ...provenance(r),
    insight: readable
      ? top.some((s) => s.status === "over")
        ? "At least one tenant exceeds its seat cap — an upsell or enforcement decision."
        : "No tenant exceeds its seat cap."
      : "Seat source unreadable.",
    drill: { href: "/platform/seats", label: "Open seats" },
    data: top.map((s) => ({
      label: s.name,
      value: Math.round(s.utilizationPct ?? 0),
      tone: s.status === "over" ? "danger" : s.status === "warn" ? "warn" : "ok",
    })),
  });
}

function auditActivity(bag: SourceBag, role: PlatformRole) {
  const r = bag.audit;
  if (!r) return null;
  const readable = isReadable(r.state) && r.data != null;
  return {
    rows: readable
      ? r.data!.slice(0, 6).map((a) => ({
          id: a.id, action: a.action, actor: a.actor, outcome: a.outcome,
          at: a.occurredAt ? utcTime(a.occurredAt) : "—",
        }))
      : [],
    state: r.state, source: r.source, readAt: r.readAt,
    ...(r.sourceAsOf ? { sourceAsOf: r.sourceAsOf } : {}),
    href: canSee(role, "audit") ? "/platform/audit" : undefined,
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
  pushUnreadableAttention(items, "metrics", bag.metrics, { consoleLabel: "Overview", href: "/platform/system-health", critical: true });
  if (bag.metrics?.state === "partial") {
    items.push({
      id: "metrics-partial", severity: "high", title: "Operational snapshot partial",
      count: bag.metrics.missingSources?.length,
      detail: `Sub-sources unreadable: ${(bag.metrics.missingSources ?? []).join(", ") || "unknown"} — their metrics render Unavailable.`,
      consoleLabel: "Overview", source: bag.metrics.source, href: "/platform/system-health",
    });
  }

  const m = bag.metrics;
  const mReadable = m ? isReadable(m.state) && m.data != null : false;
  const md = mReadable ? m!.data! : null;

  const kpis: (KpiView | null)[] = [
    m
      ? {
          id: "learners", label: "Learners",
          value: md?.learnersTotal == null ? null : fmtInt(md.learnersTotal),
          caption: "across all organizations",
          periodLabel: SNAPSHOT,
          state: md?.learnersTotal == null ? worstState(m.state, "unavailable") : m.state,
          ...provenance(m), href: "/platform/learners",
        }
      : null,
    m
      ? {
          id: "customer-orgs", label: "Customer organizations",
          value:
            md?.tenantsTotal == null || md.tenantCounts == null
              ? null
              : fmtInt(md.tenantsTotal - md.tenantCounts.family),
          caption:
            md?.tenantCounts == null
              ? "tenant-type split unavailable"
              : `excludes ${fmtInt(md.tenantCounts.family)} family accounts`,
          periodLabel: SNAPSHOT,
          state:
            md?.tenantsTotal == null || md?.tenantCounts == null
              ? worstState(m.state, "unavailable")
              : m.state,
          ...provenance(m), href: "/platform/tenants",
          methodology: "Total tenants minus family accounts; families are counted separately from B2B organizations.",
        }
      : null,
    seatUtilKpi(bag),
    mrrKpi(bag),
    m
      ? {
          id: "ai-spend", label: "AI spend",
          value: md?.aiEstimatedCostUsd24h == null ? null : fmtMoney(md.aiEstimatedCostUsd24h),
          periodLabel: "Last 24h",
          state: md?.aiEstimatedCostUsd24h == null ? worstState(m.state, "unavailable") : "estimated",
          ...provenance(m), href: "/platform/ai-governance",
          methodology: "Estimated from metered model usage over the trailing 24 hours; not a billed figure.",
        }
      : null,
    m
      ? {
          id: "lesson-completion", label: "Lesson completion",
          value: (() => {
            const p = pctOf(md?.lessonRunsCompleted ?? null, md?.lessonRunsTotal ?? null);
            return p == null ? null : `${p}%`;
          })(),
          caption: md?.lessonRunsCompleted == null ? undefined : `${fmtInt(md.lessonRunsCompleted)} completed`,
          periodLabel: SNAPSHOT,
          state:
            pctOf(md?.lessonRunsCompleted ?? null, md?.lessonRunsTotal ?? null) == null
              ? worstState(m.state, "unavailable")
              : m.state,
          ...provenance(m),
          methodology: "Completed lesson runs ÷ started lesson runs, over the platform lifetime snapshot (no period aggregate exists yet).",
        }
      : null,
  ];

  return {
    role: input.role, period,
    attention: sortAttention(items), allClear: items.length === 0,
    kpis: kpis.filter((k): k is KpiView => k != null).slice(0, 6),
    panels: [growthPanel(bag, period), revenueMixPanel(bag), aiCostPanel(bag)].filter((p): p is PanelView => p != null),
    queue: null, // the attention queue IS super's work queue
    activity: auditActivity(bag, input.role),
    signals: [
      md?.usersTotal != null ? { label: "Users", value: fmtInt(md.usersTotal) } : null,
      md?.aiModelsActive24h != null ? { label: "AI models active (24h)", value: fmtInt(md.aiModelsActive24h) } : null,
      bag.billing && isReadable(bag.billing.state) && bag.billing.data
        ? { label: "Canceled subscriptions", value: fmtInt(bag.billing.data.filter((b) => b.status === "canceled").length), href: "/platform/subscriptions?tab=Canceled" }
        : null,
      bag.curriculum && isReadable(bag.curriculum.state) && bag.curriculum.data
        ? { label: "Curriculum jurisdictions", value: fmtInt(bag.curriculum.data.length), href: "/platform/curriculum-mappings" }
        : null,
      bag.emails && isReadable(bag.emails.state) && bag.emails.data
        ? { label: "Pending emails", value: fmtInt(emailStatusTotal(bag.emails.data, PENDING_EMAIL)), href: "/platform/emails" }
        : null,
      bag.pilots && isReadable(bag.pilots.state) && bag.pilots.data
        ? { label: "Expired pilots", value: fmtInt(bag.pilots.data.filter((p) => p.status === "expired").length), href: "/platform/pilots?tab=Expired" }
        : null,
    ].filter((s): s is SignalRow => s != null),
    quickActions: [{ label: "Provision organization", href: "/platform/provision" }],
  };
}

function buildOps(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  healthAttention(items, bag);
  jobsAttention(items, bag);
  pushUnreadableAttention(items, "metrics", bag.metrics, { consoleLabel: "Overview", href: "/platform/system-health", critical: true });
  pushUnreadableAttention(items, "aiCosts", bag.aiCosts, { consoleLabel: "AI governance", href: "/platform/ai-governance" });

  const m = bag.metrics;
  const md = m && isReadable(m.state) && m.data != null ? m.data : null;

  const kpis: (KpiView | null)[] = [
    servicesKpi(bag),
    countKpi(bag.jobs, {
      id: "jobs-failed", label: "Failed jobs", href: "/platform/jobs?tab=Failed",
      caption: "need a re-run",
    }, (rows: JobRowLike[]) => rows.filter((j) => j.status === "failed").length),
    countKpi(bag.jobs, {
      id: "jobs-running", label: "Running jobs", href: "/platform/jobs",
    }, (rows: JobRowLike[]) => rows.filter((j) => j.status === "running").length),
    m
      ? {
          id: "ai-requests", label: "AI requests",
          value: md?.aiRequests24h == null ? null : fmtInt(md.aiRequests24h),
          periodLabel: "Last 24h",
          state: md?.aiRequests24h == null ? worstState(m.state, "unavailable") : m.state,
          ...provenance(m), href: "/platform/ai-governance",
          caption:
            md?.aiRequests24h === 0
              ? "no requests in this period"
              : md?.aiModelsActive24h != null
                ? `${fmtInt(md.aiModelsActive24h)} models active`
                : undefined,
        }
      : null,
    m
      ? {
          id: "ai-latency", label: "AI avg latency",
          value: md?.aiAvgLatencyMs24h == null ? null : `${fmtInt(md.aiAvgLatencyMs24h)} ms`,
          periodLabel: "Last 24h",
          state: md?.aiAvgLatencyMs24h == null ? worstState(m.state, "unavailable") : m.state,
          ...provenance(m), href: "/platform/ai-governance",
          methodology: "Mean model latency across all AI requests in the trailing 24h (no percentile series exists yet).",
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
    activity: auditActivity(bag, input.role),
    signals: [
      md?.aiModelsActive24h != null ? { label: "AI models active (24h)", value: fmtInt(md.aiModelsActive24h) } : null,
      bag.jobs && isReadable(bag.jobs.state) && bag.jobs.data
        ? { label: "Healthy jobs", value: fmtInt(bag.jobs.data.filter((j) => j.status === "ok").length), href: "/platform/jobs" }
        : null,
      bag.health && isReadable(bag.health.state) && bag.health.data
        ? { label: "Operational services", value: fmtInt(bag.health.data.filter((h) => h.status === "ok").length), href: "/platform/system-health" }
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
    title: "Job queue",
    columns: ["Job", "Schedule", "Last run", "Status"],
    // The jobs console has no per-job record view, so rows carry no record
    // link — the console link (filtered to Failed) is the honest destination.
    identityColumn: 0,
    rows: shown.map((j) => ({
      id: j.id,
      cells: [
        { text: j.name, strong: true },
        { text: j.schedule },
        { text: j.lastRun === "—" ? "—" : utcTime(j.lastRun) },
        { text: j.status, tone: cellTone(j.status) },
      ],
    })),
    totalInRead: rows.length,
    console: { href: "/platform/jobs?tab=Failed", label: "Open jobs console" },
    state: r.state, source: r.source, readAt: r.readAt,
    emptyLabel: "No jobs reported in this read.",
  };
}

function buildFinance(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  billingAttention(items, bag);
  seatsAttention(items, bag);
  pilotAttention(items, bag, readAt, THRESHOLDS.pilotExpiryWatchDays);
  pushUnreadableAttention(items, "couponAnalytics", bag.couponAnalytics, { consoleLabel: "Coupons", href: "/platform/coupons" });
  pushUnreadableAttention(items, "padWaitlist", bag.padWaitlist, { consoleLabel: "Pad waitlist", href: "/platform/pad-waitlist" });
  const ca = bag.couponAnalytics;
  if (ca && isReadable(ca.state) && ca.data) {
    const attempts30 = ca.data.last30Days.reduce((s, d) => s + d.succeeded + d.failed, 0);
    const failed30 = ca.data.last30Days.reduce((s, d) => s + d.failed, 0);
    if (
      attempts30 >= THRESHOLDS.couponFailureMinAttempts &&
      failed30 / Math.max(1, attempts30) >= THRESHOLDS.couponFailureRatioWarn
    ) {
      items.push({
        id: "coupon-failures", severity: "medium", title: "Coupon redemption failures elevated", count: failed30,
        detail: `${failed30} of ${attempts30} attempts failed in the last 30 days.`,
        consoleLabel: "Coupons", source: ca.source, href: "/platform/coupons",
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
      id: "past-due", label: "Past-due accounts", href: "/platform/billing?tab=Past%20due",
    }, (rows: { status: string }[]) => rows.filter((b) => b.status === "past_due").length),
    seatUtilKpi(bag),
    pilots
      ? {
          id: "active-pilots", label: "Active pilots",
          value: pReadable ? fmtInt(active.length) : null,
          caption: pReadable ? `${fmtInt(expiringSoon)} expiring ≤${THRESHOLDS.pilotExpiryWatchDays}d` : undefined,
          periodLabel: SNAPSHOT, state: pilots.state, ...provenance(pilots), href: "/platform/pilots?tab=Active",
        }
      : null,
    ca
      ? {
          id: "redemptions-30d", label: "Coupon redemptions",
          value:
            isReadable(ca.state) && ca.data
              ? fmtInt(ca.data.last30Days.reduce((s, d) => s + d.succeeded, 0))
              : null,
          periodLabel: "Last 30d", state: ca.state, ...provenance(ca), href: "/platform/coupons",
          methodology: "Successful redemptions from the durable ledger over the fixed 30-day window the source reports.",
        }
      : null,
    pw
      ? {
          id: "pad-deposits", label: "Pad deposits held",
          value: pwReadable ? fmtInt(pw.data!.kpis.depositsHeld) : null,
          caption: pwReadable ? `${fmtMoneyCents(pw.data!.kpis.depositValueCents)} held` : undefined,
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
          title: "Past-due accounts",
          columns: ["Tenant", "Plan", "MRR", "Status"],
          identityColumn: 0,
          rows: pastDue.slice(0, 5).map((b, i) => ({
            id: `${b.tenant}-${i}`,
            cells: [
              { text: b.tenant, strong: true },
              { text: b.plan },
              { text: fmtMoney(b.mrr) },
              { text: b.status.replace("_", " "), tone: "warn" as const },
            ],
          })),
          totalInRead: pastDue.length,
          console: { href: "/platform/billing?tab=Past%20due", label: "Open billing" },
          state: r.state, source: r.source, readAt: r.readAt,
          emptyLabel: "No past-due accounts in this read.",
        };
      })()
    : null;

  const redemptionsPanel: PanelView | null = ca
    ? withTrendContract({
        kind: "trend", id: "redemptions", title: "Coupon redemptions",
        unit: "redemptions/day", periodLabel: "Last 30d (fixed by source)",
        format: METRIC_FORMATS.count,
        state: ca.state, ...provenance(ca),
        insight:
          isReadable(ca.state) && ca.data
            ? `${fmtInt(ca.data.totals.succeeded)} lifetime successes, ${fmtInt(ca.data.totals.failed)} failures on the ledger.`
            : "Redemption ledger unreadable.",
        drill: { href: "/platform/coupons", label: "Open coupons" },
        labels: (ca.data?.last30Days ?? []).map((d) => d.day.slice(5)),
        series: [
          { label: "Succeeded", values: (ca.data?.last30Days ?? []).map((d) => d.succeeded) },
          { label: "Failed", values: (ca.data?.last30Days ?? []).map((d) => d.failed) },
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
        ? { label: "Active subscriptions", value: fmtInt(bag.billing.data.filter((b) => b.status === "current").length), href: "/platform/subscriptions" }
        : null,
      bag.billing && isReadable(bag.billing.state) && bag.billing.data
        ? { label: "Canceled subscriptions", value: fmtInt(bag.billing.data.filter((b) => b.status === "canceled").length), href: "/platform/subscriptions?tab=Canceled" }
        : null,
      pwReadable ? { label: "Pad waitlist sign-ups", value: fmtInt(pw!.data!.kpis.signups), href: "/platform/pad-waitlist" } : null,
      pwReadable ? { label: "Deposit value held", value: fmtMoneyCents(pw!.data!.kpis.depositValueCents) } : null,
    ].filter((s): s is SignalRow => s != null),
    quickActions: [],
  };
}

function buildSales(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  pilotAttention(items, bag, readAt, THRESHOLDS.pilotExpirySalesDays);
  pushUnreadableAttention(items, "tenants", bag.tenants, { consoleLabel: "Tenants", href: "/platform/tenants", critical: true });
  const t = bag.tenants;
  const s = bag.seats;
  if (t && isReadable(t.state) && t.data && s && isReadable(s.state) && s.data) {
    const usedByTenant = new Map(s.data.map((row) => [row.tenantId, row.used]));
    const stalling = t.data.filter((x) => x.status === "trial" && (usedByTenant.get(x.id) ?? 0) === 0);
    if (stalling.length > 0) {
      items.push({
        id: "trials-stalling", severity: "medium", title: "Trial tenants with no seats in use", count: stalling.length,
        detail: `${stalling.map((x) => x.name).slice(0, 3).join(", ")}${stalling.length > 3 ? "…" : ""} have not activated.`,
        consoleLabel: "Tenants", source: t.source, href: "/platform/tenants?tab=Trial",
      });
    }
    const over = s.data.filter((row) => row.status === "over");
    if (over.length > 0) {
      items.push({
        id: "seats-over-upsell", severity: "info", title: "Over-capacity tenants (expansion signal)", count: over.length,
        detail: "Usage exceeds the purchased cap — an expansion conversation is warranted.",
        consoleLabel: "Seats", source: s.source, href: "/platform/seats?tab=Over%20capacity",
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
      id: "active-tenants", label: "Active tenants", href: "/platform/tenants?tab=Active",
    }, (rows: { status: string }[]) => rows.filter((x) => x.status === "active").length),
    countKpi(bag.tenants, {
      id: "trials", label: "Trial tenants", href: "/platform/tenants?tab=Trial",
    }, (rows: { status: string }[]) => rows.filter((x) => x.status === "trial").length),
    pilots
      ? {
          id: "active-pilots", label: "Active pilots",
          value: pReadable ? fmtInt(activePilots.length) : null,
          periodLabel: SNAPSHOT, state: pilots.state, ...provenance(pilots), href: "/platform/pilots?tab=Active",
        }
      : null,
    pilots
      ? {
          id: "pilots-expiring", label: "Pilots expiring",
          value: pReadable ? fmtInt(expiring30) : null,
          caption: `within ${THRESHOLDS.pilotExpirySalesDays} days`,
          periodLabel: SNAPSHOT, state: pilots.state, ...provenance(pilots), href: "/platform/pilots?tab=Active",
          status: pReadable && expiring30 > 0 ? "warn" : undefined,
        }
      : null,
    seatUtilKpi(bag),
    t
      ? {
          id: "new-orgs", label: "New organizations",
          value: newOrgs30 == null ? null : fmtInt(newOrgs30),
          periodLabel: "Last 30d", state: t.state, ...provenance(t), href: "/platform/tenants",
          methodology: "Tenants whose created date falls within the trailing 30 days of this read.",
        }
      : null,
  ];

  const pilotQueue: QueueView | null = pilots
    ? {
        title: "Pilot pipeline",
        columns: ["District", "Seats used", "Expires", "Status"],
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
                    label: "Open pilot",
                  },
                }
              : {}),
            cells: [
              { text: p.districtName ?? p.tenantId, strong: true },
              { text: p.seatLimit == null ? fmtInt(p.seatsUsed) : `${fmtInt(p.seatsUsed)} / ${fmtInt(p.seatLimit)}` },
              { text: p.expiresAt ? p.expiresAt.slice(0, 10) : "—" },
              { text: p.status, tone: cellTone(p.status) },
            ],
          })),
        totalInRead: activePilots.length,
        console: { href: "/platform/pilots", label: "Open pilots" },
        state: pilots.state, source: pilots.source, readAt: pilots.readAt,
        emptyLabel: "No active pilots in this read.",
      }
    : null;

  const tenantMixPanel: PanelView | null = t
    ? withBarsContract({
        kind: "bars", id: "tenant-mix", title: "Tenant status",
        unit: "tenants", periodLabel: SNAPSHOT, format: METRIC_FORMATS.count, state: t.state, ...provenance(t),
        insight: tReadable
          ? `${fmtInt(t.data!.filter((x) => x.status === "trial").length)} trials in play.`
          : "Tenant source unreadable.",
        drill: { href: "/platform/tenants", label: "Open tenants" },
        data: [
          { label: "Active", value: tReadable ? t.data!.filter((x) => x.status === "active").length : 0, tone: "ok" },
          { label: "Trial", value: tReadable ? t.data!.filter((x) => x.status === "trial").length : 0, tone: "warn" },
          { label: "Suspended", value: tReadable ? t.data!.filter((x) => x.status === "suspended").length : 0, tone: "danger" },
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
      tReadable ? { label: "Suspended tenants", value: fmtInt(t!.data!.filter((x) => x.status === "suspended").length), href: "/platform/tenants?tab=Suspended" } : null,
      pReadable ? { label: "Expired pilots", value: fmtInt(pilots!.data!.filter((p) => p.status === "expired").length), href: "/platform/pilots?tab=Expired" } : null,
    ] as (SignalRow | null)[]).filter((x): x is SignalRow => x != null),
    quickActions: [{ label: "Provision organization", href: "/platform/provision" }],
  };
}

function buildMarketing(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period } = input;
  const items: AttentionItem[] = [];
  emailAttention(items, bag);
  pushUnreadableAttention(items, "content", bag.content, { consoleLabel: "Content", href: "/platform/content" });
  const c = bag.content;
  if (c && isReadable(c.state) && c.data) {
    const inReview = c.data.filter((x) => x.status === "in_review");
    if (inReview.length > 0) {
      items.push({
        id: "content-review", severity: "medium", title: "Content awaiting review", count: inReview.length,
        detail: `${inReview.map((x) => x.title).slice(0, 3).join(", ")}${inReview.length > 3 ? "…" : ""}.`,
        consoleLabel: "Content", source: c.source, href: "/platform/content?tab=In%20review",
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
          id: "email-delivery-rate", label: "Email delivery rate",
          value: eReadable ? (attempts > 0 ? `${Math.round((sent / attempts) * 100)}%` : null) : null,
          caption: eReadable && attempts === 0 ? "no settled sends in the read" : `${fmtInt(sent)} sent · ${fmtInt(failed)} failed`,
          periodLabel: "Latest outbox read",
          state: eReadable && attempts === 0 ? "empty" : e.state,
          ...provenance(e), href: "/platform/emails",
          methodology: "Sent ÷ (sent + failed) across the whole outbox in the latest read; pending sends are excluded.",
        }
      : null,
    e
      ? {
          id: "emails-failed", label: "Failed emails", href: "/platform/emails?tab=Failed",
          periodLabel: "Latest outbox read",
          value: eReadable ? fmtInt(failed) : null,
          state: e.state,
          ...provenance(e),
        }
      : null,
    countKpi(bag.content, {
      id: "content-review", label: "Content in review", href: "/platform/content?tab=In%20review",
    }, (rows: { status: string }[]) => rows.filter((x) => x.status === "in_review").length),
    countKpi(bag.curriculum, {
      id: "mapping-coverage", label: "Curriculum jurisdictions", href: "/platform/curriculum-mappings",
      caption: "mapped to a framework",
    }, (rows: unknown[]) => rows.length),
  ];

  const contentQueue: QueueView | null = c
    ? (() => {
        const readable = isReadable(c.state) && c.data != null;
        const inReview = readable ? c.data!.filter((x) => x.status === "in_review") : [];
        return {
          title: "Content review queue",
          columns: ["Title", "Owner", "Updated", "Status"],
          identityColumn: 0,
          rows: inReview.slice(0, 5).map((x) => ({
            id: x.id,
            cells: [
              { text: x.title, strong: true },
              { text: x.owner },
              { text: x.updatedAt },
              { text: "in review", tone: "warn" as const },
            ],
          })),
          totalInRead: inReview.length,
          console: { href: "/platform/content?tab=In%20review", label: "Open content" },
          state: c.state, source: c.source, readAt: c.readAt,
          emptyLabel: "Nothing awaiting review in this read.",
        };
      })()
    : null;

  const contentMixPanel: PanelView | null = c
    ? withBarsContract({
        kind: "bars", id: "content-mix", title: "Content pipeline",
        unit: "packs", periodLabel: SNAPSHOT, format: METRIC_FORMATS.count, state: c.state, ...provenance(c),
        insight:
          isReadable(c.state) && c.data
            ? `${fmtInt(c.data.filter((x) => x.status === "published").length)} published, ${fmtInt(c.data.filter((x) => x.status === "in_review").length)} in review.`
            : "Content source unreadable.",
        drill: { href: "/platform/content", label: "Open content" },
        data: [
          { label: "Published", value: c.data?.filter((x) => x.status === "published").length ?? 0, tone: "ok" },
          { label: "In review", value: c.data?.filter((x) => x.status === "in_review").length ?? 0, tone: "warn" },
          { label: "Draft", value: c.data?.filter((x) => x.status === "draft").length ?? 0, tone: "neutral" },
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
      c && isReadable(c.state) && c.data ? { label: "Published packs", value: fmtInt(c.data.filter((x) => x.status === "published").length), href: "/platform/content?tab=Published" } : null,
      c && isReadable(c.state) && c.data ? { label: "Draft packs", value: fmtInt(c.data.filter((x) => x.status === "draft").length), href: "/platform/content?tab=Draft" } : null,
      eReadable ? { label: "Pending emails", value: fmtInt(emailStatusTotal(e!.data!, PENDING_EMAIL)), href: "/platform/emails" } : null,
    ] as (SignalRow | null)[]).filter((x): x is SignalRow => x != null),
    quickActions: [],
  };
}

function buildSecurity(input: BuildInput): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, readAt } = input;
  const items: AttentionItem[] = [];
  securityAttention(items, bag, readAt);
  pushUnreadableAttention(items, "impersonations", bag.impersonations, { consoleLabel: "Impersonation", href: "/platform/impersonation" });
  pushUnreadableAttention(items, "audit", bag.audit, { consoleLabel: "Audit", href: "/platform/audit", critical: true });
  pushUnreadableAttention(items, "aiCosts", bag.aiCosts, { consoleLabel: "AI governance", href: "/platform/ai-governance" });
  const imp = bag.impersonations;
  const impReadable = imp ? isReadable(imp.state) && imp.data != null : false;
  const activeImp = impReadable ? imp!.data!.filter((s) => s.status === "active") : [];
  if (activeImp.length > 0) {
    items.push({
      id: "impersonations-active", severity: "medium", title: "Impersonation sessions active", count: activeImp.length,
      detail: `${activeImp.map((s) => s.actor).slice(0, 2).join(", ")} acting as a customer identity right now.`,
      consoleLabel: "Impersonation", source: imp!.source, href: "/platform/impersonation",
    });
  }
  const ai = bag.aiCosts;
  if (ai && isReadable(ai.state) && ai.data) {
    const exceeded = ai.data.filter((t) => t.exceeded);
    const warned = ai.data.filter((t) => t.warned && !t.exceeded);
    if (exceeded.length > 0) {
      items.push({
        id: "ai-exceeded", severity: "high", title: "Tenants over AI budget", count: exceeded.length,
        detail: `${exceeded.map((t) => t.tenant).slice(0, 3).join(", ")}${exceeded.length > 3 ? "…" : ""} exceeded budget.`,
        consoleLabel: "AI governance", source: ai.source, href: "/platform/ai-governance",
      });
    }
    if (warned.length > 0) {
      items.push({
        id: "ai-warned", severity: "medium", title: "Tenants near AI budget", count: warned.length,
        detail: "Budget warnings active — review before enforcement triggers.",
        consoleLabel: "AI governance", source: ai.source, href: "/platform/ai-governance",
      });
    }
  }

  const sec = bag.security;
  const secReadable = sec ? isReadable(sec.state) && sec.data != null : false;
  const open = secReadable ? sec!.data!.filter((i) => i.status !== "resolved") : [];

  const kpis: (KpiView | null)[] = [
    sec
      ? {
          id: "open-incidents", label: "Open incidents",
          value: secReadable ? fmtInt(open.length) : null,
          caption: secReadable
            ? `${fmtInt(open.filter((i) => i.severity === "critical").length)} critical · ${fmtInt(open.filter((i) => i.severity === "high").length)} high`
            : undefined,
          periodLabel: SNAPSHOT, state: sec.state, ...provenance(sec), href: "/platform/security?tab=Open",
          status: open.some((i) => i.severity === "critical") ? "danger" : open.length > 0 ? "warn" : undefined,
        }
      : null,
    imp
      ? {
          id: "active-impersonations", label: "Active impersonations",
          value: impReadable ? fmtInt(activeImp.length) : null,
          periodLabel: SNAPSHOT, state: imp.state, ...provenance(imp), href: "/platform/impersonation",
          status: activeImp.length > 0 ? "warn" : undefined,
        }
      : null,
    countKpi(bag.audit, {
      id: "audit-failures", label: "Failed audited actions", href: "/platform/audit",
      periodLabel: "Latest audit read", caption: "outcome: failure in the read",
    }, (rows: { outcome: string }[]) => rows.filter((a) => a.outcome === "failure").length),
    ai
      ? {
          id: "ai-flags", label: "AI budget flags",
          value:
            isReadable(ai.state) && ai.data
              ? fmtInt(ai.data.filter((t) => t.warned || t.exceeded).length)
              : null,
          caption:
            isReadable(ai.state) && ai.data
              ? `${fmtInt(ai.data.filter((t) => t.exceeded).length)} exceeded`
              : undefined,
          periodLabel: "Last 24h", state: ai.state, ...provenance(ai), href: "/platform/ai-governance",
          status:
            isReadable(ai.state) && ai.data && ai.data.some((t) => t.exceeded)
              ? "danger"
              : isReadable(ai.state) && ai.data && ai.data.some((t) => t.warned)
                ? "warn"
                : undefined,
        }
      : null,
    countKpi(bag.learners, {
      id: "learners-review", label: "Learners in review", href: "/platform/learners?tab=Needs%20review",
      caption: "in latest directory read",
    }, (rows: { status: string }[]) => rows.filter((l) => l.status === "review").length),
  ];

  const incidentQueue: QueueView | null = sec
    ? {
        title: "Incident queue",
        columns: ["Severity", "Incident", "Opened", "Status"],
        // The incident title (not the severity chip) names the record.
        identityColumn: 1,
        rows: open.slice(0, 5).map((i) => ({
          id: i.id,
          cells: [
            { text: i.severity, tone: cellTone(i.severity) },
            { text: i.title, strong: true },
            { text: i.openedAt ? i.openedAt.slice(0, 10) : "—" },
            { text: i.status, tone: cellTone(i.status) },
          ],
        })),
        totalInRead: open.length,
        console: { href: "/platform/security", label: "Open security ops" },
        state: sec.state, source: sec.source, readAt: sec.readAt,
        emptyLabel: "No open incidents in this read.",
      }
    : null;

  const incidentsPanel: PanelView | null = sec
    ? withBarsContract({
        kind: "bars", id: "incidents-by-severity", title: "Open incidents by severity",
        unit: "incidents", periodLabel: SNAPSHOT, format: METRIC_FORMATS.count, state: sec.state, ...provenance(sec),
        insight: secReadable
          ? open.length === 0
            ? "No open incidents."
            : `${fmtInt(open.length)} open; oldest first response wins.`
          : "Incident source unreadable.",
        drill: { href: "/platform/security", label: "Open security ops" },
        data: (["critical", "high", "medium", "low"] as const).map((s) => ({
          label: s,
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
    activity: auditActivity(bag, input.role),
    signals: ([
      secReadable ? { label: "Resolved incidents (in read)", value: fmtInt(sec!.data!.filter((i) => i.status === "resolved").length), href: "/platform/security?tab=Resolved" } : null,
      impReadable ? { label: "Ended impersonations (in read)", value: fmtInt(imp!.data!.filter((s) => s.status === "ended").length), href: "/platform/impersonation" } : null,
    ] as (SignalRow | null)[]).filter((x): x is SignalRow => x != null),
    quickActions: [],
  };
}

/** Record link into the support case drawer — only for roles that reach the console. */
function supportCaseRecord(role: PlatformRole, caseId: string, period: Period): { record?: QueueRecordLink } {
  if (!canSee(role, "support")) return {};
  const href = recordHref("/platform/support", caseId, { returnTo: overviewReturnPath(period) });
  return href ? { record: { href, label: "Open case" } } : {};
}

function buildSupportLike(input: BuildInput, withImpersonation: boolean): Omit<DashboardViewModel, "snapshot" | "periodAware" | "readOnly"> {
  const { bag, period, operator, role } = input;
  const items: AttentionItem[] = [];
  pushUnreadableAttention(items, "support", bag.support, { consoleLabel: "Support", href: "/platform/support", critical: true });
  pushUnreadableAttention(items, "learners", bag.learners, { consoleLabel: "Learners", href: "/platform/learners" });
  const sp = bag.support;
  const spReadable = sp ? isReadable(sp.state) && sp.data != null : false;
  const rows = spReadable ? sp!.data! : [];
  const openish = rows.filter((r) => r.status === "open" || r.status === "in_progress" || r.status === "escalated");
  const urgentUnassigned = rows.filter((r) => r.priority === "urgent" && !r.assigneeId && r.status !== "resolved" && r.status !== "closed");
  if (urgentUnassigned.length > 0) {
    items.push({
      id: "urgent-unassigned", severity: "high", title: "Urgent cases unassigned", count: urgentUnassigned.length,
      detail: `${urgentUnassigned.map((r) => r.subject).slice(0, 2).join(", ")}${urgentUnassigned.length > 2 ? "…" : ""}.`,
      consoleLabel: "Support", source: sp!.source, href: "/platform/support?tab=Open",
    });
  }
  const escalated = rows.filter((r) => r.status === "escalated");
  if (escalated.length > 0) {
    items.push({
      id: "escalations", severity: "medium", title: "Escalated cases", count: escalated.length,
      detail: "Escalations wait on a platform-side answer.",
      consoleLabel: "Support", source: sp!.source, href: "/platform/support?tab=Escalated",
    });
  }
  const t = bag.tenants;
  if (t && isReadable(t.state) && t.data && spReadable) {
    const suspendedIds = new Set(t.data.filter((x) => x.status === "suspended").map((x) => x.id));
    const affected = openish.filter((r) => r.tenantId && suspendedIds.has(r.tenantId));
    if (affected.length > 0) {
      items.push({
        id: "suspended-with-cases", severity: "medium", title: "Open cases on suspended tenants", count: affected.length,
        detail: "The tenant is suspended — the case may be the reason or the casualty.",
        consoleLabel: "Support", source: sp!.source, href: "/platform/support",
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
          id: "open-cases", label: "Open cases",
          value: spReadable ? fmtInt(openish.length) : null,
          periodLabel: SNAPSHOT, state: sp.state, ...provenance(sp), href: "/platform/support?tab=Open",
        }
      : null,
    countKpi(bag.support, {
      id: "urgent-cases", label: "Urgent cases", href: "/platform/support",
    }, (r: { priority: string; status: string }[]) => r.filter((x) => x.priority === "urgent" && x.status !== "resolved" && x.status !== "closed").length),
    countKpi(bag.support, {
      id: "escalated-cases", label: "Escalated", href: "/platform/support?tab=Escalated",
    }, (r: { status: string }[]) => r.filter((x) => x.status === "escalated").length),
    countKpi(bag.support, {
      id: "unassigned-cases", label: "Unassigned", href: "/platform/support?tab=Open",
    }, (r: { assigneeId: string | null; status: string }[]) => r.filter((x) => !x.assigneeId && x.status !== "resolved" && x.status !== "closed").length),
    countKpi(bag.learners, {
      id: "learners-review", label: "Learners in review", href: "/platform/learners?tab=Needs%20review",
      caption: "in latest directory read",
    }, (r: { status: string }[]) => r.filter((x) => x.status === "review").length),
    imp
      ? {
          id: "own-impersonations", label: "Your active impersonations",
          value: impReadable ? fmtInt(ownActive.length) : null,
          periodLabel: SNAPSHOT, state: imp.state, ...provenance(imp), href: "/platform/impersonation",
          methodology: "Sessions in the impersonation history whose actor matches your operator identity and has not ended.",
        }
      : null,
  ];

  const ticketQueue: QueueView | null = sp
    ? {
        title: "Case queue",
        columns: ["Case", "Tenant", "Priority", "Status"],
        identityColumn: 0,
        rows: [...openish]
          .sort((a, b) => (a.priority === "urgent" ? -1 : 0) - (b.priority === "urgent" ? -1 : 0))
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
              { text: r.priority, tone: cellTone(r.priority) },
              { text: r.status.replace("_", " "), tone: cellTone(r.status) },
            ],
          })),
        totalInRead: openish.length,
        console: { href: "/platform/support", label: "Open support" },
        state: sp.state, source: sp.source, readAt: sp.readAt,
        ...(sp.sourceAsOf ? { sourceAsOf: sp.sourceAsOf } : {}),
        emptyLabel: "No open cases in this read.",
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
      spReadable ? { label: "Resolved cases (in read)", value: fmtInt(rows.filter((r) => r.status === "resolved" || r.status === "closed").length), href: "/platform/support?tab=Resolved" } : null,
    ] as (SignalRow | null)[]).filter((x): x is SignalRow => x != null),
    quickActions: withImpersonation ? [{ label: "Start impersonation", href: "/platform/impersonation" }] : [],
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
  const keys = sourcesForRole(input.role);
  const readOnly = !keys.some((k) => canManage(input.role, SOURCE_NAV[k]));

  // A role that cannot act on a quick action's destination never receives it.
  const quickActions: QuickAction[] = body.quickActions.filter((qa) => {
    if (qa.href.startsWith("/platform/provision")) return canManage(input.role, "provision");
    if (qa.href.startsWith("/platform/impersonation")) return canManage(input.role, "impersonation");
    return true;
  });

  return {
    ...body,
    quickActions,
    periodAware: isPeriodAware(input.role),
    snapshot: snapshotOf(results, input.readAt),
    readOnly,
  };
}
