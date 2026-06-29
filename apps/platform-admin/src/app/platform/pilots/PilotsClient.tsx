"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { EntityCell } from "@/components/ui/StatStrip";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { createPilot } from "@/lib/platform-api";
import type { TenantRow } from "@/lib/platform-api/types";

const statusTone = (s: TenantRow["status"]): "ok" | "warn" | "danger" =>
  s === "active" ? "ok" : s === "trial" ? "warn" : "danger";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

type OrgType = "district" | "nonprofit" | "foundation";

interface PilotInput {
  districtName: string;
  adminName: string;
  adminEmail: string;
  seatLimit?: number;
  durationDays?: number;
  orgType: OrgType;
}

function NewPilotDialog({
  onCancel,
  onSubmit,
}: {
  onCancel: () => void;
  onSubmit: (v: PilotInput) => Promise<void>;
}) {
  const [orgType, setOrgType] = useState<OrgType>("district");
  const [districtName, setDistrictName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [seatLimit, setSeatLimit] = useState("");
  const [durationDays, setDurationDays] = useState("180");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const digits = (v: string) => v.replace(/[^0-9]/g, "");

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="New pilot"
        className="w-[min(480px,100%)] rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-heading text-lg font-semibold text-ink">New organization / pilot</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Creates the org tenant, allocates seats, and emails the first admin invite. Nonprofit and
          foundation sponsors get their own tenant type + admin role.
        </p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          Organization type
          <select value={orgType} onChange={(e) => setOrgType(e.target.value as OrgType)} className={FIELD}>
            <option value="district">District / school pilot</option>
            <option value="nonprofit">Nonprofit</option>
            <option value="foundation">Foundation</option>
          </select>
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          District / organization name
          <input autoFocus value={districtName} onChange={(e) => setDistrictName(e.target.value)} placeholder="Riverside USD" className={FIELD} />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          First admin name
          <input value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Jane Okafor" className={FIELD} />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          First admin email
          <input value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="admin@district.org" className={FIELD} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            Seat limit
            <input value={seatLimit} onChange={(e) => setSeatLimit(digits(e.target.value))} inputMode="numeric" placeholder="250" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Duration (days)
            <input value={durationDays} onChange={(e) => setDurationDays(digits(e.target.value))} inputMode="numeric" placeholder="180" className={FIELD} />
          </label>
        </div>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (districtName.trim().length < 2) return setErr("Enter a district / organization name.");
              if (adminName.trim().length < 2) return setErr("Enter the first admin's name.");
              if (!/.+@.+\..+/.test(adminEmail)) return setErr("Enter a valid admin email.");
              setBusy(true);
              setErr(null);
              try {
                await onSubmit({
                  orgType,
                  districtName: districtName.trim(),
                  adminName: adminName.trim(),
                  adminEmail: adminEmail.trim(),
                  seatLimit: seatLimit ? Number(seatLimit) : undefined,
                  durationDays: durationDays ? Number(durationDays) : undefined,
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Provisioning…" : "Create"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PilotsClient({
  rows,
  canManage,
  operator,
}: {
  rows: TenantRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const [creating, setCreating] = useState(false);
  const { run, node } = useStepUp(operator);

  const columns: Column<TenantRow>[] = [
    { key: "name", label: "Pilot", sortValue: (r) => r.name, cell: (r) => <EntityCell name={r.name} mono={r.mono} color={r.color} /> },
    { key: "seats", label: "Seats", align: "right", sortValue: (r) => r.seats, cell: (r) => <span className="text-slate-500">{r.seats ? r.seats.toLocaleString() : "—"}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "created", label: "Created", sortValue: (r) => r.created, cell: (r) => <span className="text-slate-400">{r.created || "—"}</span> },
  ];

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setCreating(true)}>New pilot…</Button>
        </div>
      ) : null}
      <DataTable
        heading="Pilots"
        rows={rows}
        columns={columns}
        canManage={canManage}
        tabs={[
          { label: "Active", predicate: (r) => r.status === "active" },
          { label: "Trial", predicate: (r) => r.status === "trial" },
          { label: "Suspended", predicate: (r) => r.status === "suspended" },
        ]}
      />
      {creating ? (
        <NewPilotDialog
          onCancel={() => setCreating(false)}
          onSubmit={async (v) => {
            setCreating(false);
            await run("pilot:create", () => createPilot(v));
          }}
        />
      ) : null}
      {node}
    </>
  );
}
