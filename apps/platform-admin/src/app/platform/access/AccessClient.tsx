"use client";

import { useState } from "react";
import { Badge, Button, Card } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { inviteOperator } from "@/lib/platform-api";
import type { OperatorRow } from "@/lib/platform-api/types";

export interface MatrixRow {
  label: string;
  cells: ("manage" | "read" | "none")[];
}

const ACCESS_TONE: Record<string, "ok" | "info" | "neutral"> = { manage: "ok", read: "info", none: "neutral" };

const ROLE_OPTIONS = ["PLATFORM_ADMIN", "DEVOPS", "FINANCE", "SALES", "MARKETING", "SUPPORT", "CUSTOMER_CARE", "ENGINEERING"];

function InviteDialog({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (email: string, role: string) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("SUPPORT");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Invite operator" className="w-[min(440px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-heading text-lg font-semibold text-ink">Invite operator</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">Sends an SSO invite. The operator appears as invited until they complete sign-in.</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">Work email
          <input autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@aivolearning.com" className="mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20" />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">Role
          <select value={role} onChange={(e) => setRole(e.target.value)} className="mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light">
            {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button disabled={busy} onClick={async () => {
            if (!/.+@.+\..+/.test(email)) { setErr("Enter a valid work email."); return; }
            setBusy(true); setErr(null);
            try { await onSubmit(email.trim(), role); } finally { setBusy(false); }
          }}>{busy ? "Sending…" : "Send invite"}</Button>
        </div>
      </div>
    </div>
  );
}

export function AccessClient({
  operators,
  canManage,
  operator,
  matrix,
  roleCols,
}: {
  operators: OperatorRow[];
  canManage: boolean;
  operator: Operator;
  matrix: MatrixRow[];
  roleCols: { key: string; label: string; color: string }[];
}) {
  const [inviting, setInviting] = useState(false);
  const { run, node } = useStepUp(operator);

  const columns: Column<OperatorRow>[] = [
    { key: "name", label: "Name", sortValue: (r) => r.name, cell: (r) => <span className="font-bold text-ink">{r.name}</span> },
    { key: "email", label: "Email", sortValue: (r) => r.email, cell: (r) => <code className="text-[12px]">{r.email}</code> },
    { key: "role", label: "Role", sortValue: (r) => r.role, cell: (r) => <Badge tone="info">{r.role}</Badge> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={r.status === "active" ? "ok" : r.status === "invited" ? "warn" : "danger"}>{r.status}</Badge> },
    { key: "lastActive", label: "Last active", sortValue: (r) => r.lastActive, cell: (r) => <span className="text-slate-400">{r.lastActive}</span> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <DataTable
        heading="Operators"
        rows={operators}
        columns={columns}
        canManage={canManage}
        tabs={[
          { label: "Active", predicate: (r) => r.status === "active" },
          { label: "Invited", predicate: (r) => r.status === "invited" },
          { label: "Suspended", predicate: (r) => r.status === "suspended" },
        ]}
      />

      {canManage ? (
        <div>
          <Button onClick={() => setInviting(true)}>Invite operator…</Button>
        </div>
      ) : null}

      <Card className="!p-0">
        <div className="px-5 pb-3 pt-[15px]">
          <h2 className="font-heading text-[15.5px] font-semibold text-ink">Roles × capabilities</h2>
          <p className="text-[12px] text-slate-400">Mirrors the server permission policy. Reference only — every request is authorized server-side.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-plane-100 bg-plane-50 text-[10.5px] uppercase tracking-[0.06em] text-slate-400">
                <th className="px-5 py-[11px] text-left font-extrabold">Capability</th>
                {roleCols.map((r) => <th key={r.key} className="px-3 py-[11px] text-center font-extrabold">{r.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.label} className="border-t border-plane-100">
                  <td className="px-5 py-3 font-bold text-ink">{row.label}</td>
                  {row.cells.map((lvl, i) => (
                    <td key={roleCols[i].key} className="px-3 py-3 text-center">
                      {lvl === "none" ? <span className="text-slate-300">—</span> : <Badge tone={ACCESS_TONE[lvl]}>{lvl}</Badge>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {inviting ? (
        <InviteDialog
          onCancel={() => setInviting(false)}
          onSubmit={async (email, role) => {
            setInviting(false);
            await run("role.change", () => inviteOperator({ email, role }));
          }}
        />
      ) : null}
      {node}
    </div>
  );
}
