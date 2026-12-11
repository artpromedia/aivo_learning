import "server-only";
import { parseSeatUtilizationSummary } from "@aivo/admin-contracts";
import { z } from "zod";
import { svcJsonMeta } from "@/lib/platform-api/server";
import type { AiCostRow, SeatsRead, OverviewSourceResult, SecurityIncidentRow, SupportTicketRow, UsageTrends } from "@/lib/platform-api/types";
import { PERIOD_DAYS, type DashboardAccount, type Period } from "./types";

const count = z.number().int().nonnegative();
const stamp = z.string().datetime({ offset: true });
const id = z.string().min(1);
const account = z.object({
  id, tenantId: id, tenantName: z.string().nullable(), plan: z.string().nullable(),
  currency: z.string().nullable(), status: z.string().nullable(),
  mrrCents: count.nullable(), seats: count.nullable(),
});
const ticket = z.object({
  id, tenantId: id.nullable(), subject: z.string(), assigneeId: id.nullable(), updatedAt: stamp.nullable(),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  status: z.enum(["open", "in_progress", "escalated", "resolved", "closed"]),
});
const severity = { sev1: "critical", sev2: "high", sev3: "medium", sev4: "low" } as const;
const incident = z.object({
  id, title: z.string(), detectedAt: stamp.nullable(),
  severity: z.enum(["sev1","sev2","sev3","sev4"]),
  status: z.enum(["open","investigating","mitigating","resolved","post_mortem"]),
});
type Result<T> = { data: T; empty: boolean; sourceAsOf?: string; missingSources?: string[] };

/** Reject malformed envelopes before an adapter can turn a missing series into zeros. */
async function read<T>(path: string, name: string, adapt: (body: unknown) => Result<T>): Promise<OverviewSourceResult<T>> {
  const source = "admin-svc · " + name;
  const meta = await svcJsonMeta("admin", "/api/admin-svc/" + path);
  const readAt = new Date().toISOString();
  if (!meta.ok) {
    const state = meta.reason === "unconfigured" ? "not_configured"
      : meta.reason === "forbidden" || meta.reason === "no_session" || meta.status === 401 ? "permission_limited" : "unavailable";
    return { source, readAt, data: null, state, reasonCode: meta.reason, retryable: state === "unavailable" };
  }
  try {
    const { empty, ...result } = adapt(meta.body);
    return { source, readAt, ...result, state: result.missingSources?.length ? "partial" : empty ? "empty" : "ok" };
  } catch {
    return { source, readAt, state: "unavailable", data: null, reasonCode: "adapter_error" };
  }
}

export const commandReaders = {
  billing: () => read<DashboardAccount[]>("billing/accounts", "billing accounts", body => {
    const { accounts, missingSources, sourceAsOf } = z.object({
      accounts: z.array(account), missingSources: z.array(z.string()), sourceAsOf: stamp,
    }).parse(body);
    if (new Set(accounts.map(row => row.tenantId)).size !== accounts.length) throw new Error("duplicate_account");
    return { sourceAsOf, missingSources, empty: !accounts.length, data: accounts.map(row => ({
      id: row.id, tenant: row.tenantName || row.tenantId, plan: row.plan || "—", seats: row.seats,
      status: row.status === "active" ? "current"
        : row.status === "past_due" || row.status === "canceled" || row.status === "trialing" ? row.status : "unknown",
      currency: row.currency?.toUpperCase() ?? null, mrr: row.mrrCents === null ? null : row.mrrCents / 100,
    })) };
  }),
  trends: (period: Period) => read<UsageTrends>("platform/usage-trends?days=" + PERIOD_DAYS[period], "usage-trends", body => {
    const { days, points, sourceAsOf } = z.object({
      days: z.literal(PERIOD_DAYS[period]), sourceAsOf: stamp,
      points: z.array(z.object({ day: z.string().date(), newUsers: count, newLearners: count })),
    }).parse(body);
    // The owner fills every UTC bucket, including measured zero days.
    if (points.length !== days || points.some(({ day }, index) =>
      day !== new Date(Date.parse(sourceAsOf) - (days - 1 - index) * 86400000).toISOString().slice(0, 10)
    )) throw new Error("invalid_series");
    return { sourceAsOf, empty: false, data: { days, points, ok: true } };
  }),
  seats: () => read<SeatsRead>("seats","seats",body => {
    const {seats,totals,page,sourceAsOf} = z.object({
      sourceAsOf:stamp,totals:z.unknown(),page:z.object({truncated:z.boolean(),total:count}),
      seats:z.array(z.object({
        tenantId:id,name:z.string(),type:z.string(),seatLimit:count.nullable(),
        used:count,allocated:count.nullable(),utilizationPct:count.nullable(),
        status:z.enum(["ok","warn","over","unlimited"]),
      })),
    }).parse(body);
    const summary = parseSeatUtilizationSummary(totals);
    const truncated = page.truncated || page.total > seats.length;
    return {sourceAsOf,empty:!page.total,data:{rows:seats,totals:summary,truncated},
      missingSources:truncated && !summary ? ["totals"] : undefined};
  }),
  aiCosts: () => read<AiCostRow[]>("platform/ai-costs","ai costs",body => {
    const {tenants,sourceAsOf} = z.object({
      sourceAsOf:stamp.nullish(),tenants:z.array(z.object({
        tenantId:id,tenantName:z.string().nullable(),tenantType:z.string().nullable(),
        requestCount24h:count,estimatedCostUsd24h:z.number().finite().nonnegative(),
        budget:z.object({budgetAvailable:z.boolean(),warned:z.boolean(),exceeded:z.boolean()}),
      })),
    }).parse(body);
    return {sourceAsOf:sourceAsOf ?? undefined,empty:!tenants.length,
      missingSources:tenants.some(row => !row.budget.budgetAvailable) ? ["budget"] : undefined,
      data:tenants.map(row => ({
        ...row.budget,tenant:row.tenantName || row.tenantId,type:row.tenantType ?? "—",
        requests24h:row.requestCount24h,costUsd24h:row.estimatedCostUsd24h,
      }))};
  }),
  support: () => read<SupportTicketRow[]>("support/tickets", "support tickets", body => {
    const { tickets, asOf } = z.object({ tickets: z.array(ticket).max(50), asOf: stamp.optional() }).parse(body);
    return { sourceAsOf: asOf, empty: !tickets.length, data: tickets.map(row => ({
      ...row, tenant: row.tenantId ?? "—", updatedAt: row.updatedAt ?? "",
    })) };
  }),
  security: () => read<SecurityIncidentRow[]>("security/incidents", "security incidents", body => {
    const { incidents } = z.object({ incidents: z.array(incident) }).parse(body);
    return { empty: !incidents.length, data: incidents.map(row => ({
      id: row.id, title: row.title, severity: severity[row.severity], openedAt: row.detectedAt ?? "",
      status: row.status === "post_mortem" ? "resolved" : row.status === "mitigating" ? "investigating" : row.status,
    })) };
  }),
};
