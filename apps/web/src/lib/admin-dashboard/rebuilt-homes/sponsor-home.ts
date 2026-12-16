/**
 * D14 Step 3 rebuilt Sponsor home scope and view-model builder.
 *
 * Rules (`lead-status.md:661, 676` & `followup-devin-2.md`):
 * - Takes scope from the verified tenant and the raw role in the token
 *   (`NONPROFIT_ADMIN` / `FOUNDATION_ADMIN`), NOT from the web role.
 * - Changes no role map, route guard, or service check.
 * - Passes `suppressed` (`state: "withheld"`) and `unavailable` through from
 *   `billing-svc`'s `decideSponsorDisclosure` output; never turns either into 0.
 * - Maps the sponsor pair rule to `small_group` / `protects_other_group` whose
 *   host copy NEVER claims the group itself is under five.
 * - Voucher breakdown declares `basis: { kind: "latest_rows", limit: 200 }`
 *   when capped at 200 rows (Condition 9).
 */
import type {
  DashboardValue,
  RankedRowsPanelData,
  RingPanelData,
  StackedBarPanelData,
  ValueWithheldReason,
} from "@aivo/admin-contracts";
import {
  capAttention,
  defaultRebuiltHostLabels,
  formatUtcAsOf,
  type PanelReadMeta,
  type RebuiltAttentionItem,
  type RebuiltAttentionStrip,
  type RebuiltHostLabels,
  type RebuiltKpiCard,
} from "./shared";

export type SponsorTokenRole = "NONPROFIT_ADMIN" | "FOUNDATION_ADMIN";

export interface SponsorHomeScope {
  kind: "sponsor";
  tenantId: string;
  tokenRole: SponsorTokenRole;
  displayName?: string | null;
}

/**
 * Resolve sponsor scope strictly from the verified tenant and raw token role,
 * independent of web-role mapping (Owner 7.3 / 7.4 hold).
 */
export function resolveSponsorScope(input: {
  tenantId?: string | null;
  tokenRole?: string | null;
  displayName?: string | null;
}): SponsorHomeScope | null {
  if (!input.tenantId) return null;
  if (input.tokenRole !== "NONPROFIT_ADMIN" && input.tokenRole !== "FOUNDATION_ADMIN") {
    return null;
  }
  return {
    kind: "sponsor",
    tenantId: input.tenantId,
    tokenRole: input.tokenRole,
    displayName: input.displayName ?? null,
  };
}

export type SponsorDisclosureState = "ok" | "suppressed" | "unavailable" | "empty";

/**
 * Exact suppression reason strings emitted by `billing-svc` (`sponsor-vouchers.ts`).
 */
export type SponsorServiceSuppressionReason =
  | `small_cell_n_lt_${number}`
  | `small_cell_pair_lt_${number}`
  | "complementary_region_lt_5"
  | "pair_lt_5"
  | "cohort_usage_withheld"
  | null;

/**
 * Exact copy per billing-svc suppression reason (E4 / 7.4): each service reason
 * has its own sentence, including `small_cell_pair_lt_5` emitted by
 * `sponsor-vouchers.ts:90-95`. Unknown reasons never fall back to "small group".
 */
export const SPONSOR_SUPPRESSION_REASON_COPY: Record<
  | "small_cell_n_lt_5"
  | "small_cell_pair_lt_5"
  | "complementary_region_lt_5"
  | "pair_lt_5"
  | "cohort_usage_withheld",
  string
> = {
  small_cell_n_lt_5: "Withheld because fewer than five learners are in this group.",
  small_cell_pair_lt_5: "Withheld so the paired active/dormant count cannot reveal a group of fewer than five learners.",
  complementary_region_lt_5: "Withheld so another region with fewer than five learners cannot be worked out.",
  pair_lt_5: "Withheld because the active/dormant pair could reveal a group of fewer than five learners.",
  cohort_usage_withheld: "Withheld because cohort usage is below the reporting threshold.",
};

export function describeSponsorSuppressionReason(reason?: string | null): string {
  if (!reason) return "Withheld because this figure does not meet the reporting threshold.";
  if (reason in SPONSOR_SUPPRESSION_REASON_COPY) {
    return SPONSOR_SUPPRESSION_REASON_COPY[reason as keyof typeof SPONSOR_SUPPRESSION_REASON_COPY];
  }
  if (reason.startsWith("small_cell_pair_lt_")) {
    return SPONSOR_SUPPRESSION_REASON_COPY.small_cell_pair_lt_5;
  }
  if (reason.startsWith("small_cell_n_lt_")) {
    return SPONSOR_SUPPRESSION_REASON_COPY.small_cell_n_lt_5;
  }
  return "Withheld because this figure does not meet the reporting threshold.";
}

export interface SponsorKpiCard extends RebuiltKpiCard<string> {
  /** Exact billing-svc suppression reason word when `figure.state === "withheld"`. */
  suppressionReason?: string | null;
  /** Human sentence attached directly to this withheld figure. */
  suppressionSentence?: string | null;
}

/**
 * Matches the real `buildSponsorDashboard` + `SponsorImpactReport` responses
 * from `services/billing-svc/src/lib/sponsor-vouchers.ts` (E4).
 */
export interface SponsorDashboardPayload {
  /** Service-measured activity window in days (billing-svc always measures 30 days). */
  windowDays?: number;
  seats: {
    bought: number;
    assigned: number;
    active: number | null;
    dormant: number | null;
    available?: number;
    waitlisted?: number;
    activityState: SponsorDisclosureState;
    activitySuppressed?: boolean;
    activitySuppressionReason?: SponsorServiceSuppressionReason;
  };
  economics?: {
    currency?: string;
    perSeatCents?: number;
    totalContractCents?: number;
    costPerActiveLearnerCents?: number | null;
    costPerActiveLearnerState?: SponsorDisclosureState;
  } | null;
  term?: {
    status?: string;
    startsAt?: string | null;
    endsAt?: string | null;
    graceEndsAt?: string | null;
    daysRemaining: number | null;
  } | null;
  vouchers?: {
    redeemed: number;
    issued: number;
    expired: number;
    revoked: number;
    /** True when the read returned only the latest 200 rows (Condition 9). */
    truncatedToLatest?: number | null;
  } | null;
  cohortsState?: SponsorDisclosureState;
  cohorts?: Array<{
    cohortId: string;
    cohortName: string;
    siteLabel?: string;
    learnerCount: number | null;
    state: SponsorDisclosureState;
    suppressionReason?: SponsorServiceSuppressionReason;
    usageState?: SponsorDisclosureState;
    usageSuppressionReason?: SponsorServiceSuppressionReason;
    attendanceRatePct?: number | null;
  }>;
}

export interface RebuiltSponsorHomeViewModel {
  home: "sponsor";
  scope: SponsorHomeScope;
  periodLabel: string;
  asOf: ReturnType<typeof formatUtcAsOf>;
  kpis: SponsorKpiCard[];
  seatRing: RingPanelData<string> & PanelReadMeta;
  voucherMix: StackedBarPanelData<string> & PanelReadMeta;
  cohorts: RankedRowsPanelData<string> & PanelReadMeta;
  attention: RebuiltAttentionStrip<string>;
  labels: RebuiltHostLabels;
  suppressionReasonCopy: typeof SPONSOR_SUPPRESSION_REASON_COPY;
}

export function mapSponsorSuppressionReason(reason?: string | null): ValueWithheldReason {
  if (!reason) return "below_source_threshold";
  if (reason.startsWith("small_cell_n_lt_")) return "small_group";
  if (
    reason === "complementary_region_lt_5" ||
    reason === "pair_lt_5" ||
    reason.startsWith("small_cell_pair_lt_")
  ) {
    return "protects_other_group";
  }
  if (reason === "cohort_usage_withheld") return "below_source_threshold";
  // Never mislabel an unknown reason as "small_group".
  return "below_source_threshold";
}

function sponsorValue(
  state: SponsorDisclosureState,
  value: number | null,
  reason?: string | null,
): DashboardValue {
  if (state === "suppressed") {
    return { state: "withheld", reason: mapSponsorSuppressionReason(reason) };
  }
  if (state === "unavailable") {
    return { state: "unavailable" };
  }
  if (state === "empty") {
    return { state: "empty" };
  }
  if (value === null || Number.isNaN(value)) {
    return { state: "unavailable" };
  }
  return { state: "ok", value };
}

export function buildRebuiltSponsorHomeViewModel(params: {
  scope: SponsorHomeScope;
  dashboard: SponsorDashboardPayload | null;
  readAt: string;
}): RebuiltSponsorHomeViewModel {
  const { scope, dashboard, readAt } = params;
  const asOf = formatUtcAsOf(readAt);
  // 7.4: take the measured window from the service (`sponsor-vouchers.ts:756` = 30 days),
  // never from a caller parameter that could disagree with the service.
  const serviceWindowDays = dashboard?.windowDays ?? 30;
  const periodLabel = `Last ${serviceWindowDays} days (UTC)`;

  if (!dashboard) {
    const unavailable: DashboardValue = { state: "unavailable" };
    return {
      home: "sponsor",
      scope,
      periodLabel,
      asOf,
      kpis: [
        {
          id: "sponsor_assigned_seats",
          label: "Assigned seats",
          unit: "count",
          figure: unavailable,
          direction: "up_good",
          comparison: { kind: "none", reason: "source_unreadable" },
          periodLabel: "Current snapshot (UTC)",
          asOf,
        },
        {
          id: "sponsor_active_learners",
          label: "Active learners",
          unit: "count",
          figure: unavailable,
          direction: "up_good",
          comparison: { kind: "none", reason: "source_unreadable" },
          periodLabel,
          asOf,
        },
        {
          id: "sponsor_dormant_seats",
          label: "Dormant seats",
          unit: "count",
          figure: unavailable,
          direction: "down_good",
          comparison: { kind: "none", reason: "source_unreadable" },
          periodLabel,
          asOf,
        },
        {
          id: "sponsor_cost_per_active",
          label: "Cost per active learner",
          unit: "currency_usd",
          figure: unavailable,
          direction: "down_good",
          comparison: { kind: "none", reason: "source_unreadable" },
          periodLabel,
          asOf,
        },
      ],
      seatRing: {
        kind: "ring",
        value: unavailable,
        total: unavailable,
        pct: unavailable,
        summary: "Sponsor seat utilization unavailable",
        sourceState: "unavailable",
        sourceReason: "dashboard_unavailable",
      },
      voucherMix: {
        kind: "stacked_bar",
        total: unavailable,
        basis: { kind: "complete" },
        segments: [],
        sourceState: "unavailable",
        sourceReason: "dashboard_unavailable",
      },
      cohorts: {
        kind: "ranked_rows",
        direction: "up_good",
        rows: [],
        sourceState: "unavailable",
        sourceReason: "dashboard_unavailable",
      },
      attention: capAttention([], "/admin/sponsor"),
      labels: defaultRebuiltHostLabels(),
      suppressionReasonCopy: SPONSOR_SUPPRESSION_REASON_COPY,
    };
  }

  const assignedVal: DashboardValue =
    dashboard.seats.assigned === 0 ? { state: "empty" } : { state: "ok", value: dashboard.seats.assigned };
  const boughtVal: DashboardValue =
    dashboard.seats.bought > 0 ? { state: "ok", value: dashboard.seats.bought } : { state: "empty" };
  const seatPctVal: DashboardValue =
    dashboard.seats.bought > 0
      ? { state: "ok", value: Math.round((dashboard.seats.assigned / dashboard.seats.bought) * 100) }
      : { state: "empty" };

  const activeVal = sponsorValue(
    dashboard.seats.activityState,
    dashboard.seats.active,
    dashboard.seats.activitySuppressionReason,
  );
  const dormantVal = sponsorValue(
    dashboard.seats.activityState,
    dashboard.seats.dormant,
    dashboard.seats.activitySuppressionReason,
  );
  const costVal: DashboardValue = !dashboard.economics
    ? { state: "not_configured" }
    : sponsorValue(
        dashboard.economics.costPerActiveLearnerState ?? dashboard.seats.activityState,
        typeof dashboard.economics.costPerActiveLearnerCents === "number"
          ? Math.round(dashboard.economics.costPerActiveLearnerCents) / 100
          : null,
        dashboard.seats.activitySuppressionReason,
      );

  const activityComparisonReason =
    activeVal.state === "withheld"
      ? "window_withheld"
      : activeVal.state === "unavailable"
        ? "source_unreadable"
        : "earlier_window_not_read";

  const activitySuppressionReason =
    activeVal.state === "withheld" ? (dashboard.seats.activitySuppressionReason ?? null) : null;
  const activitySuppressionSentence =
    activeVal.state === "withheld" ? describeSponsorSuppressionReason(activitySuppressionReason) : null;

  const kpis: SponsorKpiCard[] = [
    {
      id: "sponsor_assigned_seats",
      label: "Assigned seats",
      unit: "count",
      figure: assignedVal,
      direction: "up_good",
      comparison: { kind: "none", reason: "no_historical_snapshot" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/sponsor",
    },
    {
      id: "sponsor_active_learners",
      label: "Active learners",
      unit: "count",
      figure: activeVal,
      direction: "up_good",
      comparison: { kind: "none", reason: activityComparisonReason },
      periodLabel,
      asOf,
      href: "/admin/sponsor",
      ...(activeVal.state === "withheld"
        ? { suppressionReason: activitySuppressionReason, suppressionSentence: activitySuppressionSentence }
        : {}),
    },
    {
      id: "sponsor_dormant_seats",
      label: "Dormant seats",
      unit: "count",
      figure: dormantVal,
      direction: "down_good",
      comparison: { kind: "none", reason: activityComparisonReason },
      periodLabel,
      asOf,
      href: "/admin/sponsor",
      ...(dormantVal.state === "withheld"
        ? { suppressionReason: activitySuppressionReason, suppressionSentence: activitySuppressionSentence }
        : {}),
    },
    {
      id: "sponsor_cost_per_active",
      label: "Cost per active learner",
      unit: "currency_usd",
      figure: costVal,
      direction: "down_good",
      comparison: { kind: "none", reason: activityComparisonReason },
      periodLabel,
      asOf,
      href: "/admin/sponsor",
      ...(costVal.state === "withheld"
        ? { suppressionReason: activitySuppressionReason, suppressionSentence: activitySuppressionSentence }
        : {}),
    },
  ];

  const termDaysRemaining = dashboard.term?.daysRemaining ?? null;
  if (typeof termDaysRemaining === "number") {
    // 7.4: an ended term (`daysRemaining < 0`) must show an ended state, never "-6 days remaining".
    const termEnded = termDaysRemaining < 0 || dashboard.term?.status === "expired";
    kpis.push({
      id: "sponsor_term_remaining",
      label: termEnded ? "Sponsorship term ended" : "Days left in sponsorship term",
      unit: "days",
      figure: termEnded ? { state: "ok", value: 0 } : { state: "ok", value: termDaysRemaining },
      direction: "neutral",
      comparison: { kind: "none", reason: "countdown_metric" },
      periodLabel: termEnded ? "Term ended (UTC)" : "Current snapshot (UTC)",
      asOf,
      href: "/admin/sponsor",
    });
  }

  // 7.4: `buildSponsorDashboard` does not return a voucher mix; leave it
  // `not_configured` until a dedicated read exists, and never mark a capped
  // list (`truncatedToLatest`) as `basis: complete`.
  const vouchers = dashboard.vouchers;
  const voucherTotal = vouchers
    ? vouchers.redeemed + vouchers.issued + vouchers.expired + vouchers.revoked
    : 0;

  const voucherMix: StackedBarPanelData<string> & PanelReadMeta = vouchers
    ? {
        kind: "stacked_bar",
        total: voucherTotal > 0 ? { state: "ok", value: voucherTotal } : { state: "empty" },
        basis:
          typeof vouchers.truncatedToLatest === "number" && vouchers.truncatedToLatest > 0
            ? { kind: "latest_rows", limit: vouchers.truncatedToLatest }
            : { kind: "complete" },
        segments: [
          { id: "redeemed", label: "Redeemed", value: { state: "ok", value: vouchers.redeemed }, tone: "ok" },
          { id: "issued", label: "Issued", value: { state: "ok", value: vouchers.issued }, tone: "neutral" },
          { id: "expired", label: "Expired", value: { state: "ok", value: vouchers.expired }, tone: "warn" },
          { id: "revoked", label: "Revoked", value: { state: "ok", value: vouchers.revoked }, tone: "danger" },
        ],
        sourceState: "ok",
        sourceReason: null,
      }
    : {
        kind: "stacked_bar",
        total: { state: "not_configured" },
        basis: { kind: "complete" },
        segments: [],
        sourceState: "not_configured",
        sourceReason: "not_requested",
      };

  // 7.4: `buildSponsorDashboard` returns no `cohortsState` — default to
  // `not_configured` ("not read"), NEVER `"empty"` ("no cohorts").
  const cohortsReadState =
    dashboard.cohortsState === "ok"
      ? "ok"
      : dashboard.cohortsState === "unavailable"
        ? "unavailable"
        : dashboard.cohortsState === "empty"
          ? "empty"
          : dashboard.cohortsState === "suppressed"
            ? "ok"
            : "not_configured";
  const cohortRows = dashboard.cohorts ?? [];
  const totalCohortLearners =
    dashboard.seats.assigned > 0
      ? dashboard.seats.assigned
      : cohortRows.reduce((sum, c) => sum + (c.state === "ok" && typeof c.learnerCount === "number" ? c.learnerCount : 0), 0);

  // E4: sharePct is each cohort's share of total learners, NOT an active rate.
  const cohorts: RankedRowsPanelData<string> & PanelReadMeta = {
    kind: "ranked_rows",
    direction: "up_good",
    total:
      cohortsReadState === "not_configured"
        ? { state: "not_configured" }
        : cohortsReadState === "unavailable"
          ? { state: "unavailable" }
          : dashboard.seats.assigned > 0
            ? { state: "ok", value: dashboard.seats.assigned }
            : { state: "empty" },
    rows:
      cohortsReadState === "unavailable" || cohortsReadState === "not_configured"
        ? []
        : cohortRows.map((c) => {
            const countVal = sponsorValue(c.state, c.learnerCount, c.suppressionReason);
            const sharePct: DashboardValue =
              countVal.state === "ok" && totalCohortLearners > 0
                ? { state: "ok", value: Math.round((countVal.value / totalCohortLearners) * 100) }
                : countVal.state === "withheld"
                  ? countVal
                  : countVal.state === "unavailable"
                    ? { state: "unavailable" }
                    : { state: "empty" };
            return {
              id: c.cohortId,
              label: c.cohortName,
              value: countVal,
              sharePct,
              ...(countVal.state === "withheld"
                ? {
                    sublabel: describeSponsorSuppressionReason(c.suppressionReason),
                  }
                : {}),
            };
          }),
    sourceState: cohortsReadState,
    sourceReason: cohortsReadState === "not_configured" ? "not_requested" : null,
  };

  const attentionItems: RebuiltAttentionItem<string>[] = [];
  if (typeof termDaysRemaining === "number" && termDaysRemaining < 0) {
    attentionItems.push({
      id: "sponsor-term-ended",
      severity: "critical",
      title: "Sponsorship term ended",
      detail: `Sponsorship term ended ${Math.abs(termDaysRemaining)} days ago`,
      href: "/admin/sponsor",
    });
  } else if (typeof termDaysRemaining === "number" && termDaysRemaining <= 30) {
    attentionItems.push({
      id: "sponsor-term-renewal",
      severity: termDaysRemaining <= 7 ? "critical" : "warning",
      title: "Sponsorship term ending soon",
      detail: `${termDaysRemaining} days remaining before renewal`,
      href: "/admin/sponsor",
    });
  }
  if (cohortsReadState === "unavailable") {
    attentionItems.push({
      id: "sponsor-cohorts-unavailable",
      severity: "notice",
      title: "Cohort breakdown unavailable",
      detail: "Cohort usage could not be verified and was withheld from display",
      href: "/admin/sponsor",
    });
  }

  return {
    home: "sponsor",
    scope,
    periodLabel,
    asOf,
    kpis,
    seatRing: {
      kind: "ring",
      value: assignedVal,
      total: boughtVal,
      pct: seatPctVal,
      summary: `${dashboard.seats.assigned} of ${dashboard.seats.bought} sponsored seats assigned`,
      sourceState: "ok",
      sourceReason: null,
    },
    voucherMix,
    cohorts,
    attention: capAttention(attentionItems, "/admin/sponsor"),
    labels: defaultRebuiltHostLabels(),
    suppressionReasonCopy: SPONSOR_SUPPRESSION_REASON_COPY,
  };
}
