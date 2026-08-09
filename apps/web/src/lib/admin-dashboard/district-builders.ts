/**
 * District / sponsor-organization dashboard composition (SPEC §8).
 * Pure: bag in, view model body out. orgKind only changes TERMINOLOGY keys
 * (label substitution), never the composition — one interface, no fork.
 */
import { ageBetween, isCountable, pctOf, worstState, type AdminSourceResult } from "@aivo/admin-contracts";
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


export function buildDistrictViewModel(bag: DistrictSourceBag, scope: CustomerAdminScope): Body {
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

  // Compliance: not_configured until the tenant evidence model ships (P0-1).
  let complianceKpi: KpiView | null = null;
  if (bag.compliance) {
    complianceKpi = {
      id: "compliance",
      label: { key: "admin.dashboard.kpi.compliance" },
      value: null, // no evidence → no number, ever
      state: bag.compliance.state,
      ...provenanceOf(bag.compliance),
      methodology: { key: "admin.dashboard.methodology.complianceNotConfigured" },
      scope: scopeChip,
      period: SNAPSHOT_PERIOD,
      href: "/admin/district/settings",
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
  const consoleHref: Record<string, { href: string; label: IntlText }> = {
    schools: { href: "/admin/district/schools", label: { key: "admin.nav.schools" } },
    learners: { href: "/admin/district/learners", label: { key: "admin.nav.learners" } },
    seats: { href: "/admin/district/usage", label: { key: "admin.nav.usage" } },
    participationTrend: { href: "/admin/district/analytics", label: { key: "admin.nav.analytics" } },
    rosterHealth: { href: "/admin/district/integrations", label: { key: "admin.nav.integrations" } },
    learnersBySchool: { href: "/admin/district/schools", label: { key: "admin.nav.schools" } },
    districtSped: { href: "/admin/district/iep", label: { key: "admin.nav.compliance" } },
    districtIep: { href: "/admin/district/iep", label: { key: "admin.nav.compliance" } },
    auditActivity: { href: "/admin/district/activity", label: { key: "admin.nav.activity" } },
    organizationSummary: { href: "/admin/district/settings", label: { key: "admin.nav.districtSettings" } },
    setupSignals: { href: "/admin/district/settings", label: { key: "admin.nav.districtSettings" } },
  };
  for (const [key, result] of Object.entries(bag)) {
    if (key === "compliance") continue; // not_configured compliance renders as its KPI state, not noise
    const dest = consoleHref[key];
    if (dest) pushUnreadableAttention(attention, key, result, { ...dest, scope: scopeChip, consoleLabel: dest.label });
  }

  // ------------------------------------------------------------- Panels
  const panels: PanelView[] = [];
  if (bag.participationTrend) {
    const trend = bag.participationTrend;
    const days = isCountable(trend) ? trend.data.trendDays : [];
    const hasTrend = isCountable(trend) ? trend.data.hasTrend : false;
    panels.push({
      kind: "trend",
      id: "participation-trend",
      title: { key: "admin.dashboard.panel.participationTrend" },
      unit: { key: "admin.dashboard.unit.percentOfLearners" },
      period: windowLabel(isCountable(trend) ? trend.data.windowDays : undefined, "admin.dashboard.period.last90"),
      scope: scopeChip,
      state: hasTrend ? trend.state : trend.state === "ok" ? "empty" : trend.state,
      ...provenanceOf(trend),
      labels: days.map((d) => d.day),
      series: [
        { label: { key: "admin.dashboard.series.onTrack" }, values: days.map((d) => d.onTrack) },
        { label: { key: "admin.dashboard.series.mastery" }, values: days.map((d) => d.mastery) },
      ],
      observations: days.map((d) => (d.observed ? 1 : 0)),
      insight: !isCountable(trend)
        ? { key: "admin.dashboard.insight.notReadable" }
        : hasTrend
          ? { key: "admin.dashboard.insight.participationTrend", params: { days: trend.data.observedTrendDays } }
          : { key: "admin.dashboard.insight.noObservations" },
      drill: { href: "/admin/district/analytics", label: { key: "admin.nav.analytics" } },
      methodology: { key: "admin.dashboard.methodology.participationTrend" },
    });
  }
  if (bag.learnersBySchool) {
    const lbs = bag.learnersBySchool;
    const slices = isCountable(lbs) ? lbs.data.slices : [];
    panels.push({
      kind: "bars",
      id: "learners-by-school",
      title: { key: `admin.dashboard.panel.learnersBy.${unitTerm}` },
      unit: { key: "admin.dashboard.unit.learners" },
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
    });
  }
  if (bag.districtSped) {
    const sped = bag.districtSped;
    const rows = isCountable(sped) ? sped.data.bySchool.slice(0, 6) : [];
    panels.push({
      kind: "bars",
      id: "sped-by-school",
      title: { key: `admin.dashboard.panel.spedBy.${unitTerm}` },
      unit: { key: "admin.dashboard.unit.iepReviews" },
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
        : { key: "admin.dashboard.insight.noObservations" },
      drill: { href: "/admin/district/iep", label: { key: "admin.nav.compliance" } },
      methodology: { key: "admin.dashboard.methodology.spedRollup" },
    });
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
      rows: ranked.slice(0, 5).map((r) => ({
        id: r.schoolId,
        cells: [
          { text: r.schoolName ?? undefined, ...(r.schoolName ? {} : { textKey: { key: "admin.dashboard.label.unnamedSchool" } }), strong: true },
          { text: String(r.upcomingIepReviews), tone: r.upcomingIepReviews > 0 ? "warn" : "neutral" },
          { text: String(r.activeCaseloadAssignments) },
          { text: String(r.activeInterventions) },
        ],
      })),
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
