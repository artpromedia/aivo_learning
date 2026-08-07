/**
 * SPED Lead dashboard composition (SPEC §8) — a DISTINCT role composition,
 * not the principal dashboard with buttons hidden. Pure.
 *
 * Every widget here derives from SPED-authorized sources only; the source
 * module cannot even express fetching principal consoles (imports, staff
 * management, integrations).
 */
import { isCountable } from "@aivo/admin-contracts";
import type { SpedSourceBag } from "./sources/sped";
import { humanizeAction } from "./school-builders";
import type {
  ActivityView,
  AttentionItemView,
  CustomerAdminDashboardViewModel,
  CustomerAdminScope,
  IntlText,
  KpiView,
  PanelView,
  QueueView,
  SignalRowView,
} from "./types";
import {
  countOf,
  countValue,
  finalizeAttention,
  finalizeKpis,
  provenanceOf,
  pushUnreadableAttention,
} from "./view-helpers";

type Body = Omit<
  CustomerAdminDashboardViewModel,
  "snapshot" | "periodAware" | "periodResolution" | "readOnly" | "role" | "period" | "scope"
>;

const SNAPSHOT_PERIOD: IntlText = { key: "admin.dashboard.period.snapshot" };
const CASELOAD_SCOPE: IntlText = { key: "admin.dashboard.scope.caseload" };

export function buildSpedViewModel(bag: SpedSourceBag, _scope: CustomerAdminScope): Body {
  const windows =
    bag.reviewDeadlines && isCountable(bag.reviewDeadlines) ? bag.reviewDeadlines.data.windows : null;

  // ---------------------------------------------------------------- KPIs
  const mkWindowKpi = (
    id: string,
    labelKey: string,
    value: number | null,
    opts: { status?: "warn" | "danger"; href?: string; caption?: IntlText } = {},
  ): KpiView | null => {
    if (!bag.reviewDeadlines) return null;
    return {
      id,
      label: { key: labelKey },
      value: value === null ? null : value.toLocaleString("en-US"),
      state: bag.reviewDeadlines.state,
      ...provenanceOf(bag.reviewDeadlines),
      methodology: { key: "admin.dashboard.methodology.iepReviews" },
      scope: CASELOAD_SCOPE,
      period: SNAPSHOT_PERIOD,
      ...(opts.href ? { href: opts.href } : {}),
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.caption ? { caption: opts.caption } : {}),
    };
  };

  const activeIepsKpi = mkWindowKpi("active-ieps", "admin.dashboard.kpi.activeIeps", windows?.activeIeps ?? null, {
    href: "/admin/school/sped",
  });
  const overdueKpi = mkWindowKpi(
    "overdue-reviews",
    "admin.dashboard.kpi.overdueReviews",
    windows?.reviewsOverdue ?? null,
    {
      href: "/admin/school/sped/reviews",
      ...(windows && windows.reviewsOverdue > 0 ? { status: "danger" as const } : {}),
    },
  );
  const due7Kpi = mkWindowKpi("due-7", "admin.dashboard.kpi.due7", windows?.reviewsDue7 ?? null, {
    href: "/admin/school/sped/reviews",
    ...(windows && windows.reviewsDue7 > 0 ? { status: "warn" as const } : {}),
  });
  const due30Kpi = mkWindowKpi("due-30", "admin.dashboard.kpi.due30", windows?.reviewsDue30 ?? null, {
    href: "/admin/school/sped/reviews",
  });

  let caseloadKpi: KpiView | null = null;
  if (bag.caseload) {
    const therapists = isCountable(bag.caseload) ? bag.caseload.data.byTherapist.length : null;
    caseloadKpi = {
      id: "caseload",
      label: { key: "admin.dashboard.kpi.activeCaseload" },
      value: countValue(bag.caseload, (d) => d.totalActive),
      caption:
        therapists !== null
          ? { key: "admin.dashboard.kpi.caseloadCaption", params: { therapists } }
          : undefined,
      state: bag.caseload.state,
      ...provenanceOf(bag.caseload),
      scope: CASELOAD_SCOPE,
      period: SNAPSHOT_PERIOD,
      href: "/admin/school/sped/caseload",
    };
  }

  // Consent gaps — the SPEC's sixth SPED KPI, now backed by a REAL
  // unbounded COUNT (finalised-IEP learners with no active consent).
  let consentGapsKpi: KpiView | null = null;
  if (bag.consent) {
    const gaps = countOf(bag.consent, (d) => d.consentGapCount);
    consentGapsKpi = {
      id: "consent-gaps",
      label: { key: "admin.dashboard.kpi.consentGaps" },
      value: gaps === null ? null : gaps.toLocaleString("en-US"),
      state: bag.consent.state,
      ...provenanceOf(bag.consent),
      methodology: { key: "admin.dashboard.methodology.consentGaps" },
      scope: CASELOAD_SCOPE,
      period: SNAPSHOT_PERIOD,
      href: "/admin/school/sped",
      ...(gaps !== null && gaps > 0 ? { status: "warn" as const } : {}),
    };
  }

  const kpis = finalizeKpis([activeIepsKpi, overdueKpi, due7Kpi, due30Kpi, caseloadKpi, consentGapsKpi]);

  // ---------------------------------------------------------- Attention
  const attention: AttentionItemView[] = [];
  const reviews =
    bag.reviewDeadlines && isCountable(bag.reviewDeadlines) ? bag.reviewDeadlines.data.upcomingReviews : null;
  if (windows && windows.reviewsOverdue > 0 && bag.reviewDeadlines) {
    const oldest = reviews?.find((r) => r.overdue);
    attention.push({
      id: "reviews-overdue",
      severity: "critical",
      title: { key: "admin.dashboard.attention.iepOverdue", params: { count: windows.reviewsOverdue } },
      impact: oldest
        ? { key: "admin.dashboard.attention.iepOverdueOldest", params: { days: Math.abs(oldest.daysUntilReview) } }
        : { key: "admin.dashboard.attention.iepOverdueImpact" },
      count: windows.reviewsOverdue,
      scope: CASELOAD_SCOPE,
      ...provenanceOf(bag.reviewDeadlines),
      href: "/admin/school/sped/reviews",
      consoleLabel: { key: "admin.nav.spedReviews" },
    });
  }
  if (windows && windows.reviewsDue7 > 0 && bag.reviewDeadlines) {
    attention.push({
      id: "reviews-due-7",
      severity: "warning",
      title: { key: "admin.dashboard.attention.iepDue7", params: { count: windows.reviewsDue7 } },
      impact: { key: "admin.dashboard.attention.iepDueSoonImpact" },
      count: windows.reviewsDue7,
      scope: CASELOAD_SCOPE,
      ...provenanceOf(bag.reviewDeadlines),
      href: "/admin/school/sped/reviews",
      consoleLabel: { key: "admin.nav.spedReviews" },
    });
  }
  if (bag.consent && isCountable(bag.consent) && bag.consent.data.consentGapCount > 0) {
    attention.push({
      id: "consent-gaps",
      severity: "warning",
      title: { key: "admin.dashboard.attention.consentGaps", params: { count: bag.consent.data.consentGapCount } },
      impact: { key: "admin.dashboard.attention.consentGapsImpact" },
      count: bag.consent.data.consentGapCount,
      scope: CASELOAD_SCOPE,
      ...provenanceOf(bag.consent),
      href: "/admin/school/sped",
      consoleLabel: { key: "admin.nav.sped" },
    });
  }
  if (bag.consent && isCountable(bag.consent) && bag.consent.data.revokedTotal > 0) {
    attention.push({
      id: "consent-revoked",
      severity: "notice",
      title: { key: "admin.dashboard.attention.consentRevoked", params: { count: bag.consent.data.revokedTotal } },
      impact: { key: "admin.dashboard.attention.consentRevokedImpact" },
      count: bag.consent.data.revokedTotal,
      scope: CASELOAD_SCOPE,
      ...provenanceOf(bag.consent),
      href: "/admin/school/sped",
      consoleLabel: { key: "admin.nav.sped" },
    });
  }
  const consoleFor: Record<string, { href: string; label: IntlText }> = {
    reviewDeadlines: { href: "/admin/school/sped/reviews", label: { key: "admin.nav.spedReviews" } },
    activeIeps: { href: "/admin/school/sped", label: { key: "admin.nav.sped" } },
    caseload: { href: "/admin/school/sped/caseload", label: { key: "admin.nav.spedCaseload" } },
    interventions: { href: "/admin/school/sped/interventions", label: { key: "admin.nav.spedInterventions" } },
    consent: { href: "/admin/school/sped", label: { key: "admin.nav.sped" } },
    spedClasses: { href: "/admin/school/classes", label: { key: "admin.nav.classes" } },
    schoolSummary: { href: "/admin/school/sped", label: { key: "admin.nav.sped" } },
  };
  const seen = new Set<string>();
  for (const [key, result] of Object.entries(bag)) {
    if (!result || seen.has(result.source)) continue;
    seen.add(result.source);
    const dest = consoleFor[key];
    if (dest) pushUnreadableAttention(attention, key, result, { ...dest, scope: CASELOAD_SCOPE, consoleLabel: dest.label });
  }

  // ------------------------------------------------------------- Panels
  const panels: PanelView[] = [];
  if (bag.reviewDeadlines) {
    const rd = bag.reviewDeadlines;
    panels.push({
      kind: "bars",
      id: "review-distribution",
      title: { key: "admin.dashboard.panel.reviewDistribution" },
      unit: { key: "admin.dashboard.unit.reviews" },
      period: { key: "admin.dashboard.period.next120" },
      scope: CASELOAD_SCOPE,
      state: windows && windows.reviewsDue120 + windows.reviewsOverdue === 0 && rd.state === "ok" ? "empty" : rd.state,
      ...provenanceOf(rd),
      data: windows
        ? [
            { label: { key: "admin.dashboard.label.overdue" } as IntlText, value: windows.reviewsOverdue, tone: "danger" },
            { label: { key: "admin.dashboard.label.due7" } as IntlText, value: windows.reviewsDue7, tone: "warn" },
            {
              label: { key: "admin.dashboard.label.due8to30" } as IntlText,
              value: Math.max(0, windows.reviewsDue30 - windows.reviewsDue7),
              tone: "neutral",
            },
            {
              label: { key: "admin.dashboard.label.due31to120" } as IntlText,
              value: Math.max(0, windows.reviewsDue120 - windows.reviewsDue30),
              tone: "ok",
            },
          ]
        : [],
      insight: !windows
        ? { key: "admin.dashboard.insight.notReadable" }
        : windows.reviewsOverdue > 0
          ? { key: "admin.dashboard.insight.reviewsOverdue", params: { count: windows.reviewsOverdue } }
          : { key: "admin.dashboard.insight.reviewsOnTrack" },
      drill: { href: "/admin/school/sped/reviews", label: { key: "admin.nav.spedReviews" } },
      methodology: { key: "admin.dashboard.methodology.iepReviews" },
    });
  }
  if (bag.caseload) {
    const cl = bag.caseload;
    const rows = isCountable(cl) ? cl.data.byTherapist.slice(0, 5) : [];
    const totalTherapists = isCountable(cl) ? cl.data.byTherapist.length : 0;
    panels.push({
      kind: "bars",
      id: "caseload-by-therapist",
      title: { key: "admin.dashboard.panel.caseloadByTherapist" },
      unit: { key: "admin.dashboard.unit.learners" },
      period: SNAPSHOT_PERIOD,
      scope: CASELOAD_SCOPE,
      state: cl.state,
      ...provenanceOf(cl),
      data: rows.map((r) => ({
        label: r.therapistName ? { raw: r.therapistName } : ({ key: "admin.dashboard.label.unnamedTherapist" } as IntlText),
        value: r.activeLearnerCount,
      })),
      // Truncation truth (SPEC Phase 3): the preview names its bounds and
      // where the full paginated list lives. When the unbounded total itself
      // could not be read, the insight names the therapists only — a missing
      // count is never rendered as a fabricated 0.
      insight:
        isCountable(cl) && cl.data.totalActive !== null
          ? {
              key: cl.data.truncated
                ? "admin.dashboard.insight.caseloadTruncated"
                : "admin.dashboard.insight.caseload",
              params: {
                shown: Math.min(5, totalTherapists),
                therapists: totalTherapists,
                total: cl.data.totalActive,
              },
            }
          : isCountable(cl)
            ? {
                key: "admin.dashboard.insight.caseloadNoTotal",
                params: { shown: Math.min(5, totalTherapists), therapists: totalTherapists },
              }
            : { key: "admin.dashboard.insight.noObservations" },
      drill: { href: "/admin/school/sped/caseload", label: { key: "admin.nav.spedCaseload" } },
      methodology: { key: "admin.dashboard.methodology.caseload" },
    });
  }
  if (bag.interventions) {
    const iv = bag.interventions;
    const tiers = isCountable(iv) ? iv.data.byTier : [];
    panels.push({
      kind: "bars",
      id: "interventions-by-tier",
      title: { key: "admin.dashboard.panel.interventionsByTier" },
      unit: { key: "admin.dashboard.unit.interventions" },
      period: SNAPSHOT_PERIOD,
      scope: CASELOAD_SCOPE,
      state: iv.state,
      ...provenanceOf(iv),
      data: tiers.map((t) => ({
        label: { key: "admin.dashboard.label.tier", params: { tier: t.tier } } as IntlText,
        value: t.count,
      })),
      insight: isCountable(iv)
        ? iv.data.truncated
          ? {
              key: "admin.dashboard.insight.interventionsTruncated",
              params: { inHistogram: iv.data.inHistogram, total: iv.data.activeTotal },
            }
          : { key: "admin.dashboard.insight.interventions", params: { total: iv.data.activeTotal } }
        : { key: "admin.dashboard.insight.noObservations" },
      drill: { href: "/admin/school/sped/interventions", label: { key: "admin.nav.spedInterventions" } },
    });
  }

  // -------------------------------------------------------------- Queue
  let queue: QueueView | null = null;
  if (bag.reviewDeadlines) {
    const rd = bag.reviewDeadlines;
    const rows = reviews ?? [];
    const totalObligations = windows ? windows.reviewsOverdue + windows.reviewsDue120 : rows.length;
    queue = {
      title: { key: "admin.dashboard.queue.titleSped" },
      columns: [
        { key: "admin.dashboard.queue.col.learner" },
        { key: "admin.dashboard.queue.col.obligation" },
        { key: "admin.dashboard.queue.col.due" },
      ],
      rows: rows.slice(0, 5).map((r) => ({
        id: r.learnerId,
        href: "/admin/school/sped/reviews",
        cells: [
          { text: r.learnerName, strong: true },
          { textKey: { key: "admin.dashboard.queue.cell.obligationIep" } },
          {
            textKey: r.overdue
              ? { key: "admin.dashboard.queue.cell.reviewOverdue", params: { days: Math.abs(r.daysUntilReview) } }
              : { key: "admin.dashboard.queue.cell.reviewDue", params: { days: r.daysUntilReview } },
            tone: r.overdue ? "danger" : r.daysUntilReview <= 7 ? "warn" : "neutral",
          },
        ],
      })),
      // "Showing N of M": M is the REAL unbounded obligation count; the
      // preview list is capped server-side, and that cap is named.
      totalInRead: totalObligations,
      aggregationPartial: rows.length < totalObligations,
      console: { href: "/admin/school/sped/reviews", label: { key: "admin.nav.spedReviews" } },
      state: rd.state,
      ...provenanceOf(rd),
      emptyLabel: { key: "admin.dashboard.queue.emptySped" },
    };
  }

  // ------------------------------------------------------------- Signals
  const signals: SignalRowView[] = [];
  if (bag.consent) {
    signals.push({
      id: "consent-active",
      label: { key: "admin.dashboard.signal.consentActive" },
      value: countValue(bag.consent, (d) => d.activeTotal),
      state: bag.consent.state,
      href: "/admin/school/sped",
    });
    signals.push({
      id: "consent-revoked",
      label: { key: "admin.dashboard.signal.consentRevoked" },
      value: countValue(bag.consent, (d) => d.revokedTotal),
      state: bag.consent.state,
      href: "/admin/school/sped",
    });
  }
  if (bag.spedClasses) {
    signals.push({
      id: "iep-classes",
      label: { key: "admin.dashboard.signal.classesWithIeps" },
      value: countValue(bag.spedClasses, (d) => d.length),
      state: bag.spedClasses.state,
      href: "/admin/school/classes",
    });
  }
  if (bag.interventions) {
    signals.push({
      id: "interventions-total",
      label: { key: "admin.dashboard.signal.activeInterventions" },
      value: countValue(bag.interventions, (d) => d.activeTotal),
      state: bag.interventions.state,
      href: "/admin/school/sped/interventions",
    });
  }
  if (bag.activeIeps) {
    signals.push({
      id: "active-goals",
      label: { key: "admin.dashboard.signal.activeIepGoals" },
      value: countValue(bag.activeIeps, (d) => d.activeIepGoals),
      state: bag.activeIeps.state,
    });
  }

  // Own audited actions — REAL read over admin_audit_log, narrowed to the
  // SPED lead's own rows at the query (redesign follow-up).
  let activity: ActivityView | null = null;
  if (bag.spedActivity) {
    const act = bag.spedActivity;
    activity = {
      rows: (isCountable(act) ? act.data : []).map((r) => ({
        id: r.id,
        action: r.action,
        fallbackTitle: humanizeAction(r.action),
        subtitle: r.resourceType,
        actorName: r.actorEmail,
        at: r.createdAt,
      })),
      state: act.state,
      ...provenanceOf(act),
    };
  }

  return {
    attention: finalizeAttention(attention),
    allClear: attention.length === 0,
    kpis,
    panels,
    queue,
    activity,
    signals,
    // Read-only role: every "action" is a drill-down to an authorized console.
    quickActions: [
      { id: "reviews", label: { key: "admin.dashboard.action.openReviews" }, href: "/admin/school/sped/reviews" },
      { id: "caseload", label: { key: "admin.dashboard.action.openCaseload" }, href: "/admin/school/sped/caseload" },
    ],
    inheritedPolicies: [],
    complianceDetail: null,
  };
}
