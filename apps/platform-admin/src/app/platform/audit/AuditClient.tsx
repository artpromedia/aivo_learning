"use client";

import { Badge } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { AuditRow } from "@/lib/platform-api/types";

export function AuditClient({
  rows,
  canManage,
}: {
  rows: AuditRow[];
  canManage: boolean;
}) {
  const columns: Column<AuditRow>[] = [
    { key: "occurredAt", label: "Time", sortValue: (r) => r.occurredAt, cell: (r) => <span className="text-slate-400">{r.occurredAt}</span> },
    { key: "actor", label: "Actor", sortValue: (r) => r.actor, cell: (r) => <span>{r.actor}</span> },
    { key: "action", label: "Action", sortValue: (r) => r.action, cell: (r) => <code>{r.action}</code> },
    { key: "target", label: "Target", sortValue: (r) => r.target, cell: (r) => <span>{r.target}</span> },
    { key: "outcome", label: "Outcome", sortValue: (r) => r.outcome, cell: (r) => <Badge tone={r.outcome === "success" ? "ok" : "danger"}>{r.outcome}</Badge> },
  ];

  return (
    <DataTable
      heading="Audit events"
      rows={rows}
      columns={columns}
      canManage={canManage}
    />
  );
}
