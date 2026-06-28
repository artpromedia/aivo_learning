"use client";

import { useState } from "react";
import { Badge } from "@/components/primitives";
import { DataTable, type Column, type RowAction } from "@/components/ui/DataTable";
import { EntityCell } from "@/components/ui/StatStrip";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { TenantDrawer } from "./TenantDrawer";
import { suspendTenant, reactivateTenant } from "@/lib/platform-api";
import type { TenantRow } from "@/lib/platform-api/types";

const statusTone = (s: string) => (s === "active" ? "ok" : s === "trial" ? "warn" : "danger");

/**
 * Client island for the tenants table. Owns: row drawer, kebab actions, and
 * confirm-with-reason gating. Mutations go through the BFF (which re-checks
 * authorization + step-up and writes the audit event); high-risk ones open the
 * StepUpDialog via useStepUp and retry on elevation.
 */
export function TenantsClient({
  rows,
  canManage,
  operator,
}: {
  rows: TenantRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const { run, node } = useStepUp(operator);

  const columns: Column<TenantRow>[] = [
    { key: "name", label: "Tenant", sortValue: (r) => r.name, cell: (r) => <EntityCell name={r.name} mono={r.mono} color={r.color} sub={r.type} /> },
    { key: "plan", label: "Plan", sortValue: (r) => r.plan ?? "", cell: (r) => <Badge tone="info">{r.plan ?? "—"}</Badge> },
    { key: "seats", label: "Seats", align: "right", sortValue: (r) => r.seats, cell: (r) => <span className="font-bold tabular-nums text-ink">{r.seats.toLocaleString()}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "created", label: "Created", sortValue: (r) => r.created, cell: (r) => <span className="text-slate-400">{r.created}</span> },
  ];

  const rowActions = (r: TenantRow): RowAction<TenantRow>[] => [
    { label: "View tenant details", onSelect: () => setOpenId(r.id) },
    r.status === "suspended"
      ? {
          label: "Reactivate tenant", manage: true,
          onSelect: () =>
            setConfirm({
              title: `Reactivate ${r.name}?`, body: "Restores access for learners and staff.",
              confirmLabel: "Reactivate", tone: "neutral", needReason: true,
              onConfirm: (reason) => run("tenant.reactivate", () => reactivateTenant(r.id, reason)),
            }),
        }
      : {
          label: "Suspend tenant", manage: true, danger: true,
          onSelect: () =>
            setConfirm({
              title: `Suspend ${r.name}?`,
              body: "Learners and staff lose access immediately. This is reversible.",
              confirmLabel: "Suspend tenant", tone: "danger", needReason: true,
              onConfirm: (reason) => run("tenant.suspend", () => suspendTenant(r.id, reason!)),
            }),
        },
  ];

  return (
    <>
      <DataTable
        heading="All tenants"
        rows={rows}
        columns={columns}
        canManage={canManage}
        selectable
        onRowClick={(r) => setOpenId(r.id)}
        rowActions={rowActions}
        tabs={[
          { label: "Active", predicate: (r) => r.status === "active" },
          { label: "Trial", predicate: (r) => r.status === "trial" },
          { label: "Suspended", predicate: (r) => r.status === "suspended" },
        ]}
      />
      <TenantDrawer
        tenant={rows.find((r) => r.id === openId) ?? null}
        canManage={canManage}
        onClose={() => setOpenId(null)}
        onConfirm={setConfirm}
        run={run}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
