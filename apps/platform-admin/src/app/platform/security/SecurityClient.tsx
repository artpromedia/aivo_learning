"use client";

import { useMemo, useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator, type StepUpRun } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { createIncident, resolveIncident } from "@/lib/platform-api";
import { useCreateIntent } from "@/lib/use-create-intent";
import type { Result, SecurityIncidentRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

const severityTone = (s: SecurityIncidentRow["severity"]) =>
  s === "critical" || s === "high" ? "danger" : s === "medium" ? "warn" : "neutral";
const statusTone = (s: SecurityIncidentRow["status"]) =>
  s === "resolved" ? "ok" : s === "investigating" ? "warn" : "neutral";

// Client-safe copy of the server.ts incident adapter — this file must not
// import from server.ts ("server-only").
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const iso = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

// Backend severities are sev1..sev4 (sev1 most severe); map onto the console
// scale so "critical" filters and tones actually match wire rows.
const SEV_MAP: Record<string, SecurityIncidentRow["severity"]> = {
  sev1: "critical", sev2: "high", sev3: "medium", sev4: "low",
  critical: "critical", high: "high", medium: "medium", low: "low",
};

const adaptIncident = (wire: unknown): SecurityIncidentRow => {
  const r = wire as Record<string, unknown>;
  const s = str(r?.status).toLowerCase();
  return {
    id: str(r?.id),
    severity: SEV_MAP[str(r?.severity ?? "low").toLowerCase()] ?? "low",
    title: str(r?.title ?? r?.summary, "incident"),
    status: (s.includes("resolv") || s.includes("closed")
      ? "resolved"
      : s.includes("invest") || s.includes("review")
        ? "investigating"
        : "open") as SecurityIncidentRow["status"],
    openedAt: iso(r?.detectedAt ?? r?.createdAt),
  };
};

const SEVERITY_OPTIONS = [
  { value: "sev1", label: "Sev1 — Critical" },
  { value: "sev2", label: "Sev2 — High" },
  { value: "sev3", label: "Sev3 — Medium" },
  { value: "sev4", label: "Sev4 — Low" },
] as const;

/**
 * Real incident creation (POST /api/admin-svc/security/incidents — persisted +
 * audited `security_incident_created`). Opened by the header CTA and by the
 * command palette's `?new=incident` intent.
 */
function NewIncidentDialog({
  onCancel,
  onSubmit,
}: {
  onCancel: () => void;
  onSubmit: (input: { title: string; summary?: string; severity: "sev1" | "sev2" | "sev3" | "sev4" }) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [severity, setSeverity] = useState<"sev1" | "sev2" | "sev3" | "sev4">("sev3");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Open security incident" className="w-[min(480px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">Open security incident</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">Creates a persisted incident record and audits the creation.</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">Title
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Anomalous login burst — tenant t_120" className="mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20" />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">Severity
          <select value={severity} onChange={(e) => setSeverity(e.target.value as typeof severity)} className="mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light">
            {SEVERITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">Summary (optional)
          <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} placeholder="What was observed, scope, first containment step…" className="mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20" />
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button disabled={busy} onClick={async () => {
            if (!title.trim()) { setErr("A title is required."); return; }
            setBusy(true); setErr(null);
            try { await onSubmit({ title: title.trim(), summary: summary.trim() || undefined, severity }); }
            catch (e) { setErr(e instanceof Error ? e.message : "The incident could not be created."); }
            finally { setBusy(false); }
          }}>{busy ? "Opening…" : "Open incident"}</Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Incident list on the server-cursor grid: the browser holds one page, not the
 * full incident history. Tab keys equal the old DataTable labels so existing
 * `?tab=` deep links keep resolving to the same views.
 */
export function SecurityClient({
  canManage,
  operator,
}: {
  canManage: boolean;
  operator: Operator;
}) {
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);
  // The grid's data no longer comes through the server component, so
  // router.refresh() (inside useStepUp) only refreshes the stat strip; the
  // reload counter is what re-fetches the current grid page after a mutation.
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  // Palette intent: /platform/security?new=incident opens the real dialog.
  useCreateIntent("incident", () => {
    if (canManage) setCreating(true);
  });

  const mutate: StepUpRun = (operation, actionLabel, fn) =>
    run(operation, actionLabel, async (stepUpToken) => {
      const res = await fn(stepUpToken);
      if (res.status === "success") setReload((n) => n + 1);
      return res;
    });

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/security/incidents", adaptIncident), []);

  const columns: GridColumn<SecurityIncidentRow>[] = [
    { key: "severity", label: "Severity", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={severityTone(r.severity)}>{r.severity}</Badge> },
    { key: "title", label: "Title", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.title}</span> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "openedAt", label: "Opened", sortable: true, cell: (r) => <span className="text-slate-400">{r.openedAt}</span> },
  ];

  const rowActions = (r: SecurityIncidentRow): GridRowAction<SecurityIncidentRow>[] =>
    r.status !== "resolved"
      ? [
          {
            label: "Resolve incident", manage: true,
            onSelect: () =>
              setConfirm({
                operationKey: `security.resolve:${r.id}`,
                title: `Resolve ${r.title}?`,
                confirmLabel: "Resolve", tone: "neutral", needReason: true,
                onConfirm: (reason) => mutate("security.policy.write", `Resolve incident ${r.title}`, (stepUpToken) => resolveIncident(r.id, reason!, stepUpToken)),
              }),
          },
        ]
      : [];

  return (
    <>
      {canManage ? (
        <div className="mb-4 flex items-center justify-end gap-3">
          {createErr ? <span className="text-[13px] font-semibold text-internal">{createErr}</span> : null}
          <Button onClick={() => { setCreateErr(null); setCreating(true); }}>Open incident…</Button>
        </div>
      ) : null}
      <AdminDataGrid
        heading="Incidents"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.title}
        canManage={canManage}
        rowActions={rowActions}
        reloadKey={reload}
        tabs={[
          { key: "Open", label: "Open" },
          { key: "Investigating", label: "Investigating" },
          { key: "Resolved", label: "Resolved" },
        ]}
        emptyTitle="No security incidents"
        emptyBody="Incidents raised by detection systems or operators appear here."
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {creating ? (
        <NewIncidentDialog
          onCancel={() => setCreating(false)}
          onSubmit={async (input) => {
            const res = await createIncident(input);
            if (res.status === "success") {
              setCreating(false);
              setReload((n) => n + 1);
            } else {
              throw new Error(res.status === "error" ? res.error : "The incident could not be created.");
            }
          }}
        />
      ) : null}
      {node}
    </>
  );
}
