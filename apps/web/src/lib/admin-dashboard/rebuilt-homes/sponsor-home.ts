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

export interface SponsorDashboardPayload {
  seats: {
    purchased: number;
    assigned: number;
    active: number | null;
    dormant: number | null;
    activityState: SponsorDisclosureState;
    activityReason?: "small_group" | "protects_other_group" | "below_threshold" | null;
  };
  costPerActiveLearnerUsd: number | null;
  vouchers: {
    redeemed: number;
    issued: number;
    expired: number;
    revoked: number;
    /** True when the read returned only the latest 200 rows (Condition 9). */
    truncatedToLatest?: number | null;
  };
  cohortsState: SponsorDisclosureState;
  cohorts: Array<{
    id: string;
    name: string;
    learnerCount: number | null;
    countState: SponsorDisclosureState;
    countReason?: "small_group" | "protects_other_group" | null;
    activeRatePct: number | null;
    usageState: SponsorDisclosureState;
    usageReason?: "small_group" | "protects_other_group" | null;
  }>;
  termDaysRemaining?: number | null;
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
}

function mapWithheldReason(reason?: string | null): ValueWithheldReason {
  if (reason === "protects_other_group") return "protects_other_group";
  if (reason === "below_threshold") return "below_source_threshold";
  return "small_group";
}

function sponsorValue(
  state: SponsorDisclosureState,
  value: number | null,
  reason?: string | null,
): DashboardValue {
  if (state === "suppressed") {
    return { state: "withheld", reason: mapWithheldReason(reason) };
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
    };
  }

  const assignedVal: DashboardValue =
    dashboard.seats.assigned === 0 ? { state: "empty" } : { state: "ok", value: dashboard.seats.assigned };
  const purchasedVal: DashboardValue =
    dashboard.seats.purchased > 0 ? { state: "ok", value: dashboard.seats.purchased } : { state: "empty" };
  const seatPctVal: DashboardValue =
    dashboard.seats.purchased > 0
      ? { state: "ok", value: Math.round((dashboard.seats.assigned / dashboard.seats.purchased) * 100) }
      : { state: "empty" };

  const activeVal = sponsorValue(
    dashboard.seats.activityState,
    dashboard.seats.active,
    dashboard.seats.activityReason,
  );
  const dormantVal = sponsorValue(
    dashboard.seats.activityState,
    dashboard.seats.dormant,
    dashboard.seats.activityReason,
  );
  const costVal = sponsorValue(
    dashboard.seats.activityState,
    dashboard.costPerActiveLearnerUsd,
    dashboard.seats.activityReason,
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

  if (typeof dashboard.termDaysRemaining === "number") {
    kpis.push({
      id: "sponsor_term_remaining",
      label: "Days left in sponsorship term",
      unit: "days",
      figure: { state: "ok", value: dashboard.termDaysRemaining },
      direction: "neutral",
      comparison: { kind: "none", reason: "countdown_metric" },
      periodLabel: "Current snapshot (UTC)",
      asOf,
      href: "/admin/sponsor",
    });
  }

  const voucherTotal =
    dashboard.vouchers.redeemed +
    dashboard.vouchers.issued +
    dashboard.vouchers.expired +
    dashboard.vouchers.revoked;

  const voucherMix: StackedBarPanelData<string> = {
    kind: "stacked_bar",
    total: voucherTotal > 0 ? { state: "ok", value: voucherTotal } : { state: "empty" },
    basis:
      typeof dashboard.vouchers.truncatedToLatest === "number" && dashboard.vouchers.truncatedToLatest > 0
        ? { kind: "latest_rows", limit: dashboard.vouchers.truncatedToLatest }
        : { kind: "complete" },
    segments: [
      { id: "redeemed", label: "Redeemed", value: { state: "ok", value: dashboard.vouchers.redeemed }, tone: "ok" },
      { id: "issued", label: "Issued", value: { state: "ok", value: dashboard.vouchers.issued }, tone: "neutral" },
      { id: "expired", label: "Expired", value: { state: "ok", value: dashboard.vouchers.expired }, tone: "warn" },
      { id: "revoked", label: "Revoked", value: { state: "ok", value: dashboard.vouchers.revoked }, tone: "danger" },
    ],
  };

  const cohorts: RankedRowsPanelData<string> = {
    kind: "ranked_rows",
    direction: "up_good",
    rows:
      dashboard.cohortsState === "unavailable"
        ? []
        : dashboard.cohorts.map((c) => ({
            id: c.id,
            label: c.name,
            value: sponsorValue(c.countState, c.learnerCount, c.countReason),
            sharePct: sponsorValue(c.usageState, c.activeRatePct, c.usageReason),
          })),
  };

  const attentionItems: RebuiltAttentionItem<string>[] = [];
  if (typeof dashboard.termDaysRemaining === "number" && dashboard.termDaysRemaining <= 30) {
    attentionItems.push({
      id: "sponsor-term-renewal",
      severity: dashboard.termDaysRemaining <= 7 ? "critical" : "warning",
      title: "Sponsorship term ending soon",
      detail: `${dashboard.termDaysRemaining} days remaining before renewal`,
      href: "/admin/sponsor",
    });
  }
  if (dashboard.cohortsState === "unavailable") {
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
      total: purchasedVal,
      pct: seatPctVal,
      summary: `${dashboard.seats.assigned} of ${dashboard.seats.purchased} sponsored seats assigned`,
    },
    voucherMix,
    cohorts,
    attention: capAttention(attentionItems, "/admin/sponsor"),
    labels: defaultRebuiltHostLabels(),
  };
}
