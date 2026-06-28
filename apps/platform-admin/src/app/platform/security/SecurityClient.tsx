"use client";

import { useState } from "react";
import { Badge } from "@/components/primitives";
import { DataTable, type Column, type RowAction } from "@/components/ui/DataTable";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { resolveIncident } from "@/lib/platform-api";
import type { SecurityIncidentRow } from "@/lib/platform-api/types";

const severityTone = (s: SecurityIncidentRow["severity"]) =>
  s === "critical" || s === "high" ? "danger" : s === "medium" ? "warn" : "neutral";
const statusTone = (s: SecurityIncidentRow["status"]) =>
  s === "resolved" ? "ok" : s === "investigating" ? "warn" : "neutral";

export function SecurityClient({
  rows,
  canManage,
  operator,
}: {
  rows: SecurityIncidentRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run, node } = useStepUp(operator);

  const columns: Column<SecurityIncidentRow>[] = [
    { key: "severity", label: "Severity", sortValue: (r) => r.severity, cell: (r) => <Badge tone={severityTone(r.severity)}>{r.severity}</Badge> },
    { key: "title", label: "Title", sortValue: (r) => r.title, cell: (r) => <span className="font-bold text-ink">{r.title}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "openedAt", label: "Opened", sortValue: (r) => r.openedAt, cell: (r) => <span className="text-slate-400">{r.openedAt}</span> },
  ];

  const rowActions = (r: SecurityIncidentRow): RowAction<SecurityIncidentRow>[] =>
    r.status !== "resolved"
      ? [
          {
            label: "Resolve incident", manage: true,
            onSelect: () =>
              setConfirm({
                title: `Resolve ${r.title}?`,
                confirmLabel: "Resolve", tone: "neutral", needReason: true,
                onConfirm: (reason) => run("security.policy.write", () => resolveIncident(r.id, reason!)),
              }),
          },
        ]
      : [];

  return (
    <>
      <DataTable
        heading="Incidents"
        rows={rows}
        columns={columns}
        canManage={canManage}
        rowActions={rowActions}
        tabs={[
          { label: "Open", predicate: (r) => r.status === "open" },
          { label: "Investigating", predicate: (r) => r.status === "investigating" },
          { label: "Resolved", predicate: (r) => r.status === "resolved" },
        ]}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
