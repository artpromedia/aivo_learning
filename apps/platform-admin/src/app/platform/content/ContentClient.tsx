"use client";

import { Badge } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { ContentItemRow } from "@/lib/platform-api/types";

const statusTone = (s: ContentItemRow["status"]) =>
  s === "published" ? "ok" : s === "in_review" ? "warn" : "neutral";

/**
 * Client island for the global content table. Read-only: defines columns + tabs
 * and renders the shared DataTable. No mutations, drawer, or step-up.
 */
export function ContentClient({
  rows,
  canManage,
}: {
  rows: ContentItemRow[];
  canManage: boolean;
}) {
  const columns: Column<ContentItemRow>[] = [
    { key: "title", label: "Title", sortValue: (r) => r.title, cell: (r) => <span className="font-bold text-ink">{r.title}</span> },
    { key: "kind", label: "Kind", sortValue: (r) => r.kind, cell: (r) => <Badge tone="neutral">{r.kind}</Badge> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "owner", label: "Owner", sortValue: (r) => r.owner, cell: (r) => <span className="text-slate-700">{r.owner}</span> },
    { key: "updatedAt", label: "Updated", sortValue: (r) => r.updatedAt, cell: (r) => <span className="text-slate-400">{r.updatedAt}</span> },
  ];

  return (
    <DataTable
      heading="All content"
      rows={rows}
      columns={columns}
      canManage={canManage}
      tabs={[
        { label: "Published", predicate: (r) => r.status === "published" },
        { label: "In review", predicate: (r) => r.status === "in_review" },
        { label: "Draft", predicate: (r) => r.status === "draft" },
      ]}
    />
  );
}
