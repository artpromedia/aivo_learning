"use client";

import { Badge } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { ImpersonationRow } from "@/lib/platform-api/types";

const statusTone = (s: ImpersonationRow["status"]) => (s === "active" ? "warn" : "neutral");

/**
 * Client island for the impersonation audit table. Read-only: defines columns +
 * tabs and renders the shared DataTable. No mutations, drawer, or step-up.
 */
export function ImpersonationClient({
  rows,
  canManage,
}: {
  rows: ImpersonationRow[];
  canManage: boolean;
}) {
  const columns: Column<ImpersonationRow>[] = [
    { key: "actor", label: "Actor", sortValue: (r) => r.actor, cell: (r) => <span className="font-bold text-ink">{r.actor}</span> },
    { key: "subject", label: "Subject", sortValue: (r) => r.subject, cell: (r) => <span className="text-slate-700">{r.subject}</span> },
    { key: "reason", label: "Reason", sortValue: (r) => r.reason, cell: (r) => <span className="text-slate-700">{r.reason}</span> },
    { key: "startedAt", label: "Started", sortValue: (r) => r.startedAt, cell: (r) => <span className="text-slate-400">{r.startedAt}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  ];

  return (
    <DataTable
      heading="All sessions"
      rows={rows}
      columns={columns}
      canManage={canManage}
      tabs={[
        { label: "Active", predicate: (r) => r.status === "active" },
        { label: "Ended", predicate: (r) => r.status === "ended" },
      ]}
    />
  );
}
