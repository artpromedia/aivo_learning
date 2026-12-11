/**
 * District / sponsor-organization dashboard composition (SPEC §8).
 * Pure: bag in, view model body out. orgKind only changes TERMINOLOGY keys
 * (label substitution), never the composition — one interface, no fork.
 */
import { METRIC_FORMATS, ageBetween, isCountable, pctOf, worstState, type AcademicPeriod, type AdminSourceResult } from "@aivo/admin-contracts";
import { recordPath } from "./navigation";
import { reviewWindows } from "./review-windows";
import type { DistrictSourceBag } from "./sources/district";
import type { LessonCertificationRead, ScorecardIdentity } from "./sources/lesson-certification-verify";
import { CUSTOMER_THRESHOLDS } from "./thresholds";
import type {
  ActivityView,
  AttentionItemView,
  CertificationFieldId,
  ContentCertificationView,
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
function windowLabel(days: number | undefined, fallback: IntlText): IntlText {
  if (days !== undefined && WINDOW_LABEL[days]) return { key: WINDOW_LABEL[days] };
  // Calendar-resolved windows (term/year) have no fixed length — say the
  // REAL day count rather than mislabeling it as a canned range.
  if (days !== undefined && days > 0) {
    return { key: "admin.dashboard.period.lastNDays", params: { days } };
  }
  return fallback;
}

/**
 * The label for the period the administrator ASKED for. Used whenever the
 * backend could not report what it applied (an unreadable trend read):
 * with `?period=7d` selected, the trend panel stays labeled as the 7-day
 * view even while its data is unavailable (WS-E rule 3) — never a
 * different canned window.
 */
function requestedPeriodLabel(period: AcademicPeriod): IntlText {
  return { key: `admin.dashboard.period.option.${period}` };
}

export function buildDistrictViewModel(
  bag: DistrictSourceBag,
  scope: CustomerAdminScope,
  period: AcademicPeriod,
): Body {
  const orgKind = scope.orgKind;
  const scopeChip: IntlText = { key: `admin.dashboard.scope.${orgKind === "district" ? "organizationDistrict" : "organization"}` };
  const unitTerm = orgKind === "district" ? "schools" : orgKind === "nonprofit" ? "programs" : "partnerSites";

  // ---------------------------------------------------------------- KPIs
  const learnersKpi = kpiFrom(
    bag.learners,
    {
      id: "learners",
      label: { key: "admin.dashboard.kpi.enrolledLearners" },
      scope: scopeChip,
      period: SNAPSHOT_PERIOD,
      href: "/admin/district/learners",
      ...(countOf(bag.learners, (d) => d.delta30d) ? { deltaPct: undefined } : {}),
    },
    (d) => d.total,
  );
  if (learnersKpi?.state === "empty") {
    // Positive empty copy: a truthful zero with a forward-looking caption,
    // never "no data yet" beside a number (WS-D rule 3).
    learnersKpi.caption = { key: "admin.dashboard.kpi.emptyLearnersCaption" };
  }

  const schoolsKpi = kpiFrom(
    bag.schools,
    {
      id: "schools",
      label: { key: `admin.dashboard.kpi.active.${unitTerm}` },
      scope: scopeChip,
      period: SNAPSHOT_PERIOD,
      href: "/admin/district/schools",
    },
    (d) => d.total,
  );
  if (schoolsKpi?.state === "empty") {
    schoolsKpi.caption = { key: `admin.dashboard.kpi.emptySchoolsCaption.${unitTerm}` };
  }

  // Seat utilization: derived → weakest-input state + explicit methodology.
  let seatUtilKpi: KpiView | null = null;
  if (bag.organizationSummary && bag.learners) {
    const seatLimit = isCountable(bag.organizationSummary) ? bag.organizationSummary.data.seatLimit : null;
    const enrolled = countOf(bag.learners, (d) => d.total);
    const util = pctOf(enrolled, seatLimit);
    const state =
      seatLimit === null && isCountable(bag.organizationSummary)
        ? ("not_configured" as const)
        : worstState(bag.organizationSummary.state, bag.learners.state);
    seatUtilKpi = {
      id: "seat-utilization",
      label: { key: "admin.dashboard.kpi.seatUtilization" },
      value: util === null || !["ok", "empty", "partial", "estimated", "stale"].includes(state) ? null : `${util}%`,
      state: util === null && state === "ok" ? "not_configured" : state,
      ...provenanceOf(bag.learners),
      methodology: { key: "admin.dashboard.methodology.seatUtilization" },
      scope: scopeChip,
      period: SNAPSHOT_PERIOD,
      href: "/admin/district/usage",
      ...(util !== null && util >= CUSTOMER_THRESHOLDS.seatUtilizationWarnPct ? { status: "warn" as const } : {}),
    };
  }

  // IEP reviews: overdue + due windows from the independent read model.
  const iepOverdue = countOf(bag.districtIep, (d) => d.overdue);
  const iepDue30 = countOf(bag.districtIep, (d) => d.reviewsDueIn30Days);
  const iepKpi = kpiFrom(
    bag.districtIep,
    {
      id: "iep-reviews",
      ...reviewWindows(
        iepOverdue,
        iepDue30,
        bag.districtIep?.methodology === "districtIep.canonical" ? "districtIep.canonical" : "districtIep",
      ),
      label: { key: "admin.dashboard.kpi.iepReviewsDue" },
      caption:
        iepOverdue !== null
          ? { key: "admin.dashboard.kpi.iepReviewsOverdueCaption", params: { overdue: iepOverdue } }
          : undefined,
      scope: scopeChip,
      period: SNAPSHOT_PERIOD,
      href: "/admin/district/iep",
      methodology: { key: "admin.dashboard.methodology.iepReviews" },
      ...(iepOverdue !== null && iepOverdue > 0 ? { status: "danger" as const } : {}),
    },
    (d) => d.overdue + d.reviewsDueIn30Days,
  );
  if (iepKpi?.state === "empty" || (iepKpi?.value === "0" && iepOverdue === 0)) {
    // A successful zero says so in words (WS-E rule 4): "No IEP reviews are
    // due." — while a failed read never reaches here (value stays null).
    iepKpi.caption = { key: "admin.dashboard.kpi.emptyIepReviewsCaption" };
  }
  if (iepKpi?.state === "permission_limited") {
    iepKpi.accessCaption = { key: "admin.dashboard.kpi.iepAccessCaption" };
  }

  // Roster/SIS health: derived (schools ∩ connections) — worst-of + methodology.
  let rosterKpi: KpiView | null = null;
  if (bag.rosterHealth) {
    const notRostered = countOf(bag.rosterHealth, (d) => d.schoolsNotRostered);
    const total = countOf(bag.rosterHealth, (d) => d.schoolsTotal);
    const connected = notRostered !== null && total !== null ? total - notRostered : null;
    rosterKpi = {
      id: "roster-health",
      label: { key: "admin.dashboard.kpi.rosterHealth" },
      value:
        connected !== null && total !== null ? `${connected.toLocaleString("en-US")}/${total.toLocaleString("en-US")}` : null,
      caption: { key: `admin.dashboard.kpi.rosterHealthCaption.${unitTerm}` },
      state: bag.rosterHealth.state,
      ...provenanceOf(bag.rosterHealth),
      methodology: { key: "admin.dashboard.methodology.rosterHealth" },
      scope: scopeChip,
      period: SNAPSHOT_PERIOD,
      href: "/admin/district/integrations",
      ...(notRostered !== null && notRostered > 0 ? { status: "warn" as const } : {}),
    };
  }

  // Compliance: the real tenant evidence model when configured; a setup
  // treatment (not an outage) when the tenant has not started (WS-D rule 4).
  let complianceKpi: KpiView | null = null;
  if (bag.compliance) {
    const comp = bag.compliance;
    const score = isCountable(comp) ? (comp.data?.score ?? null) : null;
    const controlsTotal = isCountable(comp) ? (comp.data?.controlModel?.length ?? null) : null;
    const controlsMissing = isCountable(comp) ? (comp.data?.missingEvidence?.length ?? null) : null;
    complianceKpi = {
      id: "compliance",
      label: { key: "admin.dashboard.kpi.compliance" },
      // Score renders only from a readable read with a real score — an
      // evidence model with nothing measurable keeps a null score and the
      // card says so in words, never a fabricated number.
      value: score !== null ? `${score}%` : null,
      state: comp.state,
      ...provenanceOf(comp),
      ...(score !== null && controlsTotal !== null && controlsMissing !== null
        ? {
            caption: {
              key: "admin.dashboard.kpi.complianceControlsCaption",
              params: { current: controlsTotal - controlsMissing, total: controlsTotal },
            },
          }
        : {}),
      methodology: {
        key:
          comp.state === "not_configured"
            ? "admin.dashboard.methodology.complianceNotConfigured"
            : "admin.dashboard.methodology.compliance",
      },
      scope: scopeChip,
      period: SNAPSHOT_PERIOD,
      href: "/admin/district/settings",
      ...(comp.state === "not_configured"
        ? {
            setup: {
              word: { key: "admin.dashboard.kpi.setupComplianceWord" },
              cta: { key: "admin.dashboard.kpi.setupComplianceCta" },
              href: "/admin/district/settings",
            },
          }
        : {}),
    };
  }

  const kpis = finalizeKpis([learnersKpi, schoolsKpi, seatUtilKpi, iepKpi, rosterKpi, complianceKpi]);

  // ---------------------------------------------------------- Attention
  const attention: AttentionItemView[] = [];
  if (iepOverdue !== null && iepOverdue > 0 && bag.districtIep) {
    attention.push({
      id: "iep-overdue",
      severity: "critical",
      title: { key: "admin.dashboard.attention.iepOverdue", params: { count: iepOverdue } },
      impact: { key: "admin.dashboard.attention.iepOverdueImpact" },
      count: iepOverdue,
      scope: scopeChip,
      ...provenanceOf(bag.districtIep),
      href: "/admin/district/iep",
      consoleLabel: { key: "admin.nav.compliance" },
    });
  }
  const notRostered = countOf(bag.rosterHealth, (d) => d.schoolsNotRostered);
  if (notRostered !== null && notRostered > 0 && bag.rosterHealth) {
    attention.push({
      id: "schools-not-rostered",
      severity: "warning",
      title: { key: `admin.dashboard.attention.notRostered.${unitTerm}`, params: { count: notRostered } },
      impact: { key: "admin.dashboard.attention.notRosteredImpact" },
      count: notRostered,
      scope: scopeChip,
      ...provenanceOf(bag.rosterHealth),
      href: "/admin/district/integrations",
      consoleLabel: { key: "admin.nav.integrations" },
    });
  }
  if (seatUtilKpi?.status === "warn") {
    attention.push({
      id: "seat-utilization",
      severity: "warning",
      title: { key: "admin.dashboard.attention.seatUtilization", params: { pct: seatUtilKpi.value ?? "" } },
      impact: {
        key: "admin.dashboard.attention.seatUtilizationImpact",
        params: { threshold: CUSTOMER_THRESHOLDS.seatUtilizationWarnPct },
      },
      scope: scopeChip,
      source: seatUtilKpi.source,
      readAt: seatUtilKpi.readAt,
      href: "/admin/district/usage",
      consoleLabel: { key: "admin.nav.usage" },
    });
  }
  if (iepDue30 !== null && iepDue30 > 0 && bag.districtIep) {
    attention.push({
      id: "iep-due-soon",
      severity: "notice",
      title: { key: "admin.dashboard.attention.iepDueSoon", params: { count: iepDue30 } },
      impact: { key: "admin.dashboard.attention.iepDueSoonImpact" },
      count: iepDue30,
      scope: scopeChip,
      ...provenanceOf(bag.districtIep),
      href: "/admin/district/iep",
      consoleLabel: { key: "admin.nav.compliance" },
    });
  }
  // Service failures are NEVER attention items (WS-B): unreadable sources
  // group into parent operational incidents rendered by the data status
  // banner. What DOES belong here beyond business obligations: one-time
  // setup tasks the district genuinely owns.
  if (
    (period === "term" || period === "year")
    && bag.periodResolution
    && !bag.periodResolution.resolved
    && bag.periodResolution.reasonCode === "no_term_calendar"
  ) {
    attention.push({
      id: "setup-term-calendar",
      severity: "notice",
      kind: "setup",
      title: { key: "admin.dashboard.attention.setupTermCalendar" },
      impact: { key: "admin.dashboard.attention.setupTermCalendarImpact" },
      scope: scopeChip,
      source: "web · period resolution",
      // The resolution rode in on the overview read — reuse its clock.
      readAt: (bag.participationTrend ?? bag.organizationSummary)?.readAt ?? new Date(0).toISOString(),
      href: "/admin/district/settings",
      consoleLabel: { key: "admin.nav.districtSettings" },
    });
  }

  // ------------------------------------------------------------- Panels
  const panels: PanelView[] = [];
  if (bag.participationTrend) {
    const trend = bag.participationTrend;
    const days = isCountable(trend) ? trend.data.trendDays : [];
    const hasTrend = isCountable(trend) ? trend.data.hasTrend : false;
    panels.push(withTrendContract({
      kind: "trend",
      id: "participation-trend",
      title: { key: "admin.dashboard.panel.participationTrend" },
      unit: { key: "admin.dashboard.unit.percentOfLearners" },
      format: METRIC_FORMATS.percent,
      // Readable reads label the window the backend ACTUALLY applied; an
      // unreadable read keeps the REQUESTED period's label — with 7d
      // selected the panel stays the 7-day view during a failure (WS-E 3).
      period: isCountable(trend)
        ? windowLabel(trend.data.windowDays, requestedPeriodLabel(period))
        : requestedPeriodLabel(period),
      scope: scopeChip,
      state: hasTrend ? trend.state : trend.state === "ok" ? "empty" : trend.state,
      ...provenanceOf(trend),
      labels: days.map((d) => d.day),
      series: [
        { label: { key: "admin.dashboard.series.onTrack" }, values: days.map((d) => d.onTrack) },
        { label: { key: "admin.dashboard.series.mastery" }, values: days.map((d) => d.mastery) },
      ],
      observations: days.map((d) => (d.observed ? 1 : 0)),
      // "No observations" is ONLY the successful-empty sentence — a failed
      // read explains itself through its state, never through data-shaped
      // copy (WS-E rules 1-2).
      insight: !isCountable(trend)
        ? { key: "admin.dashboard.insight.notReadable" }
        : hasTrend
          ? { key: "admin.dashboard.insight.participationTrend", params: { days: trend.data.observedTrendDays } }
          : { key: "admin.dashboard.insight.noObservations" },
      drill: { href: "/admin/district/analytics", label: { key: "admin.nav.analytics" } },
      methodology: { key: "admin.dashboard.methodology.participationTrend" },
    }));
  }
  if (bag.learnersBySchool) {
    const lbs = bag.learnersBySchool;
    const slices = isCountable(lbs) ? lbs.data.slices : [];
    panels.push(withCategoryContract({
      kind: "bars",
      id: "learners-by-school",
      title: { key: `admin.dashboard.panel.learnersBy.${unitTerm}` },
      unit: { key: "admin.dashboard.unit.learners" },
      format: METRIC_FORMATS.count,
      period: SNAPSHOT_PERIOD,
      scope: scopeChip,
      state: lbs.state,
      ...provenanceOf(lbs),
      ...(lbs.missingSources ? { missingSources: lbs.missingSources } : {}),
      data: slices.map((s) => ({
        label:
          s.kind === "other"
            ? ({ key: "admin.dashboard.label.otherSchools", params: { count: s.schoolsInGroup ?? 0 } } as IntlText)
            : s.name
              ? { raw: s.name }
              : ({ key: "admin.dashboard.label.unnamedSchool" } as IntlText),
        value: s.learners,
      })),
      insight: !isCountable(lbs)
        ? { key: "admin.dashboard.insight.notReadable" }
        : slices.length > 0 && slices[0].name
          ? { key: "admin.dashboard.insight.learnersBySchool", params: { school: slices[0].name, count: slices[0].learners } }
          : { key: "admin.dashboard.insight.noEnrollmentYet" },
      drill: { href: "/admin/district/schools", label: { key: "admin.nav.schools" } },
    }));
  }
  if (bag.districtSped) {
    const sped = bag.districtSped;
    const rows = isCountable(sped) ? sped.data.bySchool.slice(0, 6) : [];
    panels.push(withCategoryContract({
      kind: "bars",
      id: "sped-by-school",
      title: { key: `admin.dashboard.panel.spedBy.${unitTerm}` },
      unit: { key: "admin.dashboard.unit.iepReviews" },
      format: METRIC_FORMATS.count,
      period: { key: "admin.dashboard.period.next120" },
      scope: scopeChip,
      state: sped.state,
      ...provenanceOf(sped),
      data: rows.map((r) => ({
        label: r.schoolName ? { raw: r.schoolName } : ({ key: "admin.dashboard.label.unnamedSchool" } as IntlText),
        value: r.upcomingIepReviews,
        ...(r.upcomingIepReviews > 0 ? { tone: "warn" as const } : {}),
      })),
      insight: isCountable(sped)
        ? { key: "admin.dashboard.insight.spedRollup", params: { reviews: sped.data.upcomingIepReviews, caseload: sped.data.activeCaseloadAssignments } }
        : { key: "admin.dashboard.insight.notReadable" },
      drill: { href: "/admin/district/iep", label: { key: "admin.nav.compliance" } },
      methodology: { key: "admin.dashboard.methodology.spedRollup" },
    }));
  }

  // -------------------------------------------------------------- Queue
  let queue: QueueView | null = null;
  if (bag.districtSped) {
    const sped = bag.districtSped;
    const all = isCountable(sped) ? [...sped.data.bySchool] : [];
    const ranked = all.sort((a, b) => b.upcomingIepReviews - a.upcomingIepReviews || b.activeCaseloadAssignments - a.activeCaseloadAssignments);
    queue = {
      title: { key: `admin.dashboard.queue.title.${unitTerm}` },
      columns: [
        { key: `admin.dashboard.queue.col.${unitTerm === "schools" ? "school" : unitTerm === "programs" ? "program" : "partnerSite"}` },
        { key: "admin.dashboard.queue.col.iepReviews" },
        { key: "admin.dashboard.queue.col.caseload" },
        { key: "admin.dashboard.queue.col.interventions" },
      ],
      identityColumn: 0,
      rows: ranked.slice(0, 5).map((r) => {
        // The district school detail (tenant-scoped GET /api/district/schools/:id)
        // is the record this row names.
        const href = recordPath("/admin/district/schools", r.schoolId);
        return {
          id: r.schoolId,
          ...(href ? { href } : {}),
          ...(href && r.schoolName ? { actionLabel: { key: "admin.dashboard.queue.action.open", params: { name: r.schoolName } } } : {}),
          cells: [
            { text: r.schoolName ?? undefined, ...(r.schoolName ? {} : { textKey: { key: "admin.dashboard.label.unnamedSchool" } }), strong: true },
            { text: String(r.upcomingIepReviews), metric: metricOf(r.upcomingIepReviews), tone: r.upcomingIepReviews > 0 ? "warn" : "neutral" },
            { text: String(r.activeCaseloadAssignments), metric: metricOf(r.activeCaseloadAssignments) },
            { text: String(r.activeInterventions), metric: metricOf(r.activeInterventions) },
          ],
        };
      }),
      totalInRead: all.length,
      console: { href: "/admin/district/iep", label: { key: "admin.nav.compliance" } },
      state: sped.state,
      ...provenanceOf(sped),
      emptyLabel: { key: "admin.dashboard.queue.emptyDistrict" },
    };
  }

  // ------------------------------------------------------------ Activity
  let activity: ActivityView | null = null;
  if (bag.auditActivity) {
    const act = bag.auditActivity;
    activity = {
      rows: (isCountable(act) ? act.data : []).map((r) => ({
        id: r.id,
        action: r.action,
        fallbackTitle: r.title,
        subtitle: r.subtitle,
        actorName: r.actorName,
        at: r.createdAt,
      })),
      state: act.state,
      ...provenanceOf(act),
      href: "/admin/district/activity",
    };
  }

  // ------------------------------------------------------------- Signals
  const signals: SignalRowView[] = [];
  if (bag.seats) {
    signals.push({
      id: "active-pilots",
      label: { key: "admin.dashboard.signal.activePilots" },
      value: countValue(bag.seats, (d) => d.activeTotal),
      state: bag.seats.state,
      href: "/admin/district/usage",
    });
  }
  if (bag.setupSignals) {
    signals.push({
      id: "admin-invites",
      label: { key: "admin.dashboard.signal.adminInvites" },
      value: countValue(bag.setupSignals, (d) => d.adminsCount),
      state: bag.setupSignals.state,
      href: "/admin/district/admins",
    });
  }
  if (bag.districtSped) {
    signals.push({
      id: "sped-interventions",
      label: { key: "admin.dashboard.signal.activeInterventions" },
      value: countValue(bag.districtSped, (d) => d.activeInterventions),
      state: bag.districtSped.state,
      href: "/admin/district/interventions",
    });
  }
  if (bag.participationTrend) {
    signals.push({
      id: "observed-days",
      label: { key: "admin.dashboard.signal.observedTrendDays" },
      value: countValue(bag.participationTrend, (d) => d.observedTrendDays),
      state: bag.participationTrend.state,
    });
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
      { id: "invite-admin", label: { key: "admin.dashboard.action.inviteAdmin" }, href: "/admin/district/admins" },
      { id: "exports", label: { key: "admin.dashboard.action.reportsExports" }, href: "/admin/district/exports" },
    ],
    inheritedPolicies: [],
    complianceDetail: bag.compliance?.data ?? null,
  };
}

/** Age chip for attention rows derived from SOURCE timestamps. */
export function sourceAge(sourceAsOf: string | undefined, readAt: string): string | undefined {
  return ageBetween(sourceAsOf, readAt);
}

// ---------------------------------------------------------------------------
// Content certification (read-only card, design "District" lens)
// ---------------------------------------------------------------------------

const CERTIFICATION_FIELDS: ReadonlyArray<{ id: CertificationFieldId; pick: (i: ScorecardIdentity) => string | null }> = [
  { id: "modelPolicy", pick: (i) => i.modelPolicy },
  { id: "promptFamily", pick: (i) => i.promptFamily },
  { id: "schema", pick: (i) => i.schema },
  { id: "evaluator", pick: (i) => i.evaluator },
];

/**
 * The sealed-scorecard identity, read-only. Every identifier is whatever the
 * mounted scorecard actually sealed; a field the scorecard does not carry
 * renders "not yet certified" rather than a plausible-looking version. The
 * auto-rollback sentence is always shown because it is the standing rule:
 * a safety/correctness SLO breach drops the deployment back to authored-only
 * (learning-svc refuses to serve an llm mode without a valid sealed card).
 */
export function buildContentCertificationCard(
  result: AdminSourceResult<LessonCertificationRead> | undefined,
): ContentCertificationView | null {
  if (!result) return null;
  const data = isCountable(result) ? result.data : null;
  const identity = data ? data.identity : { modelPolicy: null, promptFamily: null, schema: null, evaluator: null };

  const serveModeLabel: IntlText = !data
    ? { key: "admin.district.certification.mode.unknown" }
    : data.serveMode === null
      ? { key: "admin.district.certification.mode.unrecognized" }
      : data.killSwitchEngaged && data.serveModeRaw && data.serveModeRaw !== "authored_only"
        ? { key: "admin.district.certification.mode.killSwitch" }
        : { key: `admin.district.certification.mode.${data.serveMode}` };

  const certification = data?.certification ?? "not_certified";
  const reasonLabel: IntlText | null =
    data && data.reason && certification !== "certified"
      ? { key: `admin.district.certification.reason.${data.reason}` }
      : null;

  return {
    title: { key: "admin.district.certification.title" },
    serveModeLabel,
    serveModeRaw: data?.serveMode === null ? (data?.serveModeRaw ?? null) : null,
    certification,
    statusLabel: { key: `admin.district.certification.status.${certification}` },
    fields: CERTIFICATION_FIELDS.map(({ id, pick }) => ({
      id,
      label: { key: `admin.district.certification.field.${id}` },
      value: pick(identity),
    })),
    sealedAt: data?.sealedAt ?? null,
    reasonLabel,
    rollbackNote: { key: "admin.district.certification.rollback" },
    state: result.state,
    ...provenanceOf(result),
  };
}
