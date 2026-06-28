"use client";

import { Badge } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { ComplianceRow } from "@/lib/platform-api/types";

const statusTone = (s: ComplianceRow["status"]) =>
  s === "met" ? "ok" : s === "gap" ? "danger" : "warn";

export function ComplianceClient({
  rows,
  canManage,
}: {
  rows: ComplianceRow[];
  canManage: boolean;
}) {
  const columns: Column<ComplianceRow>[] = [
    { key: "framework", label: "Framework", sortValue: (r) => r.framework, cell: (r) => <span className="font-bold text-ink">{r.framework}</span> },
    { key: "control", label: "Control", sortValue: (r) => r.control, cell: (r) => <span>{r.control}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "evidence", label: "Evidence", sortValue: (r) => r.evidence ?? "", cell: (r) => <span>{r.evidence ?? "—"}</span> },
  ];

  return (
    <DataTable
      heading="Controls"
      rows={rows.map((r, i) => ({ ...r, id: `${r.framework}-${r.control}-${i}` }))}
      columns={columns}
      canManage={canManage}
      tabs={[
        { label: "Met", predicate: (r) => r.status === "met" },
        { label: "In progress", predicate: (r) => r.status === "in_progress" },
        { label: "Gaps", predicate: (r) => r.status === "gap" },
      ]}
    />
  );
}
