"use client";

import { useMemo } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { ImpersonationRow } from "@/lib/platform-api/types";

const statusTone = (s: ImpersonationRow["status"]) => (s === "active" ? "warn" : "neutral");

// Client-safe mirrors of server.ts's defensive coercions — this file must not
// import "server-only" code.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

// Wire → row adapter for identity-svc GET /api/impersonation/history; the
// session is "active" precisely while it has no endedAt.
const adaptSession = (wire: unknown): ImpersonationRow => {
  const r = wire as Record<string, unknown>;
  return {
    id: str(r?.id),
    actor: str(r?.actorId ?? r?.actorEmail ?? r?.act),
    subject: str(r?.subjectId ?? r?.subjectEmail ?? r?.sub),
    reason: str(r?.reason ?? r?.justificationTicketId, "—"),
    startedAt: iso(r?.startedAt),
    endedAt: r?.endedAt ? iso(r.endedAt) : undefined,
    status: (r?.endedAt ? "ended" : "active") as ImpersonationRow["status"],
  };
};

/**
 * Client island for the impersonation audit table on the server-cursor grid.
 * Read-only: defines columns + server tabs; no mutations, drawer, or step-up.
 * Tab keys equal the old DataTable labels so ?tab= deep links keep working.
 */
export function ImpersonationClient({ canManage }: { canManage: boolean }) {
  const fetcher = useMemo(() => cursorFetcher("identity/api/impersonation/history", adaptSession), []);

  const columns: GridColumn<ImpersonationRow>[] = [
    { key: "actor", label: "Actor", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.actor}</span> },
    { key: "subject", label: "Subject", sortable: true, cell: (r) => <span className="text-slate-700">{r.subject}</span> },
    { key: "reason", label: "Reason", sortable: true, cell: (r) => <span className="text-slate-700">{r.reason}</span> },
    { key: "startedAt", label: "Started", sortable: true, cell: (r) => <span className="text-slate-400">{r.startedAt}</span> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  ];

  return (
    <AdminDataGrid
      heading="All sessions"
      columns={columns}
      fetcher={fetcher}
      rowName={(r) => `${r.actor} → ${r.subject}`}
      canManage={canManage}
      tabs={[
        { key: "Active", label: "Active" },
        { key: "Ended", label: "Ended" },
      ]}
      emptyTitle="No impersonation sessions"
      emptyBody="Sessions appear here when an operator starts an audited impersonation from the Tenants or Learners drawers."
    />
  );
}
