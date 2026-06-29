"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { createSubscription } from "@/lib/platform-api";
import type { BillingRow, TenantRow } from "@/lib/platform-api/types";

const statusTone = (s: BillingRow["status"]): "ok" | "warn" | "danger" =>
  s === "current" ? "ok" : s === "past_due" ? "warn" : "danger";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

/** Plan slugs the provisioning write understands (mirrors billing-svc rollups). */
const PLANS = ["enterprise", "district", "school", "family"] as const;

interface SubscriptionInput {
  tenantId: string;
  plan: string;
  tier?: string;
  seatLimit?: number;
  durationDays?: number;
}

function ProvisionDialog({
  tenants,
  onCancel,
  onSubmit,
}: {
  tenants: TenantRow[];
  onCancel: () => void;
  onSubmit: (v: SubscriptionInput) => Promise<void>;
}) {
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "");
  const [plan, setPlan] = useState<string>(PLANS[0]);
  const [tier, setTier] = useState("");
  const [seatLimit, setSeatLimit] = useState("");
  const [durationDays, setDurationDays] = useState("365");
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
        aria-label="Provision subscription"
        className="w-[min(480px,100%)] rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-heading text-lg font-semibold text-ink">Provision subscription</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Sets the tenant&apos;s licensing tier and seat cap, and activates an entitlement. Routes
          through the same write the coupon and pilot paths use.
        </p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          Tenant
          {tenants.length ? (
            <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className={FIELD}>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          ) : (
            <input value={tenantId} onChange={(e) => setTenantId(e.target.value)} placeholder="Tenant id" className={FIELD} />
          )}
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            Plan
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className={FIELD}>
              {PLANS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Licensing tier
            <input value={tier} onChange={(e) => setTier(e.target.value)} placeholder={`defaults to “${plan}”`} className={FIELD} />
          </label>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            Seat limit
            <input value={seatLimit} onChange={(e) => setSeatLimit(digits(e.target.value))} inputMode="numeric" placeholder="optional" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Duration (days)
            <input value={durationDays} onChange={(e) => setDurationDays(digits(e.target.value))} inputMode="numeric" placeholder="365" className={FIELD} />
          </label>
        </div>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!tenantId.trim()) return setErr("Select a tenant.");
              if (!plan.trim()) return setErr("Choose a plan.");
              const days = durationDays ? Number(durationDays) : 365;
              if (!Number.isInteger(days) || days < 1 || days > 3650) return setErr("Duration must be 1–3650 days.");
              setBusy(true);
              setErr(null);
              try {
                await onSubmit({
                  tenantId: tenantId.trim(),
                  plan: plan.trim(),
                  tier: tier.trim() || undefined,
                  seatLimit: seatLimit ? Number(seatLimit) : undefined,
                  durationDays: days,
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Provisioning…" : "Provision"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function SubscriptionsClient({
  rows,
  tenants,
  canManage,
  operator,
}: {
  rows: BillingRow[];
  tenants: TenantRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const [creating, setCreating] = useState(false);
  const { run, node } = useStepUp(operator);

  const columns: Column<BillingRow>[] = [
    { key: "tenant", label: "Tenant", sortValue: (r) => r.tenant, cell: (r) => <span className="font-semibold text-ink">{r.tenant}</span> },
    { key: "plan", label: "Plan", sortValue: (r) => r.plan, cell: (r) => <span className="text-slate-500">{r.plan}</span> },
    { key: "seats", label: "Seats", align: "right", sortValue: (r) => r.seats, cell: (r) => <span className="text-slate-500">{r.seats ? r.seats.toLocaleString() : "—"}</span> },
    { key: "mrr", label: "MRR", align: "right", sortValue: (r) => r.mrr, cell: (r) => <span className="text-slate-500">{r.mrr ? `$${r.mrr.toLocaleString()}` : "—"}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status.replace("_", " ")}</Badge> },
  ];

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setCreating(true)}>Provision subscription…</Button>
        </div>
      ) : null}
      <DataTable
        heading="Subscriptions"
        rows={rows.map((r, i) => ({ ...r, id: `${r.tenant}-${i}` }))}
        columns={columns}
        canManage={canManage}
        tabs={[
          { label: "Current", predicate: (r) => r.status === "current" },
          { label: "Past due", predicate: (r) => r.status === "past_due" },
          { label: "Canceled", predicate: (r) => r.status === "canceled" },
        ]}
      />
      {creating ? (
        <ProvisionDialog
          tenants={tenants}
          onCancel={() => setCreating(false)}
          onSubmit={async (v) => {
            setCreating(false);
            await run("billing.mutate", () => createSubscription(v));
          }}
        />
      ) : null}
      {node}
    </>
  );
}
