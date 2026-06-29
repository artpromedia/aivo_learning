"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { DataTable, type Column, type RowAction } from "@/components/ui/DataTable";
import { EntityCell } from "@/components/ui/StatStrip";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { TenantDrawer } from "./TenantDrawer";
import { suspendTenant, reactivateTenant, updateTenant } from "@/lib/platform-api";
import type { TenantRow } from "@/lib/platform-api/types";

const statusTone = (s: string) => (s === "active" ? "ok" : s === "trial" ? "warn" : "danger");

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

function EditOrgDialog({
  tenant,
  onCancel,
  onSubmit,
}: {
  tenant: TenantRow;
  onCancel: () => void;
  onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(tenant.name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Edit organization" className="w-[min(460px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-heading text-lg font-semibold text-ink">Edit organization</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">Rename the organization. The change is audited.</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          Organization name
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const trimmed = name.trim();
              if (trimmed.length < 2) return setErr("Enter a name (min 2 characters).");
              if (trimmed === tenant.name) return onCancel();
              setBusy(true);
              setErr(null);
              try {
                await onSubmit(trimmed);
              } catch {
                setErr("Save failed.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}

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
  const [editing, setEditing] = useState<TenantRow | null>(null);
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
    { label: "Edit organization", manage: true, onSelect: () => setEditing(r) },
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
        onEdit={(t) => setEditing(t)}
        run={run}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {editing ? (
        <EditOrgDialog
          tenant={editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (name) => {
            const t = editing;
            setEditing(null);
            await run("tenant.update", () => updateTenant(t.id, { name }));
          }}
        />
      ) : null}
      {node}
    </>
  );
}
