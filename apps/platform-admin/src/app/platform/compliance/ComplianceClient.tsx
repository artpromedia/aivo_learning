"use client";

import { useMemo } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { ComplianceRow } from "@/lib/platform-api/types";

const statusTone = (s: ComplianceRow["status"]) =>
  s === "met" ? "ok" : s === "gap" ? "danger" : "warn";

// The grid contract requires a stable row id; the wire may not carry one, so
// framework+control (unique per control) is the fallback identity.
type ComplianceGridRow = ComplianceRow & { id: string };

const adaptControl = (wire: unknown): ComplianceGridRow => {
  const r = wire as Record<string, unknown>;
  const framework = String(r?.category ?? "Control");
  const control = String(r?.label ?? r?.id ?? "");
  const s = String(r?.status ?? "").toLowerCase();
  return {
    id: String(r?.id ?? `${framework}-${control}`),
    framework,
    control,
    status: ["pass", "ok", "met", "green"].includes(s)
      ? "met"
      : ["fail", "gap", "red"].includes(s)
        ? "gap"
        : "in_progress",
    evidence: r?.evidence ? String(r.evidence) : undefined,
  };
};

/**
 * Compliance controls on the server-cursor grid (packet A3, off ui/DataTable).
 * Search, tabs, sort and paging round-trip through admin-svc; the browser holds
 * one page. Tab KEYS equal the old tab labels so ?tab= deep links keep working.
 */
export function ComplianceClient({ canManage }: { canManage: boolean }) {
  const fetcher = useMemo(
    () => cursorFetcher("admin/api/admin-svc/compliance/controls", adaptControl),
    [],
  );

  const columns: GridColumn<ComplianceGridRow>[] = [
    { key: "framework", label: "Framework", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.framework}</span> },
    { key: "control", label: "Control", sortable: true, cell: (r) => <span>{r.control}</span> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "evidence", label: "Evidence", sortable: true, cell: (r) => <span>{r.evidence ?? "—"}</span> },
  ];

  return (
    <AdminDataGrid
      heading="Controls"
      columns={columns}
      fetcher={fetcher}
      rowName={(r) => `${r.framework} ${r.control}`}
      canManage={canManage}
      tabs={[
        { key: "Met", label: "Met" },
        { key: "In progress", label: "In progress" },
        { key: "Gaps", label: "Gaps" },
      ]}
      emptyTitle="No controls yet"
      emptyBody="Controls appear here as compliance frameworks are mapped and evidence is attached."
    />
  );
}
