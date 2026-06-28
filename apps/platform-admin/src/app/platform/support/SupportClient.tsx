"use client";

import { Badge } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { SupportTicketRow } from "@/lib/platform-api/types";

const priorityTone = (p: SupportTicketRow["priority"]) =>
  p === "urgent" || p === "high" ? "danger" : "neutral";

const statusTone = (s: SupportTicketRow["status"]) =>
  s === "escalated" ? "danger" : s === "closed" ? "ok" : "warn";

/**
 * Client island for the support table. Read-only: defines columns + tabs and
 * renders the shared DataTable. No mutations, drawer, or step-up.
 */
export function SupportClient({
  rows,
  canManage,
}: {
  rows: SupportTicketRow[];
  canManage: boolean;
}) {
  const columns: Column<SupportTicketRow>[] = [
    { key: "id", label: "Ticket", sortValue: (r) => r.id, cell: (r) => <code className="text-[12px] text-slate-600">{r.id}</code> },
    { key: "subject", label: "Subject", sortValue: (r) => r.subject, cell: (r) => <span className="font-bold text-ink">{r.subject}</span> },
    { key: "tenant", label: "Tenant", sortValue: (r) => r.tenant, cell: (r) => <span className="text-slate-700">{r.tenant}</span> },
    { key: "priority", label: "Priority", sortValue: (r) => r.priority, cell: (r) => <Badge tone={priorityTone(r.priority)}>{r.priority}</Badge> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "updatedAt", label: "Updated", sortValue: (r) => r.updatedAt, cell: (r) => <span className="text-slate-400">{r.updatedAt}</span> },
  ];

  return (
    <DataTable
      heading="All cases"
      rows={rows}
      columns={columns}
      canManage={canManage}
      tabs={[
        { label: "Open", predicate: (r) => r.status === "open" },
        { label: "Pending", predicate: (r) => r.status === "pending" },
        { label: "Escalated", predicate: (r) => r.status === "escalated" },
        { label: "Closed", predicate: (r) => r.status === "closed" },
      ]}
    />
  );
}
