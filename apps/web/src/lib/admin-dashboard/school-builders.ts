/**
 * School / program admin dashboard composition (SPEC §8). Pure.
 */
import { isCountable } from "@aivo/admin-contracts";
import type { SchoolSourceBag } from "./sources/school";
import { CUSTOMER_THRESHOLDS, daysUntil } from "./thresholds";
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
  kpiFrom,
  provenanceOf,
  pushUnreadableAttention,
} from "./view-helpers";

type Body = Omit<
  CustomerAdminDashboardViewModel,
  "snapshot" | "periodAware" | "periodResolution" | "readOnly" | "role" | "period" | "scope"
>;

const SNAPSHOT_PERIOD: IntlText = { key: "admin.dashboard.period.snapshot" };

const WINDOW_LABEL: Record<number, string> = {
  7: "admin.dashboard.period.last7",
  30: "admin.dashboard.period.last30",
  90: "admin.dashboard.period.last90",
};
function windowLabel(days: number | undefined, fallback: string): IntlText {
  if (days !== undefined && WINDOW_LABEL[days]) return { key: WINDOW_LABEL[days] };
  // Calendar-resolved windows (term/year) have no fixed length — say the
  // REAL day count rather than mislabeling it as a canned range.
  if (days !== undefined && days > 0) {
    return { key: "admin.dashboard.period.lastNDays", params: { days } };
  }
  return { key: fallback };
}

const SCHOOL_SCOPE: IntlText = { key: "admin.dashboard.scope.school" };

/** Import job states that mean the job did not finish cleanly. */
const FAILED_IMPORT_STATES = new Set(["failed", "error", "cancelled"]);

export function buildSchoolViewModel(bag: SchoolSourceBag, _scope: CustomerAdminScope): Body {
  // ---------------------------------------------------------------- KPIs
  const learnersKpi = kpiFrom(
    bag.learners,
    {
      id: "learners",
      label: { key: "admin.dashboard.kpi.activeLearners" },
      scope: SCHOOL_SCOPE,
      period: SNAPSHOT_PERIOD,
    },
    (d) => d.total,
  );
  const staffKpi = kpiFrom(
    bag.staff,
    {
      id: "staff",
      label: { key: "admin.dashboard.kpi.staff" },
      scope: SCHOOL_SCOPE,
      period: SNAPSHOT_PERIOD,
      href: "/admin/school/staff",
    },
    (d) => d.total,
  );
  const classesKpi = kpiFrom(
    bag.classes,
    {
      id: "classes",
      label: { key: "admin.dashboard.kpi.classes" },
      scope: SCHOOL_SCOPE,
      period: SNAPSHOT_PERIOD,
      href: "/admin/school/classes",
    },
    (d) => d.total,
  );

  // Lesson completion — the empty-gated percentage (P0-3). A period with no
  // sessions renders the EMPTY state ("No lesson activity in this period"),
  // never 0%.
  let completionKpi: KpiView | null = null;
  if (bag.lessonActivity) {
    const la = bag.lessonActivity;
    const rate = isCountable(la) ? la.data.completionRate : null;
    const hasActivity = isCountable(la) ? la.data.hasLessonActivity : null;
    completionKpi = {
      id: "completion",
      label: { key: "admin.dashboard.kpi.lessonCompletion" },
      value: rate !== null && hasActivity ? `${rate}%` : null,
      caption: isCountable(la) && la.data.sessionsInWindow
        ? { key: "admin.dashboard.kpi.completionCaption", params: { sessions: la.data.sessionsInWindow } }
        : undefined,
      state: hasActivity === false ? "empty" : la.state,
      ...provenanceOf(la),
      methodology: { key: "admin.dashboard.methodology.lessonCompletion" },
      scope: SCHOOL_SCOPE,
      period: windowLabel(isCountable(la) ? la.data.windowDays : undefined, "admin.dashboard.period.last30"),
    };
  }

  // Learners not in any class — real rostering gap.
  let unassignedKpi: KpiView | null = null;
  const unassigned = countOf(bag.rosterHealth, (d) => d.unassigned);
  const rosterTotal = countOf(bag.rosterHealth, (d) => d.total);
  if (bag.rosterHealth) {
    unassignedKpi = {
      id: "unassigned",
      label: { key: "admin.dashboard.kpi.unassignedLearners" },
      value: unassigned === null ? null : unassigned.toLocaleString("en-US"),
      state: bag.rosterHealth.state,
      ...provenanceOf(bag.rosterHealth),
      methodology: { key: "admin.dashboard.methodology.rostering" },
      scope: SCHOOL_SCOPE,
      period: SNAPSHOT_PERIOD,
      href: "/admin/school/classes",
      ...(unassigned !== null && unassigned > 0 ? { status: "warn" as const } : {}),
    };
  }

  // IEP reviews due/overdue — real window COUNTs.
  const windows = bag.schoolIep && isCountable(bag.schoolIep) ? bag.schoolIep.data.windows : null;
  let iepKpi: KpiView | null = null;
  if (bag.schoolIep) {
    iepKpi = {
      id: "iep-reviews",
      label: { key: "admin.dashboard.kpi.iepReviewsDue" },
      value: windows ? (windows.reviewsOverdue + windows.reviewsDue30).toLocaleString("en-US") : null,
      caption: windows
        ? { key: "admin.dashboard.kpi.iepReviewsOverdueCaption", params: { overdue: windows.reviewsOverdue } }
        : undefined,
      state: bag.schoolIep.state,
      ...provenanceOf(bag.schoolIep),
      methodology: { key: "admin.dashboard.methodology.iepReviews" },
      scope: SCHOOL_SCOPE,
      period: SNAPSHOT_PERIOD,
      href: "/admin/school/sped/reviews",
      ...(windows && windows.reviewsOverdue > 0 ? { status: "danger" as const } : {}),
    };
  }

  const kpis = finalizeKpis([learnersKpi, staffKpi, classesKpi, completionKpi, unassignedKpi, iepKpi]);

  // ---------------------------------------------------------- Attention
  const attention: AttentionItemView[] = [];
  if (windows && windows.reviewsOverdue > 0 && bag.schoolIep) {
    attention.push({
      id: "iep-overdue",
      severity: "critical",
      title: { key: "admin.dashboard.attention.iepOverdue", params: { count: windows.reviewsOverdue } },
      impact: { key: "admin.dashboard.attention.iepOverdueImpact" },
      count: windows.reviewsOverdue,
      scope: SCHOOL_SCOPE,
      ...provenanceOf(bag.schoolIep),
      href: "/admin/school/sped/reviews",
      consoleLabel: { key: "admin.nav.spedReviews" },
    });
  }
  if (unassigned !== null && unassigned > 0 && bag.rosterHealth) {
    const share = rosterTotal && rosterTotal > 0 ? unassigned / rosterTotal : 0;
    attention.push({
      id: "unassigned-learners",
      severity: share >= CUSTOMER_THRESHOLDS.unassignedLearnersCriticalShare ? "critical" : "warning",
      title: { key: "admin.dashboard.attention.unassignedLearners", params: { count: unassigned } },
      impact: { key: "admin.dashboard.attention.unassignedLearnersImpact" },
      count: unassigned,
      scope: SCHOOL_SCOPE,
      ...provenanceOf(bag.rosterHealth),
      href: "/admin/school/classes",
      consoleLabel: { key: "admin.nav.classes" },
    });
  }
  if (bag.imports && isCountable(bag.imports)) {
    const latest = bag.imports.data[0];
    if (latest && (FAILED_IMPORT_STATES.has(latest.status) || latest.errors >= CUSTOMER_THRESHOLDS.importErrorWarnCount)) {
      attention.push({
        id: "import-issues",
        severity: FAILED_IMPORT_STATES.has(latest.status) ? "warning" : "notice",
        title: FAILED_IMPORT_STATES.has(latest.status)
          ? { key: "admin.dashboard.attention.importFailed" }
          : { key: "admin.dashboard.attention.importErrors", params: { count: latest.errors } },
        impact: { key: "admin.dashboard.attention.importImpact", params: { jobId: latest.jobId } },
        scope: SCHOOL_SCOPE,
        source: bag.imports.source,
        readAt: bag.imports.readAt,
        sourceAsOf: latest.createdAt,
        href: "/admin/school/import",
        consoleLabel: { key: "admin.nav.learnerImport" },
      });
    }
  }
  if (windows && windows.reviewsDue7 > 0 && bag.schoolIep) {
    attention.push({
      id: "iep-due-soon",
      severity: "notice",
      title: { key: "admin.dashboard.attention.iepDue7", params: { count: windows.reviewsDue7 } },
      impact: { key: "admin.dashboard.attention.iepDueSoonImpact" },
      count: windows.reviewsDue7,
      scope: SCHOOL_SCOPE,
      ...provenanceOf(bag.schoolIep),
      href: "/admin/school/sped/reviews",
      consoleLabel: { key: "admin.nav.spedReviews" },
    });
  }
  const consoleFor: Record<string, { href: string; label: IntlText }> = {
    learners: { href: "/admin/school/classes", label: { key: "admin.nav.classes" } },
    staff: { href: "/admin/school/staff", label: { key: "admin.nav.staff" } },
    classes: { href: "/admin/school/classes", label: { key: "admin.nav.classes" } },
    lessonActivity: { href: "/admin/school/reports", label: { key: "admin.nav.reports" } },
    classHealth: { href: "/admin/school/classes", label: { key: "admin.nav.classes" } },
    rosterHealth: { href: "/admin/school/import", label: { key: "admin.nav.learnerImport" } },
    imports: { href: "/admin/school/import", label: { key: "admin.nav.learnerImport" } },
    schoolIep: { href: "/admin/school/sped", label: { key: "admin.nav.sped" } },
    interventions: { href: "/admin/school/sped/interventions", label: { key: "admin.nav.spedInterventions" } },
    consent: { href: "/admin/school/sped", label: { key: "admin.nav.sped" } },
    caseload: { href: "/admin/school/sped/caseload", label: { key: "admin.nav.spedCaseload" } },
    schoolSummary: { href: "/admin/settings", label: { key: "admin.nav.settings" } },
  };
  for (const [key, result] of Object.entries(bag)) {
    const dest = consoleFor[key];
    if (dest) pushUnreadableAttention(attention, key, result, { ...dest, scope: SCHOOL_SCOPE, consoleLabel: dest.label });
  }

  // ------------------------------------------------------------- Panels
  const panels: PanelView[] = [];
  if (bag.lessonActivity) {
    const la = bag.lessonActivity;
    const days = isCountable(la) && la.data.termTrend ? la.data.termTrend : [];
    const hasActivity = isCountable(la) ? la.data.hasLessonActivity : null;
    panels.push({
      kind: "trend",
      id: "completion-trend",
      title: { key: "admin.dashboard.panel.completionTrend" },
      unit: { key: "admin.dashboard.unit.percentCompleted" },
      period: windowLabel(isCountable(la) ? la.data.windowDays : undefined, "admin.dashboard.period.last30"),
      scope: SCHOOL_SCOPE,
      state: hasActivity === false ? "empty" : la.state,
      ...provenanceOf(la),
      labels: days.map((d) => d.day),
      series: [{ label: { key: "admin.dashboard.series.completion" }, values: days.map((d) => d.completionRate) }],
      observations: days.map((d) => d.sessions),
      insight: !isCountable(la)
        ? { key: "admin.dashboard.insight.notReadable" }
        : hasActivity
          ? { key: "admin.dashboard.insight.completionTrend", params: { sessions: la.data.sessionsInWindow ?? 0 } }
          : { key: "admin.dashboard.insight.noLessonActivity" },
      drill: { href: "/admin/school/reports", label: { key: "admin.nav.reports" } },
      methodology: { key: "admin.dashboard.methodology.lessonCompletion" },
    });
  }
  if (bag.classHealth) {
    const ch = bag.classHealth;
    const classes = isCountable(ch) ? ch.data : [];
    const byStatus = { on_track: 0, at_risk: 0, needs_support: 0, no_data: 0 };
    for (const c of classes) byStatus[c.status] += 1;
    panels.push({
      kind: "bars",
      id: "class-health",
      title: { key: "admin.dashboard.panel.classHealth" },
      unit: { key: "admin.dashboard.unit.classes" },
      period: SNAPSHOT_PERIOD,
      scope: SCHOOL_SCOPE,
      state: ch.state,
      ...provenanceOf(ch),
      ...(ch.missingSources ? { missingSources: ch.missingSources } : {}),
      data: [
        { label: { key: "admin.school.classStatus.onTrack" } as IntlText, value: byStatus.on_track, tone: "ok" },
        { label: { key: "admin.school.classStatus.atRisk" } as IntlText, value: byStatus.at_risk, tone: "warn" },
        { label: { key: "admin.school.classStatus.needsSupport" } as IntlText, value: byStatus.needs_support, tone: "danger" },
        { label: { key: "admin.dashboard.label.noData" } as IntlText, value: byStatus.no_data, tone: "neutral" },
      ],
      insight: !isCountable(ch)
        ? { key: "admin.dashboard.insight.notReadable" }
        : byStatus.needs_support > 0
          ? { key: "admin.dashboard.insight.classesNeedSupport", params: { count: byStatus.needs_support } }
          : { key: "admin.dashboard.insight.classesHealthy" },
      drill: { href: "/admin/school/classes", label: { key: "admin.nav.classes" } },
      methodology: { key: "admin.dashboard.methodology.classHealth" },
    });
  }
  if (bag.rosterHealth) {
    const rh = bag.rosterHealth;
    const data = isCountable(rh) ? rh.data : null;
    panels.push({
      kind: "donut",
      id: "roster-health",
      title: { key: "admin.dashboard.panel.rosterHealth" },
      unit: { key: "admin.dashboard.unit.learners" },
      period: SNAPSHOT_PERIOD,
      scope: SCHOOL_SCOPE,
      state: data && data.total === 0 ? "empty" : rh.state,
      ...provenanceOf(rh),
      ...(rh.missingSources ? { missingSources: rh.missingSources } : {}),
      slices: data
        ? [
            { label: { key: "admin.dashboard.label.inClasses" } as IntlText, value: data.complete },
            { label: { key: "admin.dashboard.label.unassigned" } as IntlText, value: data.unassigned },
          ]
        : [],
      centerLabel: { key: "admin.dashboard.unit.learners" },
      insight: !data
        ? { key: "admin.dashboard.insight.notReadable" }
        : data.unassigned > 0
          ? { key: "admin.dashboard.insight.unassigned", params: { count: data.unassigned } }
          : { key: "admin.dashboard.insight.allRostered" },
      drill: { href: "/admin/school/import", label: { key: "admin.nav.learnerImport" } },
      methodology: { key: "admin.dashboard.methodology.rostering" },
    });
  }

  // -------------------------------------------------------------- Queue
  let queue: QueueView | null = null;
  if (bag.schoolIep || bag.classHealth) {
    type Row = { id: string; href?: string; cells: QueueView["rows"][number]["cells"]; rank: number };
    const rows: Row[] = [];
    if (bag.schoolIep && isCountable(bag.schoolIep) && bag.schoolIep.data.upcomingReviews) {
      for (const r of bag.schoolIep.data.upcomingReviews) {
        rows.push({
          id: `iep-${r.learnerId}`,
          href: "/admin/school/sped/reviews",
          rank: r.daysUntilReview,
          cells: [
            { text: r.learnerName, strong: true },
            {
              textKey: r.overdue
                ? { key: "admin.dashboard.queue.cell.reviewOverdue", params: { days: Math.abs(r.daysUntilReview) } }
                : { key: "admin.dashboard.queue.cell.reviewDue", params: { days: r.daysUntilReview } },
              tone: r.overdue ? "danger" : r.daysUntilReview <= 7 ? "warn" : "neutral",
            },
            { textKey: { key: "admin.dashboard.queue.cell.obligationIep" } },
          ],
        });
      }
    }
    if (bag.classHealth && isCountable(bag.classHealth)) {
      for (const c of bag.classHealth.data) {
        if (c.status === "needs_support") {
          rows.push({
            id: `class-${c.id}`,
            href: `/admin/school/classes/${c.id}`,
            rank: 1000, // after every dated review obligation
            cells: [
              { text: c.name, strong: true },
              { textKey: { key: "admin.dashboard.queue.cell.classNeedsSupport" }, tone: "danger" },
              { textKey: { key: "admin.dashboard.queue.cell.learnersAffected", params: { count: c.learners } } },
            ],
          });
        }
        if (!c.teacherName) {
          rows.push({
            id: `teacherless-${c.id}`,
            href: `/admin/school/classes/${c.id}`,
            rank: 500,
            cells: [
              { text: c.name, strong: true },
              { textKey: { key: "admin.dashboard.queue.cell.noTeacher" }, tone: "warn" },
              { textKey: { key: "admin.dashboard.queue.cell.learnersAffected", params: { count: c.learners } } },
            ],
          });
        }
      }
    }
    rows.sort((a, b) => a.rank - b.rank);
    const anchor = bag.schoolIep ?? bag.classHealth!;
    queue = {
      title: { key: "admin.dashboard.queue.titleSchool" },
      columns: [
        { key: "admin.dashboard.queue.col.learnerOrClass" },
        { key: "admin.dashboard.queue.col.issue" },
        { key: "admin.dashboard.queue.col.detail" },
      ],
      rows: rows.slice(0, 5).map(({ rank: _rank, ...row }) => row),
      totalInRead: rows.length,
      console: { href: "/admin/school/sped/reviews", label: { key: "admin.nav.spedReviews" } },
      state: anchor.state,
      ...provenanceOf(anchor),
      emptyLabel: { key: "admin.dashboard.queue.emptySchool" },
    };
  }

  // ------------------------------------------------------------- Signals
  const signals: SignalRowView[] = [];
  if (bag.learners && isCountable(bag.learners) && bag.learners.data.supportBreakdown) {
    for (const s of bag.learners.data.supportBreakdown) {
      signals.push({
        id: `support-${s.label}`,
        label: { key: `admin.dashboard.signal.support.${s.label.toLowerCase().replace(/[^a-z]+/g, "-")}` },
        value: s.count.toLocaleString("en-US"),
        state: bag.learners.state,
      });
    }
  }
  if (bag.consent) {
    signals.push({
      id: "consent-active",
      label: { key: "admin.dashboard.signal.consentActive" },
      value: countValue(bag.consent, (d) => d.activeTotal),
      state: bag.consent.state,
      href: "/admin/school/sped",
    });
  }
  if (bag.interventions) {
    signals.push({
      id: "interventions",
      label: { key: "admin.dashboard.signal.activeInterventions" },
      value: countValue(bag.interventions, (d) => d.activeTotal),
      state: bag.interventions.state,
      href: "/admin/school/sped/interventions",
    });
  }
  if (bag.classes) {
    signals.push({
      id: "new-classes",
      label: { key: "admin.dashboard.signal.newClasses30d" },
      value: countValue(bag.classes, (d) => d.new30d),
      state: bag.classes.state,
    });
  }

  // Audited activity — a REAL read over the hash-chained admin_audit_log,
  // school-scoped (redesign follow-up; the feed is no longer absent).
  let activity: ActivityView | null = null;
  if (bag.auditActivity) {
    const act = bag.auditActivity;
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
    quickActions: [
      { id: "import-roster", label: { key: "admin.dashboard.action.importRoster" }, href: "/admin/school/import" },
      { id: "manage-classes", label: { key: "admin.dashboard.action.manageClasses" }, href: "/admin/school/classes" },
    ],
    inheritedPolicies: [],
    complianceDetail: null,
  };
}

/** Compat fallback title from a raw audit action code (client localizes known codes). */
export function humanizeAction(action: string): string {
  const words = action.split(/[._]/).join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export { daysUntil };
