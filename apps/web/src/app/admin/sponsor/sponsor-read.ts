import "server-only";

import { decodeJwt } from "jose";
import { z } from "zod";
import type { DashboardValue } from "@aivo/admin-contracts";
import type { SessionData } from "@/lib/auth/session";
import type { ServiceRead, ServiceReadFailed } from "@/lib/admin-dashboard/sources/server";
import {
  buildRebuiltSponsorHomeViewModel,
  resolveSponsorScope,
  type SponsorHomeScope,
  type SponsorDashboardPayload,
} from "@/lib/admin-dashboard/rebuilt-homes/sponsor-home";

// Presentation only, after admission. Both sponsor roles map to district_admin.
// Use the identity claim from the sealed session, never a URL or the mapped role.
// Billing still authenticates and authorizes each read.
export function presentationScope(session: SessionData) {
  if (!session.accessToken) return null;
  try {
    const claims = decodeJwt(session.accessToken);
    if (claims.sub !== session.userId || claims.tenantId !== session.tenantId) return null;
    return resolveSponsorScope({
      tenantId: session.tenantId,
      tokenRole: typeof claims.role === "string" ? claims.role : null,
    });
  } catch {
    return null;
  }
}

// Read only the public aggregate fields used here. Never pass a service body,
// waitlist, invitation address or voucher code through the client boundary.
const count = z.number().int().nonnegative();
const state = z.enum(["ok", "suppressed", "unavailable", "empty"]);
const time = z.string().datetime({ offset: true });
const dashboard = z.object({
  tenantId: z.string(),
  organizationName: z.string(),
  privacyMode: z.literal("aggregate_only"),
  asOf: time,
  pendingRenewalRequests: count,
  seats: z.object({
    bought: count,
    assigned: count,
    available: count,
    waitlisted: count,
    active: count.nullable(),
    dormant: count.nullable(),
    activityState: state,
    activitySuppressed: z.boolean().optional(),
    activitySuppressionReason: z.string().nullish(),
  }),
  economics: z.object({
    currency: z.literal("usd"),
    costPerActiveLearnerCents: count.nullable(),
    costPerActiveLearnerState: state,
  }),
  term: z.object({ daysRemaining: z.number().int().nullable() }),
});
const row = z.object({
  state,
  suppressed: z.boolean(),
  suppressionReason: z.string().nullish(),
  usageState: state,
  usageSuppressionReason: z.string().nullish(),
  learnerCount: count.nullable(),
  learningMinutes: count.nullable(),
  attendanceRatePct: z.number().min(0).max(100).nullable(),
});
const impact = z.object({
  tenantId: z.string(),
  generatedAt: time,
  windowDays: z.literal(30),
  privacyPosture: z.literal("aggregate_only_small_cell_suppressed"),
  cohortsState: z.enum(["ok", "unavailable"]),
  overall: row,
  cohorts: z.array(row.extend({ cohortId: z.string(), cohortName: z.string() })),
});
const vouchers = z.object({
  vouchers: z
    .array(
      z.object({
        createdAt: time,
        expiresAt: time.nullable(),
        active: z.boolean(),
        redeemed: z.boolean(),
        tier: z.string(),
      }),
    )
    .max(200),
});

type Failure = ServiceReadFailed["state"];
function decode<T>(read: ServiceRead<unknown>, schema: z.ZodType<T>) {
  if (read.kind === "failed") return { error: read.state };
  const result = schema.safeParse(read.body);
  return result.success ? { body: result.data } : { error: "unavailable" as const };
}

function reason(value?: string | null) {
  return value?.startsWith("small_cell_n_lt_") ? ("small_group" as const) : ("protects_other_group" as const);
}

function projectRow(r: z.infer<typeof row>) {
  const countState = r.suppressed ? "suppressed" : r.state;
  const usageState = countState === "ok" ? r.usageState : countState;
  const countReason = reason(r.suppressionReason);
  const usageReason = countState === "suppressed" ? countReason : reason(r.usageSuppressionReason);
  function measure(value: number | null, usage = true): DashboardValue {
    const state = usage ? usageState : countState;
    if (state === "suppressed") return { state: "withheld", reason: usage ? usageReason : countReason };
    if (state !== "ok") return { state };
    return value == null ? { state: "unavailable" } : { state, value };
  }
  return {
    countState,
    countReason,
    usageState,
    usageReason,
    learners: measure(r.learnerCount, false),
    minutes: measure(r.learningMinutes),
    attendance: measure(r.attendanceRatePct),
  };
}

function voucherStatus(
  row: z.infer<typeof vouchers>["vouchers"][number],
  now: number,
): "redeemed" | "revoked" | "issued" | "expired" {
  if (row.redeemed) return "redeemed";
  if (!row.active) return "revoked"; // Builder bucket. The public label is "Inactive".
  return row.expiresAt && Date.parse(row.expiresAt) <= now ? "expired" : "issued";
}

export async function readSponsorHome(scope: SponsorHomeScope, session: SessionData) {
  const { readService } = await import("@/lib/admin-dashboard/sources/server");
  const base = "/api/billing/sponsors/" + encodeURIComponent(scope.tenantId);
  const [summaryRead, impactRead, voucherRead] = await Promise.all([
    readService("billing", base + "/dashboard", session),
    readService("billing", base + "/impact-report", session),
    readService("billing", base + "/vouchers", session),
  ]);
  const summary = decode(summaryRead, dashboard);
  const report = decode(impactRead, impact);
  const list = decode(voucherRead, vouchers);
  const readAt = new Date().toISOString();
  const d = summary.body;
  if (!d || d.tenantId !== scope.tenantId) {
    return { error: summary.error ?? ("unavailable" as Failure) };
  }
  const seats = d.seats;
  const activityState = seats.activitySuppressed ? "suppressed" : seats.activityState;
  const cost = d.economics;
  const r = report.body?.tenantId === scope.tenantId ? report.body : undefined;
  const rows =
    r?.cohortsState === "ok"
      ? r.cohorts.map((c) => ({
          id: c.cohortId,
          label: c.cohortName,
          ...projectRow(c),
        }))
      : [];
  const now = Date.parse(readAt);
  const issues = list.body?.vouchers.map((v) => ({
    date: v.createdAt,
    tier: v.tier,
    status: voucherStatus(v, now),
  }));
  const counts: SponsorDashboardPayload["vouchers"] = {
    redeemed: 0,
    issued: 0,
    expired: 0,
    revoked: 0,
    truncatedToLatest: issues?.length === 200 ? 200 : null,
  };
  if (issues) for (const issue of issues) counts[issue.status]++;
  const vm = buildRebuiltSponsorHomeViewModel({
    scope,
    readAt: d.asOf,
    dashboard: {
      seats: {
        purchased: seats.bought,
        assigned: seats.assigned,
        active: seats.active,
        dormant: seats.dormant,
        activityState,
        activityReason: reason(seats.activitySuppressionReason),
      },
      costPerActiveLearnerUsd:
        cost.costPerActiveLearnerState === "ok" && cost.costPerActiveLearnerCents != null
          ? cost.costPerActiveLearnerCents / 100
          : null,
      vouchers: counts,
      termDaysRemaining: d.term.daysRemaining,
      cohortsState: r?.cohortsState ?? "unavailable",
      cohorts: rows.map((c) => ({
        id: c.id,
        name: c.label,
        countState: c.countState,
        countReason: c.countReason,
        learnerCount: c.learners.state === "ok" ? c.learners.value : null,
        usageState: c.usageState,
        usageReason: c.usageReason,
        activeRatePct: c.attendance.state === "ok" ? c.attendance.value : null,
      })),
    },
  });
  // The builder has one activity state and no independent voucher failure
  // input. Preserve the two narrower service outcomes before serialization.
  const costCard = vm.kpis.find((k) => k.id === "sponsor_cost_per_active");
  if (costCard && activityState === "ok" && cost.costPerActiveLearnerState !== "ok") {
    costCard.figure =
      cost.costPerActiveLearnerState === "suppressed"
        ? { state: "withheld", reason: "small_group" }
        : { state: cost.costPerActiveLearnerState };
  }
  if (!issues) {
    vm.voucherMix = {
      kind: "stacked_bar",
      total: { state: list.error ?? "unavailable" },
      basis: { kind: "complete" },
      segments: [],
    };
  }
  return {
    vm,
    readAt,
    organization: d.organizationName,
    bought: seats.bought,
    available: seats.available,
    waiting: seats.waitlisted,
    renewals: d.pendingRenewalRequests,
    term: d.term.daysRemaining,
    issues,
    voucherError: list.error,
    impactError: r?.cohortsState === "ok" ? undefined : (report.error ?? ("unavailable" as Failure)),
    impactAt: r?.generatedAt,
    overall: r ? projectRow(r.overall) : undefined,
    minutes: rows.map(({ id, label, minutes }) => ({ id, label, value: minutes })),
  };
}

export type SponsorHomeData = Awaited<ReturnType<typeof readSponsorHome>>;
