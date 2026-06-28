"use client";

import { useState } from "react";
import { Badge } from "@/components/primitives";
import { DataTable, type Column, type RowAction } from "@/components/ui/DataTable";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { toggleFlag } from "@/lib/platform-api";
import type { FeatureFlagRow } from "@/lib/platform-api/types";

type FlagRow = FeatureFlagRow & { id: string };

export function FeatureFlagsClient({
  rows,
  canManage,
  operator,
}: {
  rows: FeatureFlagRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run, node } = useStepUp(operator);

  const data: FlagRow[] = rows.map((r) => ({ ...r, id: r.key }));

  const columns: Column<FlagRow>[] = [
    { key: "key", label: "Key", sortValue: (r) => r.key, cell: (r) => <code>{r.key}</code> },
    { key: "description", label: "Description", sortValue: (r) => r.description, cell: (r) => <span className="text-slate-700">{r.description}</span> },
    { key: "scope", label: "Scope", sortValue: (r) => r.scope, cell: (r) => <Badge tone="neutral">{r.scope}</Badge> },
    { key: "rollout", label: "Rollout", align: "right", sortValue: (r) => r.rollout, cell: (r) => <span className="tabular-nums text-slate-700">{`${r.rollout}%`}</span> },
    { key: "state", label: "State", sortValue: (r) => (r.enabled ? 1 : 0), cell: (r) => <Badge tone={r.enabled ? "ok" : "neutral"}>{r.enabled ? "on" : "off"}</Badge> },
  ];

  const rowActions = (r: FlagRow): RowAction<FlagRow>[] => [
    {
      label: r.enabled ? "Disable flag" : "Enable flag", manage: true, danger: r.enabled,
      onSelect: () =>
        setConfirm({
          title: `${r.enabled ? "Disable" : "Enable"} ${r.key}?`,
          confirmLabel: r.enabled ? "Disable" : "Enable",
          tone: r.enabled ? "danger" : "neutral", needReason: true,
          onConfirm: (reason) => run("feature_flags.write", () => toggleFlag(r.key, !r.enabled, reason!)),
        }),
    },
  ];

  return (
    <>
      <DataTable
        heading="Feature flags"
        rows={data}
        columns={columns}
        canManage={canManage}
        rowActions={rowActions}
        tabs={[
          { label: "On", predicate: (r) => r.enabled },
          { label: "Off", predicate: (r) => !r.enabled },
        ]}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
