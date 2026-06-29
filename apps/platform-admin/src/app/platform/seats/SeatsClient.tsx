"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { DataTable, type Column, type RowAction } from "@/components/ui/DataTable";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { setTenantSeatLimit } from "@/lib/platform-api";
import type { SeatRow } from "@/lib/platform-api/types";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

const statusTone = (s: SeatRow["status"]): "ok" | "warn" | "danger" | "info" =>
  s === "over" ? "danger" : s === "warn" ? "warn" : s === "unlimited" ? "info" : "ok";
const statusLabel = (s: SeatRow["status"]) => (s === "over" ? "over capacity" : s);

/** Inline utilization bar; turns amber ≥90%, red when over capacity. */
function UtilBar({ row }: { row: SeatRow }) {
  if (row.seatLimit == null) return <span className="text-slate-400">Unlimited</span>;
  const pct = row.utilizationPct ?? 0;
  const color = row.status === "over" ? "bg-rose-500" : row.status === "warn" ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-28 overflow-hidden rounded-full bg-plane-100">
        <div className={`h-full ${color}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className="tabular-nums text-[12px] text-slate-500">
        {row.used.toLocaleString()}/{row.seatLimit.toLocaleString()} ({pct}%)
      </span>
    </div>
  );
}

function AdjustCapDialog({
  row,
  onCancel,
  onSubmit,
}: {
  row: SeatRow;
  onCancel: () => void;
  onSubmit: (seatLimit: number | null) => Promise<void>;
}) {
  const [value, setValue] = useState(row.seatLimit == null ? "" : String(row.seatLimit));
  const [unlimited, setUnlimited] = useState(row.seatLimit == null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Adjust seat cap" className="w-[min(460px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-heading text-lg font-semibold text-ink">Adjust seat cap — {row.name}</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Currently using <b>{row.used.toLocaleString()}</b> seats. Raising the cap lets provisioning
          continue; lowering it blocks new learners but never removes existing ones.
        </p>
        <label className="mt-4 flex items-center gap-2 text-[13px] font-semibold text-slate-600">
          <input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} />
          Unlimited (no cap)
        </label>
        {!unlimited ? (
          <label className="mt-3 block text-xs font-bold text-slate-600">
            Seat cap
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/[^0-9]/g, ""))}
              inputMode="numeric"
              placeholder="e.g. 500"
              className={FIELD}
            />
          </label>
        ) : null}
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const next = unlimited ? null : Number(value);
              if (!unlimited && (!Number.isInteger(next) || (next as number) < 0)) {
                return setErr("Enter a non-negative whole number, or choose Unlimited.");
              }
              if (!unlimited && (next as number) < row.used) {
                setErr(`Note: ${row.used} seats are in use; new provisioning will be blocked until usage drops below ${next}.`);
              }
              setBusy(true);
              try {
                await onSubmit(next);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Save cap"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function SeatsClient({
  rows,
  canManage,
  operator,
}: {
  rows: SeatRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const [editing, setEditing] = useState<SeatRow | null>(null);
  const { run, node } = useStepUp(operator);

  const columns: Column<SeatRow>[] = [
    { key: "name", label: "Tenant", sortValue: (r) => r.name, cell: (r) => (
      <div><div className="font-semibold text-ink">{r.name}</div><span className="text-[11.5px] capitalize text-slate-400">{r.type}</span></div>
    ) },
    { key: "utilizationPct", label: "Utilization", sortValue: (r) => r.utilizationPct ?? -1, cell: (r) => <UtilBar row={r} /> },
    { key: "used", label: "In use", align: "right", sortValue: (r) => r.used, cell: (r) => <span className="tabular-nums text-slate-500">{r.used.toLocaleString()}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{statusLabel(r.status)}</Badge> },
  ];

  const rowActions = (r: SeatRow): RowAction<SeatRow>[] => [
    { label: "Adjust seat cap", manage: true, onSelect: () => setEditing(r) },
  ];

  return (
    <>
      <DataTable
        heading="Seat utilization"
        rows={rows.map((r) => ({ ...r, id: r.tenantId }))}
        columns={columns}
        canManage={canManage}
        rowActions={rowActions}
        tabs={[
          { label: "Over capacity", predicate: (r) => r.status === "over" },
          { label: "Near capacity", predicate: (r) => r.status === "warn" },
          { label: "Healthy", predicate: (r) => r.status === "ok" },
        ]}
      />
      {editing ? (
        <AdjustCapDialog
          row={editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (seatLimit) => {
            const t = editing;
            setEditing(null);
            await run("billing.mutate", () => setTenantSeatLimit(t.tenantId, seatLimit));
          }}
        />
      ) : null}
      {node}
    </>
  );
}
