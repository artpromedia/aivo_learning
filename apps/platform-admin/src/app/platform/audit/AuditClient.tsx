"use client";

import { useMemo } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { AuditRow } from "@/lib/platform-api/types";

// Client-safe port of the server adapter (server.ts is server-only): tolerant
// of audit-svc field names (createdAt/actorEmail/resourceId) and the console's
// own (occurredAt/actor/target); only an outcome starting "fail…" is a failure.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

const adaptAuditEvent = (wire: unknown): AuditRow => {
  const r = wire as Record<string, unknown>;
  return {
    id: str(r?.id),
    occurredAt: iso(r?.createdAt ?? r?.occurredAt),
    actor: str(r?.actorEmail ?? r?.actorId ?? r?.actor),
    action: str(r?.action),
    target: str(r?.resourceId ?? r?.resourceType ?? r?.target, "—"),
    outcome: (str(r?.outcome ?? "success").toLowerCase().startsWith("fail")
      ? "failure"
      : "success") as AuditRow["outcome"],
  };
};

/**
 * Global audit trail on the server-cursor grid. The hash-chained log is
 * append-only and unbounded, so the browser holds ONE page and a cursor —
 * the full trail never crosses to the client (D20). The trail is read-only:
 * no row actions, no mutations, nothing to reload after.
 */
export function AuditClient({ canManage }: { canManage: boolean }) {
  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/audit-log", adaptAuditEvent), []);

  const columns: GridColumn<AuditRow>[] = [
    { key: "occurredAt", label: "Time", sortable: true, cell: (r) => <span className="text-slate-400">{r.occurredAt}</span> },
    { key: "actor", label: "Actor", sortable: true, cell: (r) => <span>{r.actor}</span> },
    { key: "action", label: "Action", sortable: true, cardRole: "title", cell: (r) => <code>{r.action}</code> },
    { key: "target", label: "Target", sortable: true, cell: (r) => <span>{r.target}</span> },
    { key: "outcome", label: "Outcome", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={r.outcome === "success" ? "ok" : "danger"}>{r.outcome}</Badge> },
  ];

  return (
    <AdminDataGrid
      heading="Audit events"
      columns={columns}
      fetcher={fetcher}
      rowName={(r) => `${r.action} by ${r.actor}`}
      canManage={canManage}
      emptyTitle="No audit events yet"
      emptyBody="Events appear here as operators and services act across tenants."
    />
  );
}
