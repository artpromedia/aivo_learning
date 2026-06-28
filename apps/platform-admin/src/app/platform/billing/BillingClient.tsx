"use client";

import { Badge } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { BillingRow } from "@/lib/platform-api/types";

const statusTone = (s: BillingRow["status"]) =>
  s === "current" ? "ok" : s === "past_due" ? "danger" : "neutral";

export function BillingClient({
  rows,
  canManage,
}: {
  rows: BillingRow[];
  canManage: boolean;
}) {
  const columns: Column<BillingRow>[] = [
    { key: "tenant", label: "Tenant", sortValue: (r) => r.tenant, cell: (r) => <span className="font-bold text-ink">{r.tenant}</span> },
    { key: "plan", label: "Plan", sortValue: (r) => r.plan, cell: (r) => <Badge tone="info">{r.plan}</Badge> },
    { key: "mrr", label: "MRR", align: "right", sortValue: (r) => r.mrr, cell: (r) => <span className="font-bold tabular-nums text-ink">{`$${r.mrr.toLocaleString()}`}</span> },
    { key: "seats", label: "Seats", align: "right", sortValue: (r) => r.seats, cell: (r) => <span className="tabular-nums">{r.seats.toLocaleString()}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  ];

  return (
    <DataTable
      heading="Billing accounts"
      rows={rows.map((r, i) => ({ ...r, id: `${r.tenant}-${i}` }))}
      columns={columns}
      canManage={canManage}
      tabs={[
        { label: "Current", predicate: (r) => r.status === "current" },
        { label: "Past due", predicate: (r) => r.status === "past_due" },
        { label: "Canceled", predicate: (r) => r.status === "canceled" },
      ]}
    />
  );
}
