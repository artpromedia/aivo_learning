/**
 * School / program admin dashboard composition (SPEC §8). Pure.
 */
import { METRIC_FORMATS, isCountable, type AdminSourceResult } from "@aivo/admin-contracts";
import { recordPath } from "./navigation";
import { reviewWindows } from "./review-windows";
import type { SchoolSourceBag } from "./sources/school";
import type { PersonalizationConsentRead, TutorReadinessRead } from "./sources/serve-provenance";
import { CUSTOMER_THRESHOLDS, daysUntil } from "./thresholds";
import type {
  ActivityView,
  AttentionItemView,
  ConsentBucketId,
  ConsentRollupView,
  CustomerAdminDashboardViewModel,
  CustomerAdminScope,
  IntlText,
  KpiView,
  PanelTone,
  PanelView,
  QueueView,
  SignalRowView,
  TutorReadinessGridView,
  TutorReadinessRowView,
  TutorServeState,
} from "./types";
import {
  countOf,
  countValue,
  finalizeAttention,
  finalizeKpis,
  kpiFrom,
  metricOf,
  provenanceOf,
  withCategoryContract,
  withTrendContract,
} from "./view-helpers";

type Body = Omit<
  CustomerAdminDashboardViewModel,
  "snapshot" | "pageHealth" | "incidents" | "lastVerifiedAt" | "sectionCensus" | "independentIepCurrent" | "periodAware" | "periodResolution" | "readOnly" | "role" | "period" | "scope"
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
      ...(unassigned === null ? {} : { metric: metricOf(unassigned) }),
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
      ...reviewWindows(windows?.reviewsOverdue, windows?.reviewsDue30, "schoolIep"),
      label: { key: "admin.dashboard.kpi.iepReviewsDue" },
      value: windows ? (windows.reviewsOverdue + windows.reviewsDue30).toLocaleString("en-US") : null,
      ...(windows ? { metric: metricOf(windows.reviewsOverdue + windows.reviewsDue30) } : {}),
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
  // Service failures are never attention items (WS-B): unreadable
  // sources group into parent operational incidents rendered by the
  // data status banner, not one warning row per source.
  // ------------------------------------------------------------- Panels
  const panels: PanelView[] = [];
  if (bag.lessonActivity) {
    const la = bag.lessonActivity;
    const days = isCountable(la) && la.data.termTrend ? la.data.termTrend : [];
    const hasActivity = isCountable(la) ? la.data.hasLessonActivity : null;
    panels.push(withTrendContract({
      kind: "trend",
      id: "completion-trend",
      title: { key: "admin.dashboard.panel.completionTrend" },
      unit: { key: "admin.dashboard.unit.percentCompleted" },
      format: METRIC_FORMATS.percent,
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
    }));
  }
  if (bag.classHealth) {
    const ch = bag.classHealth;
    const classes = isCountable(ch) ? ch.data : [];
    const byStatus = { on_track: 0, at_risk: 0, needs_support: 0, no_data: 0 };
    for (const c of classes) byStatus[c.status] += 1;
    panels.push(withCategoryContract({
      kind: "bars",
      id: "class-health",
      title: { key: "admin.dashboard.panel.classHealth" },
      unit: { key: "admin.dashboard.unit.classes" },
      format: METRIC_FORMATS.count,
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
    }));
  }
  if (bag.rosterHealth) {
    const rh = bag.rosterHealth;
    const data = isCountable(rh) ? rh.data : null;
    panels.push(withCategoryContract({
      kind: "donut",
      id: "roster-health",
      title: { key: "admin.dashboard.panel.rosterHealth" },
      unit: { key: "admin.dashboard.unit.learners" },
      format: METRIC_FORMATS.count,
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
    }));
  }

  // -------------------------------------------------------------- Queue
  let queue: QueueView | null = null;
  if (bag.schoolIep || bag.classHealth) {
    type Row = QueueView["rows"][number] & { rank: number };
    const rows: Row[] = [];
    if (bag.schoolIep && isCountable(bag.schoolIep) && bag.schoolIep.data.upcomingReviews) {
      for (const r of bag.schoolIep.data.upcomingReviews) {
        // The learner's IEP workspace is the record an IEP review obligation
        // names. It admits school_admin and sped_lead (app/(iep-workspace),
        // lib/iep/workspaceAccess.ts) and every read is re-authorized on the
        // learner relationship server-side (iep-svc lib/authz.ts).
        const href = recordPath("/learners", r.learnerId, "/iep");
        rows.push({
          id: `iep-${r.learnerId}`,
          ...(href ? { href, actionLabel: { key: "admin.dashboard.queue.action.open", params: { name: r.learnerName } } } : {}),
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
          const href = recordPath("/admin/school/classes", c.id);
          rows.push({
            id: `class-${c.id}`,
            ...(href ? { href, actionLabel: { key: "admin.dashboard.queue.action.open", params: { name: c.name } } } : {}),
            rank: 1000, // after every dated review obligation
            cells: [
              { text: c.name, strong: true },
              { textKey: { key: "admin.dashboard.queue.cell.classNeedsSupport" }, tone: "danger" },
              { textKey: { key: "admin.dashboard.queue.cell.learnersAffected", params: { count: c.learners } } },
            ],
          });
        }
        if (!c.teacherName) {
          const href = recordPath("/admin/school/classes", c.id);
          rows.push({
            id: `teacherless-${c.id}`,
            ...(href ? { href, actionLabel: { key: "admin.dashboard.queue.action.open", params: { name: c.name } } } : {}),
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
      identityColumn: 0,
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
      // Per-tutor serve readiness + personalization consent live on the
      // reports console (both are school-scoped rollups of the school's own
      // records) — this is the route to them from the command center.
      { id: "serve-readiness", label: { key: "admin.dashboard.action.serveReadiness" }, href: "/admin/school/reports" },
    ],
    inheritedPolicies: [],
    complianceDetail: null,
  };
}

// ---------------------------------------------------------------------------
// Per-tutor readiness grid (design "School admin" lens)
// ---------------------------------------------------------------------------

/** contentSource values that mean the script was model-generated. */
const GENERATED_SOURCES = new Set(["generated", "generated_reviewed"]);
/** contentSource values that mean an authored template served. */
const AUTHORED_SOURCES = new Set(["authored", "bank", "reviewed_bank", "reviewed_bank_fallback"]);
/** contentSource values that ARE a degraded serve (a generation failed). */
const FALLBACK_SOURCES = new Set(["authored_fallback", "reviewed_bank_fallback"]);

const SERVE_TONE: Record<TutorServeState, PanelTone> = {
  no_recent_sessions: "neutral",
  unstamped: "neutral",
  generated: "ok",
  mixed: "ok",
  authored: "neutral",
  fallback: "warn",
};

/**
 * Derive one tutor's serve state from its aggregate. The ordering is the
 * honesty ordering: absence beats every claim, an unstamped serve is never
 * read as authored, and a single fallback in the window outranks a wall of
 * clean serves (a degraded serve is the fact the principal needs).
 */
export function tutorServeState(agg: {
  sessions: number;
  unstamped: number;
  bySource: Array<{ contentSource: string; count: number }>;
  fallbackReason: string | null;
}): TutorServeState {
  if (agg.sessions === 0) return "no_recent_sessions";
  const stamped = agg.bySource.reduce((sum, s) => sum + s.count, 0);
  if (stamped === 0) return "unstamped";
  const fallback = agg.bySource.some((s) => FALLBACK_SOURCES.has(s.contentSource));
  if (fallback || agg.fallbackReason) return "fallback";
  const generated = agg.bySource.some((s) => GENERATED_SOURCES.has(s.contentSource));
  const authored = agg.bySource.some((s) => AUTHORED_SOURCES.has(s.contentSource));
  if (generated && authored) return "mixed";
  if (generated) return "generated";
  if (authored) return "authored";
  // A stamped enum this build does not classify: say so rather than guess.
  return "unstamped";
}

/**
 * The 14-tutor readiness grid. Every canonical tutor gets a row — the grid is
 * the roster of what the school CAN serve — and a tutor with no sessions in
 * the window carries the "no recent sessions" state, never a fabricated
 * healthy one.
 */
export function buildTutorReadinessGrid(
  result: AdminSourceResult<TutorReadinessRead> | undefined,
  tutors: ReadonlyArray<{ slug: string; name: string; emoji: string; subject: string }>,
): TutorReadinessGridView | null {
  if (!result) return null;
  const data = isCountable(result) ? result.data : null;
  const byTutor = new Map((data?.tutors ?? []).map((t) => [t.tutorSlug, t]));

  const rows: TutorReadinessRowView[] = tutors.map((tutor) => {
    const agg = byTutor.get(tutor.slug);
    const base = agg ?? {
      tutorSlug: tutor.slug,
      sessions: 0,
      unstamped: 0,
      bySource: [] as Array<{ contentSource: string; count: number }>,
      generationModes: [] as string[],
      fallbackReason: null as string | null,
      lastServedAt: null as string | null,
    };
    const state = data === null ? "no_recent_sessions" : tutorServeState(base);
    const modes = base.generationModes.join(" · ");
    const sources = base.bySource.map((s) => s.contentSource).join(" · ");
    const detail: IntlText =
      data === null
        ? { key: "admin.school.serve.detail.notReadable" }
        : state === "no_recent_sessions"
          ? { key: "admin.school.serve.detail.noSessions" }
          : state === "unstamped"
            ? { key: "admin.school.serve.detail.unstamped", params: { sessions: base.sessions } }
            : modes
              ? { key: "admin.school.serve.detail.served", params: { modes, sources } }
              : { key: "admin.school.serve.detail.servedNoMode", params: { sources } };
    return {
      tutorSlug: tutor.slug,
      name: tutor.name,
      emoji: tutor.emoji,
      subject: tutor.subject,
      state,
      statusLabel: { key: `admin.school.serve.state.${state}` },
      tone: SERVE_TONE[state],
      sessions: base.sessions,
      detail,
      bySource: base.bySource,
      fallbackReason: base.fallbackReason,
      lastServedAt: base.lastServedAt,
    };
  });

  return {
    title: { key: "admin.school.serve.gridTitle" },
    scope: SCHOOL_SCOPE,
    period: windowLabel(data?.window.days, "admin.dashboard.period.last30"),
    rows,
    tutorsWithActivity: rows.filter((r) => r.sessions > 0).length,
    state: result.state,
    ...provenanceOf(result),
    footnote: { key: "admin.school.serve.gridFootnote" },
    methodology: { key: "admin.dashboard.methodology.serveProvenance" },
  };
}

// ---------------------------------------------------------------------------
// Personalization-consent roll-up (design "School admin" lens)
// ---------------------------------------------------------------------------

const CONSENT_TONE: Record<ConsentBucketId, PanelTone> = {
  active: "ok",
  pending: "warn",
  declined: "neutral",
};

/**
 * Learner counts by personalization-consent state, from the brain-state
 * approval gate. Small-cell suppression mirrors the served district rollup
 * (services/admin-svc/src/lib/district-adaptive-rollup.ts `suppressSmallCells`):
 * below the threshold the POPULATION stays visible — it is not a sensitive
 * subgroup — and every subgroup count is withheld.
 */
export function buildConsentRollup(
  result: AdminSourceResult<PersonalizationConsentRead> | undefined,
  threshold: number,
): ConsentRollupView | null {
  if (!result) return null;
  const data = isCountable(result) ? result.data : null;
  const population = data === null ? null : data.learnersTotal;
  const suppress = population !== null && population > 0 && population < threshold;
  const buckets: Array<{ id: ConsentBucketId; count: number | null }> = [
    { id: "active", count: data === null ? null : data.active },
    { id: "pending", count: data === null ? null : data.pending },
    { id: "declined", count: data === null ? null : data.declined },
  ];

  return {
    title: { key: "admin.school.consent.title" },
    scope: SCHOOL_SCOPE,
    period: SNAPSHOT_PERIOD,
    rows: buckets.map(({ id, count }) => ({
      id,
      label: { key: `admin.school.consent.bucket.${id}` },
      value: suppress || count === null ? null : count.toLocaleString("en-US"),
      suppressed: suppress,
      tone: CONSENT_TONE[id],
    })),
    learnersTotal: population,
    unclassified: suppress || data === null ? null : data.other,
    suppressedCells: suppress ? buckets.map((b) => b.id) : [],
    smallCellThreshold: threshold,
    state: result.state,
    ...provenanceOf(result),
    note: { key: "admin.school.consent.note" },
    methodology: { key: "admin.dashboard.methodology.personalizationConsent" },
  };
}

/** Compat fallback title from a raw audit action code (client localizes known codes). */
export function humanizeAction(action: string): string {
  const words = action.split(/[._]/).join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export { daysUntil };
