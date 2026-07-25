"use client";

import { useMemo } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { BillingRow } from "@/lib/platform-api/types";

/** The grid contract requires a stable per-row id; BillingRow carries none. */
type BillingAccountRow = BillingRow & { id: string };

const statusTone = (s: BillingRow["status"]) =>
  s === "current" ? "ok" : s === "past_due" ? "danger" : "neutral";

// Client-safe port of the getBillingRows adapter — server.ts is "server-only"
// and must not be imported here.
const adaptAccount = (wire: unknown): BillingAccountRow => {
  const r = wire as Record<string, unknown>;
  const tenant = r?.tenantName ?? r?.tenantId;
  const status = String(r?.status ?? "").toLowerCase();
  return {
    id: String(r?.id ?? r?.accountId ?? r?.tenantId ?? r?.tenantName ?? "—"),
    tenant: tenant == null ? "—" : String(tenant),
    plan: r?.plan == null ? "—" : String(r.plan),
    mrr: Number(r?.mrr ?? 0),
    seats: Number(r?.seats ?? 0),
    status: status.includes("past") ? "past_due" : status.includes("cancel") ? "canceled" : "current",
  };
};

/**
 * Cross-tenant billing accounts on the server-cursor grid: search, tabs, sort
 * and paging round-trip through admin-svc; the browser holds one page, never
 * the full accounts array.
 */
export function BillingClient({ canManage }: { canManage: boolean }) {
  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/billing/accounts", adaptAccount), []);

  const columns: GridColumn<BillingAccountRow>[] = [
    { key: "tenant", label: "Tenant", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.tenant}</span> },
    { key: "plan", label: "Plan", sortable: true, cardRole: "badge", cell: (r) => <Badge tone="info">{r.plan}</Badge> },
    { key: "mrr", label: "MRR", align: "right", sortable: true, cell: (r) => <span className="font-bold tabular-nums text-ink">{`$${r.mrr.toLocaleString()}`}</span> },
    { key: "seats", label: "Seats", align: "right", sortable: true, cell: (r) => <span className="tabular-nums">{r.seats.toLocaleString()}</span> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  ];

  return (
    <AdminDataGrid
      heading="Billing accounts"
      columns={columns}
      fetcher={fetcher}
      rowName={(r) => r.tenant}
      canManage={canManage}
      tabs={[
        // Tab KEYS must equal the old DataTable labels so ?tab= deep links keep resolving.
        { key: "Current", label: "Current" },
        { key: "Past due", label: "Past due" },
        { key: "Canceled", label: "Canceled" },
      ]}
      emptyTitle="No billing accounts yet"
      emptyBody="Accounts appear here as tenants activate paid plans."
    />
  );
}
