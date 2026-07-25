"use client";

import { useMemo } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { ContentItemRow } from "@/lib/platform-api/types";

const statusTone = (s: ContentItemRow["status"]) =>
  s === "published" ? "ok" : s === "in_review" ? "warn" : "neutral";

// Client-safe mirror of the server getter's row adapter (server.ts getContentRows):
// same field fallbacks, same status normalisation, no server-only imports.
const adaptContentItem = (wire: unknown): ContentItemRow => {
  const r = wire as Record<string, unknown>;
  const status = String(r?.status ?? "").toLowerCase();
  const updated = r?.updatedAt ?? r?.createdAt;
  return {
    id: String(r?.id ?? ""),
    title: String(r?.title ?? r?.name ?? ""),
    kind: "pack",
    status: status.includes("publish") ? "published" : status.includes("review") ? "in_review" : "draft",
    owner: String(r?.owner ?? r?.createdBy ?? "—"),
    updatedAt: (typeof updated === "string" ? updated : updated ? String(updated) : "").slice(0, 10),
  };
};

/**
 * Global content list on the server-cursor grid: search, tabs, sort and paging
 * round-trip through the BFF, so the browser holds one page — never the whole
 * library (D20). Read-only: no mutations, drawer, or step-up, hence no
 * reloadKey. Tab keys equal the old DataTable tab labels so existing ?tab=
 * deep links keep resolving.
 */
export function ContentClient({ canManage }: { canManage: boolean }) {
  const fetcher = useMemo(() => cursorFetcher("admin/api/admin/content-cms/packs", adaptContentItem), []);

  const columns: GridColumn<ContentItemRow>[] = [
    { key: "title", label: "Title", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.title}</span> },
    { key: "kind", label: "Kind", sortable: true, cardRole: "badge", cell: (r) => <Badge tone="neutral">{r.kind}</Badge> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "owner", label: "Owner", sortable: true, cell: (r) => <span className="text-slate-700">{r.owner}</span> },
    { key: "updatedAt", label: "Updated", sortable: true, cell: (r) => <span className="text-slate-400">{r.updatedAt}</span> },
  ];

  return (
    <AdminDataGrid
      heading="All content"
      columns={columns}
      fetcher={fetcher}
      rowName={(r) => r.title}
      canManage={canManage}
      tabs={[
        { key: "Published", label: "Published" },
        { key: "In review", label: "In review" },
        { key: "Draft", label: "Draft" },
      ]}
      emptyTitle="No content yet"
      emptyBody="Packs appear here as authors publish them to the platform library."
    />
  );
}
