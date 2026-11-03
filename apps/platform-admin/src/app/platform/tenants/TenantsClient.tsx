"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { EntityCell } from "@/components/ui/StatStrip";
import {
  ConfirmDialog,
  outcomeFromResult,
  type ConfirmConfig,
  type ConfirmOutcome,
} from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator, type StepUpRun } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { TenantDrawer } from "./TenantDrawer";
import { suspendTenant, reactivateTenant, updateTenant } from "@/lib/platform-api";
import type { Result, TenantRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

const statusTone = (s: string) => (s === "active" ? "ok" : s === "trial" ? "warn" : "danger");

// Client-safe mirror of server.ts getTenants' row adapter — this file must not
// import from server.ts ("server-only"), so the small helpers (colorFor/monoOf
// included) live here with the same semantics.
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const num = (v: unknown): number => Number(v ?? 0);
const iso = (v: unknown): string => (typeof v === "string" ? v : v ? String(v) : "");

const PALETTE = ["#7C3AED", "#06B6D4", "#10B981", "#F59E0B", "#EC4899", "#EF4444", "#6366F1", "#0EA5E9"];
const colorFor = (seed: string): string => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};
const monoOf = (name: string): string =>
  name.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase() || "··";

const adaptTenant = (wire: unknown, fallbackName: string): TenantRow => {
  const r = wire as Record<string, unknown>;
  const name = str(r?.name ?? r?.displayName, fallbackName);
  const t = str(r?.type).toUpperCase();
  const s = str(r?.status).toLowerCase();
  return {
    id: str(r?.id),
    name,
    mono: monoOf(name),
    color: colorFor(str(r?.id) || name),
    type: (t.includes("NONPROFIT")
      ? "nonprofit"
      : t.includes("FOUNDATION")
        ? "foundation"
        : t.includes("SCHOOL")
          ? "school"
          : t.includes("PILOT") || t.includes("TRIAL")
            ? "pilot"
            : "district") as TenantRow["type"],
    plan: r?.plan ? str(r.plan) : undefined,
    seats: num(r?.seats ?? r?.seatCount),
    status: (s.startsWith("susp") ? "suspended" : s.startsWith("trial") ? "trial" : "active") as TenantRow["status"],
    created: iso(r?.createdAt ?? r?.created).slice(0, 10),
  };
};

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

function EditOrgDialog({
  tenant,
  onCancel,
  onSubmit,
}: {
  tenant: TenantRow;
  onCancel: () => void;
  onSubmit: (name: string) => Promise<ConfirmOutcome>;
}) {
  const t = useTranslations("tenants");
  const [name, setName] = useState(tenant.name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={() => { if (!busy) onCancel(); }}>
      <div role="dialog" aria-modal="true" aria-label={t("editOrganization")} aria-busy={busy} className="w-[min(460px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">{t("editOrganization")}</h2>
        <p className="mt-1.5 text-sm text-slate-500">{t("renameDescription")}</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          {t("organizationName")}
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
        </label>
        {err ? <div role="alert" className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" disabled={busy} onClick={onCancel}>{t("cancel")}</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              const trimmed = name.trim();
              if (trimmed.length < 2) return setErr(t("nameMinLength"));
              if (trimmed === tenant.name) return onCancel();
              setBusy(true);
              setErr(null);
              try {
                const outcome = await onSubmit(trimmed);
                if (outcome.status === "succeeded") onCancel();
                else if (outcome.status === "failed") setErr(outcome.message);
                else if (outcome.status === "step_up_cancelled") setErr(t("verificationCancelled"));
                else setErr(outcome.message || t("pending"));
              } catch {
                setErr(t("saveFailed"));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? t("saving") : t("saveChanges")}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Client island for the tenants console on the server-cursor grid: search,
 * tabs, sort and paging round-trip through the BFF; the browser holds one page,
 * never the full tenant list (D20). Tab keys equal the old DataTable tab labels
 * so existing ?tab= deep links (e.g. ?tab=Suspended) keep resolving. Owns: row
 * drawer, kebab actions, and confirm-with-reason gating. Mutations go through
 * the BFF (which re-checks authorization + step-up and writes the audit event);
 * high-risk ones open the StepUpDialog via useStepUp and retry on elevation.
 * The useStepUp router.refresh() only reaches the server-rendered stat strip
 * now, so reloadKey re-fetches the grid page after a successful mutation.
 */
export function TenantsClient({
  canManage,
  operator,
}: {
  canManage: boolean;
  operator: Operator;
}) {
  const t = useTranslations("tenants");
  const confirmT = useTranslations("confirmDialog");
  const locale = useLocale();
  const [open, setOpen] = useState<TenantRow | null>(null);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [editing, setEditing] = useState<TenantRow | null>(null);
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/tenants", (wire) => adaptTenant(wire, t("tenant"))), [t]);

  // Step-up-gated mutations flow through this runner: the wrapped fn is also
  // what useStepUp retries after elevation (with the exact identity grant),
  // so the grid reloads on the success of either path.
  const runReload: StepUpRun = (operation, actionLabel, fn) =>
    run(operation, actionLabel, async (stepUpToken) => {
      const res = await fn(stepUpToken);
      if (res.status === "success") setReload((n) => n + 1);
      return res;
    });

  // Reactivate/rename are deliberately NOT step-up gated server-side
  // (reversible/low-risk — see admin-svc platform.ts); wrapping them in the
  // step-up runner claimed a protection the backend never enforced.
  const doReload = async (fn: () => Promise<Result<unknown>>): Promise<ConfirmOutcome> => {
    const res = await fn();
    if (res.status === "success") setReload((n) => n + 1);
    return outcomeFromResult(res, t("mutationFailed"), (requestId) => confirmT("supportReference", { requestId }));
  };

  const tenantEnumLabel = (value: string) =>
    t.has(value)
      ? t(value as "district" | "school" | "nonprofit" | "foundation" | "pilot" | "active" | "trial" | "suspended")
      : value;

  const columns: GridColumn<TenantRow>[] = [
    { key: "name", label: t("tenant"), sortable: true, cardRole: "title", cell: (r) => <EntityCell name={r.name} mono={r.mono} color={r.color} sub={tenantEnumLabel(r.type)} /> },
    { key: "plan", label: t("plan"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone="info">{r.plan ?? "—"}</Badge> },
    { key: "seats", label: t("seats"), align: "right", sortable: true, cell: (r) => <span className="font-bold tabular-nums text-ink">{new Intl.NumberFormat(locale).format(r.seats)}</span> },
    { key: "status", label: t("status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{tenantEnumLabel(r.status)}</Badge> },
    { key: "created", label: t("created"), sortable: true, cell: (r) => <span className="text-slate-500">{r.created}</span> },
  ];

  const rowActions = (r: TenantRow): GridRowAction<TenantRow>[] => [
    { label: t("viewDetails"), onSelect: () => setOpen(r) },
    { label: t("editOrganization"), manage: true, onSelect: () => setEditing(r) },
    r.status === "suspended"
      ? {
          label: t("reactivateTenant"), manage: true,
          onSelect: () =>
            setConfirm({
              operationKey: `tenant.reactivate:${r.id}`,
              title: t("reactivateTitle", { name: r.name }), body: t("reactivateDescription"),
              confirmLabel: t("reactivate"), tone: "neutral", needReason: true,
              onConfirm: (reason) => doReload(() => reactivateTenant(r.id, reason)),
            }),
        }
      : {
          label: t("suspendTenant"), manage: true, danger: true,
          onSelect: () =>
            setConfirm({
              operationKey: `tenant.suspend:${r.id}`,
              title: t("suspendTitle", { name: r.name }),
              body: t("suspendDescription"),
              confirmLabel: t("suspendTenant"), tone: "danger", needReason: true,
              onConfirm: (reason) => runReload("tenant.suspend", `${t("suspendTenant")} ${r.name}`, (stepUpToken) => suspendTenant(r.id, reason!, stepUpToken)),
            }),
        },
  ];

  return (
    <>
      <AdminDataGrid
        sourceId={SOURCE_IDS.tenants}
        heading={t("allTenants")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.name}
        canManage={canManage}
        onRowClick={(r) => setOpen(r)}
        rowActions={rowActions}
        reloadKey={reload}
        tabs={[
          { key: "Active", label: t("active") },
          { key: "Trial", label: t("trial") },
          { key: "Suspended", label: t("suspended") },
        ]}
        emptyTitle={t("emptyTitle")}
        emptyBody={t("emptyBody")}
      />
      <TenantDrawer
        tenant={open}
        canManage={canManage}
        onClose={() => setOpen(null)}
        onConfirm={setConfirm}
        onEdit={(t) => setEditing(t)}
        run={runReload}
      />
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {editing ? (
        <EditOrgDialog
          tenant={editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (name) => {
            const editingTenant = editing;
            if (!editingTenant) return { status: "failed", message: t("saveFailed") };
            return doReload(() => updateTenant(editingTenant.id, { name }));
          }}
        />
      ) : null}
      {node}
    </>
  );
}
