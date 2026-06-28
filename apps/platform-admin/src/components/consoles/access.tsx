"use client";

import { useEffect, useState } from "react";
import { PageHeader, Card, Badge, Button, DataTable } from "@/components/primitives";
import { DataState } from "@/components/states";
import * as api from "@/lib/platform-api";
import type { Result, OperatorRow, CapabilityMatrix } from "@/lib/platform-api/types";

function ReadOnlyPill() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-plane-100 px-3 py-1 text-xs font-semibold text-plane-700">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Read-only
    </span>
  );
}

const ACCESS_TONE: Record<string, "ok" | "info" | "neutral"> = {
  manage: "ok",
  read: "info",
  none: "neutral",
};

function InviteDialog({ onCancel, onDone }: { onCancel: () => void; onDone: (msg: string) => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("SUPPORT");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  async function submit() {
    if (!/.+@.+\..+/.test(email)) {
      setErr("Enter a valid work email.");
      return;
    }
    setBusy(true);
    setErr(null);
    const res = await api.inviteOperator({ email: email.trim(), role });
    setBusy(false);
    if (res.status === "success") {
      onDone(`Invite sent to ${email.trim()}.`);
    } else {
      setErr("Invite failed — step-up may be required, or you lack the grant.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Invite operator"
        className="w-full max-w-md rounded-2xl border border-plane-200 bg-white p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-heading text-lg font-semibold text-ink">Invite operator</h2>
        <p className="mt-1.5 text-sm text-slate-600">Sends an SSO invite. The operator appears as <em>invited</em> until they complete sign-in.</p>
        <label className="mt-4 block text-xs font-semibold text-slate-500">
          Work email
          <input
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@aivolearning.com"
            className="mt-1 w-full rounded-lg border border-plane-200 px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
          />
        </label>
        <label className="mt-3 block text-xs font-semibold text-slate-500">
          Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="mt-1 w-full rounded-lg border border-plane-200 px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
          >
            {["PLATFORM_ADMIN", "DEVOPS", "FINANCE", "SALES", "MARKETING", "SUPPORT", "CUSTOMER_CARE", "ENGINEERING"].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </label>
        {err ? <div className="mt-3 rounded-lg bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Sending…" : "Send invite"}</Button>
        </div>
      </div>
    </div>
  );
}

export function AccessConsole({ matrix, canManage }: { matrix: CapabilityMatrix; canManage: boolean }) {
  const [result, setResult] = useState<Result<OperatorRow[]> | null>(null);
  const [inviting, setInviting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setResult(null);
    api.getAccessDirectory().then((r) => alive && setResult(r));
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  return (
    <div>
      <PageHeader
        title="Access & operators"
        subtitle="Platform operator directory and the roles × capability matrix. The matrix mirrors the server permission policy — it is reference, not the gate."
        actions={canManage ? <Button onClick={() => setInviting(true)}>Invite operator…</Button> : <ReadOnlyPill />}
      />

      {notice ? (
        <div className="mb-4 rounded-xl bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-700">{notice}</div>
      ) : null}

      <h2 className="mb-3 text-sm font-semibold text-slate-600">Operators</h2>
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Name", "Email", "Role", "Status", "Last active"]}
            rows={rows.map((r) => [
              r.name,
              <code key="e" className="text-xs">{r.email}</code>,
              <Badge key="r" tone="info">{r.role}</Badge>,
              <Badge key="s" tone={r.status === "active" ? "ok" : r.status === "invited" ? "warn" : "danger"}>{r.status}</Badge>,
              r.lastActive,
            ])}
          />
        )}
      </DataState>

      <h2 className="mb-3 mt-8 text-sm font-semibold text-slate-600">Roles × capabilities</h2>
      <Card className="!p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-plane-200 bg-plane-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Capability</th>
                {matrix.roles.map((r) => (
                  <th key={r.key} className="px-4 py-3 text-center font-semibold">{r.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-plane-100">
              {matrix.rows.map((row) => (
                <tr key={row.area}>
                  <td className="px-5 py-3">
                    <div className="font-semibold text-ink">{row.area}</div>
                    <div className="text-xs text-slate-400">{row.description}</div>
                  </td>
                  {matrix.roles.map((r) => {
                    const lvl = row.access[r.key] ?? "none";
                    return (
                      <td key={r.key} className="px-4 py-3 text-center">
                        {lvl === "none" ? (
                          <span className="text-slate-300">—</span>
                        ) : (
                          <Badge tone={ACCESS_TONE[lvl]}>{lvl}</Badge>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {inviting ? (
        <InviteDialog
          onCancel={() => setInviting(false)}
          onDone={(msg) => {
            setInviting(false);
            setNotice(msg);
            setReloadKey((k) => k + 1);
          }}
        />
      ) : null}
    </div>
  );
}
