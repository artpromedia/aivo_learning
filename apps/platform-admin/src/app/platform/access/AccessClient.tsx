"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { inviteOperator } from "@/lib/platform-api";
import { useCreateIntent } from "@/lib/use-create-intent";
import type { OperatorRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

export interface MatrixRow {
  label: string;
  cells: ("manage" | "read" | "none")[];
}

const ACCESS_TONE: Record<string, "ok" | "info" | "neutral"> = { manage: "ok", read: "info", none: "neutral" };

const ROLE_OPTIONS = ["PLATFORM_ADMIN", "DEVOPS", "FINANCE", "SALES", "MARKETING", "SUPPORT", "CUSTOMER_CARE", "ENGINEERING"];

// Client-safe mirror of server.ts getAccessDirectory's adapter — this file must
// not import from server.ts ("server-only"), so the small helpers live here.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

const adaptOperator = (wire: unknown): OperatorRow => {
  const r = wire as Record<string, unknown>;
  return {
    id: str(r?.id ?? r?.userId),
    name: str(r?.name ?? r?.displayName ?? r?.email, "Operator"),
    email: str(r?.email),
    role: str(r?.role).toUpperCase() || "SUPPORT",
    status: (r?.deactivatedAt ? "suspended" : r?.mustChangePassword && !r?.lastLoginAt ? "invited" : "active") as OperatorRow["status"],
    lastActive: iso(r?.lastLoginAt ?? r?.lastActiveAt) || "—",
  };
};

function InviteDialog({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (email: string, role: string) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("SUPPORT");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Invite operator" className="w-[min(440px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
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
  canManage,
  operator,
  matrix,
  roleCols,
}: {
  canManage: boolean;
  operator: Operator;
  matrix: MatrixRow[];
  roleCols: { key: string; label: string; color: string }[];
}) {
  const [inviting, setInviting] = useState(false);
  // reloadKey: router.refresh() only re-renders the server stat strip; the grid
  // holds its own cursor page and re-fetches when this counter changes.
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  // Palette intent: /platform/access?new=operator opens the real invite dialog.
  useCreateIntent("operator", () => {
    if (canManage) setInviting(true);
  });

  const fetcher = useMemo(() => cursorFetcher("identity/api/admin/staff", adaptOperator), []);

  const columns: GridColumn<OperatorRow>[] = [
    { key: "name", label: "Name", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.name}</span> },
    { key: "email", label: "Email", sortable: true, cell: (r) => <code className="text-[12px]">{r.email}</code> },
    { key: "role", label: "Role", sortable: true, cardRole: "badge", cell: (r) => <Badge tone="info">{r.role}</Badge> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={r.status === "active" ? "ok" : r.status === "invited" ? "warn" : "danger"}>{r.status}</Badge> },
    { key: "lastActive", label: "Last active", sortable: true, cell: (r) => <span className="text-slate-400">{r.lastActive}</span> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminDataGrid
        heading="Operators"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.name}
        canManage={canManage}
        // Tab keys equal the old DataTable labels so ?tab= deep links keep working.
        tabs={[
          { key: "Active", label: "Active" },
          { key: "Invited", label: "Invited" },
          { key: "Suspended", label: "Suspended" },
        ]}
        reloadKey={reload}
        emptyTitle="No operators yet"
        emptyBody="Operators appear here once they are invited to the platform console."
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
            // The wrapped fn is also what useStepUp retries after elevation, so
            // the grid reloads on the success of either path.
            await run("role.change", `Invite operator ${email} as ${role}`, async (stepUpToken) => {
              const res = await inviteOperator({ email, role }, stepUpToken);
              if (res.status === "success") setReload((n) => n + 1);
              return res;
            });
          }}
        />
      ) : null}
      {node}
    </div>
  );
}
