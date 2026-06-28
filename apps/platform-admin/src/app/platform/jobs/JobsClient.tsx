"use client";

import { useState } from "react";
import { Badge } from "@/components/primitives";
import { DataTable, type Column, type RowAction } from "@/components/ui/DataTable";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { runJob } from "@/lib/platform-api";
import type { JobRow } from "@/lib/platform-api/types";

const statusTone = (s: JobRow["status"]) => (s === "ok" ? "ok" : s === "running" ? "warn" : "danger");

export function JobsClient({
  rows,
  canManage,
  operator,
}: {
  rows: JobRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run, node } = useStepUp(operator);

  const columns: Column<JobRow>[] = [
    { key: "name", label: "Job", sortValue: (r) => r.name, cell: (r) => <span className="font-bold text-ink">{r.name}</span> },
    { key: "schedule", label: "Schedule", sortValue: (r) => r.schedule, cell: (r) => <code>{r.schedule}</code> },
    { key: "lastRun", label: "Last run", sortValue: (r) => r.lastRun, cell: (r) => <span className="text-slate-400">{r.lastRun}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  ];

  const rowActions = (r: JobRow): RowAction<JobRow>[] => [
    {
      label: "Run now", manage: true,
      onSelect: () =>
        setConfirm({
          title: `Run ${r.name} now?`,
          confirmLabel: "Run job", tone: "neutral", needReason: false,
          onConfirm: () => run("jobs.destructive", () => runJob(r.id)),
        }),
    },
  ];

  return (
    <>
      <DataTable
        heading="Jobs"
        rows={rows}
        columns={columns}
        canManage={canManage}
        rowActions={rowActions}
        tabs={[
          { label: "OK", predicate: (r) => r.status === "ok" },
          { label: "Running", predicate: (r) => r.status === "running" },
          { label: "Failed", predicate: (r) => r.status === "failed" },
        ]}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
