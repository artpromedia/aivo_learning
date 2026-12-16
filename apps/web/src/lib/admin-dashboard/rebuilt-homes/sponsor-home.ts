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
 * Exact copy per billing-svc suppression reason (E4): each service reason has
 * its own sentence, and unknown reasons never fall back to "small group".
 */
export const SPONSOR_SUPPRESSION_REASON_COPY: Record<
  "small_cell_n_lt_5" | "complementary_region_lt_5" | "pair_lt_5" | "cohort_usage_withheld",
  string
> = {
  small_cell_n_lt_5: "Withheld because fewer than five learners are in this group.",
  complementary_region_lt_5: "Withheld so another region with fewer than five learners cannot be worked out.",
  pair_lt_5: "Withheld because the active/dormant pair could reveal a group of fewer than five learners.",
  cohort_usage_withheld: "Withheld because cohort usage is below the reporting threshold.",
};

/**
 * Matches the real `buildSponsorDashboard` + `SponsorImpactReport` responses
 * from `services/billing-svc/src/lib/sponsor-vouchers.ts` (E4).
 */
export interface SponsorDashboardPayload {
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
  kpis: RebuiltKpiCard<string>[];
  seatRing: RingPanelData<string>;
  voucherMix: StackedBarPanelData<string>;
  cohorts: RankedRowsPanelData<string>;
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
  windowDays?: number;
}): RebuiltSponsorHomeViewModel {
  const { scope, dashboard, readAt, windowDays = 30 } = params;
  const asOf = formatUtcAsOf(readAt);
  const periodLabel = `Last ${windowDays} days (UTC)`;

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
      },
      voucherMix: {
        kind: "stacked_bar",
        total: unavailable,
        basis: { kind: "complete" },
        segments: [],
      },
      cohorts: {
        kind: "ranked_rows",
        direction: "up_good",
        rows: [],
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

  const kpis: RebuiltKpiCard<string>[] = [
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
    },
  ];

  const termDaysRemaining = dashboard.term?.daysRemaining ?? null;
  if (typeof termDaysRemaining === "number") {
    kpis.push({
      id: "sponsor_term_remaining",
      label: "Days left in sponsorship term",
      unit: "days",
      figure: { state: "ok", value: termDaysRemaining },
      direction: "neutral",
      comparison: { kind: "none", reason: "countdown_metric" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/sponsor",
    });
  }

  const vouchers = dashboard.vouchers;
  const voucherTotal = vouchers
    ? vouchers.redeemed + vouchers.issued + vouchers.expired + vouchers.revoked
    : 0;

  const voucherMix: StackedBarPanelData<string> = vouchers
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
      }
    : {
        kind: "stacked_bar",
        total: { state: "not_configured" },
        basis: { kind: "complete" },
        segments: [],
      };

  const cohortsState = dashboard.cohortsState ?? "empty";
  const cohortRows = dashboard.cohorts ?? [];
  const totalCohortLearners =
    dashboard.seats.assigned > 0
      ? dashboard.seats.assigned
      : cohortRows.reduce((sum, c) => sum + (c.state === "ok" && typeof c.learnerCount === "number" ? c.learnerCount : 0), 0);

  // E4: sharePct is each cohort's share of total learners, NOT an active rate.
  const cohorts: RankedRowsPanelData<string> = {
    kind: "ranked_rows",
    direction: "up_good",
    total: dashboard.seats.assigned > 0 ? { state: "ok", value: dashboard.seats.assigned } : { state: "empty" },
    rows:
      cohortsState === "unavailable"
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
            };
          }),
  };

  const attentionItems: RebuiltAttentionItem<string>[] = [];
  if (typeof termDaysRemaining === "number" && termDaysRemaining <= 30) {
    attentionItems.push({
      id: "sponsor-term-renewal",
      severity: termDaysRemaining <= 7 ? "critical" : "warning",
      title: "Sponsorship term ending soon",
      detail: `${termDaysRemaining} days remaining before renewal`,
      href: "/admin/sponsor",
    });
  }
  if (cohortsState === "unavailable") {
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
    },
    voucherMix,
    cohorts,
    attention: capAttention(attentionItems, "/admin/sponsor"),
    labels: defaultRebuiltHostLabels(),
    suppressionReasonCopy: SPONSOR_SUPPRESSION_REASON_COPY,
  };
}
