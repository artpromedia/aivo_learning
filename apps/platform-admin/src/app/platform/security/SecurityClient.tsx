"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { resolveIncident } from "@/lib/platform-api";
import type { Result, SecurityIncidentRow } from "@/lib/platform-api/types";

const severityTone = (s: SecurityIncidentRow["severity"]) =>
  s === "critical" || s === "high" ? "danger" : s === "medium" ? "warn" : "neutral";
const statusTone = (s: SecurityIncidentRow["status"]) =>
  s === "resolved" ? "ok" : s === "investigating" ? "warn" : "neutral";

// Client-safe copy of the server.ts incident adapter — this file must not
// import from server.ts ("server-only").
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

const adaptIncident = (wire: unknown): SecurityIncidentRow => {
  const r = wire as Record<string, unknown>;
  const s = str(r?.status).toLowerCase();
  return {
    id: str(r?.id),
    severity: str(r?.severity ?? "low").toLowerCase() as SecurityIncidentRow["severity"],
    title: str(r?.title ?? r?.summary, "incident"),
    status: (s.includes("resolv") || s.includes("closed")
      ? "resolved"
      : s.includes("invest") || s.includes("review")
        ? "investigating"
        : "open") as SecurityIncidentRow["status"],
    openedAt: iso(r?.detectedAt ?? r?.createdAt),
  };
};

/**
 * Incident list on the server-cursor grid: the browser holds one page, not the
 * full incident history. Tab keys equal the old DataTable labels so existing
 * `?tab=` deep links keep resolving to the same views.
 */
export function SecurityClient({
  canManage,
  operator,
}: {
  canManage: boolean;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  // The grid's data no longer comes through the server component, so
  // router.refresh() (inside useStepUp) only refreshes the stat strip; the
  // reload counter is what re-fetches the current grid page after a mutation.
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const mutate = (action: string, fn: () => Promise<Result<unknown>>) =>
    run(action, async () => {
      const res = await fn();
      if (res.status === "success") setReload((n) => n + 1);
      return res;
    });

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/security/incidents", adaptIncident), []);

  const columns: GridColumn<SecurityIncidentRow>[] = [
    { key: "severity", label: "Severity", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={severityTone(r.severity)}>{r.severity}</Badge> },
    { key: "title", label: "Title", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.title}</span> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "openedAt", label: "Opened", sortable: true, cell: (r) => <span className="text-slate-400">{r.openedAt}</span> },
  ];

  const rowActions = (r: SecurityIncidentRow): GridRowAction<SecurityIncidentRow>[] =>
    r.status !== "resolved"
      ? [
          {
            label: "Resolve incident", manage: true,
            onSelect: () =>
              setConfirm({
                title: `Resolve ${r.title}?`,
                confirmLabel: "Resolve", tone: "neutral", needReason: true,
                onConfirm: (reason) => mutate("security.policy.write", () => resolveIncident(r.id, reason!)),
              }),
          },
        ]
      : [];

  return (
    <>
      <AdminDataGrid
        heading="Incidents"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.title}
        canManage={canManage}
        rowActions={rowActions}
        reloadKey={reload}
        tabs={[
          { key: "Open", label: "Open" },
          { key: "Investigating", label: "Investigating" },
          { key: "Resolved", label: "Resolved" },
        ]}
        emptyTitle="No security incidents"
        emptyBody="Incidents raised by detection systems or operators appear here."
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
