"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { useStepUp, type Operator, type StepUpRun } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { createSubscription } from "@/lib/platform-api";
import type { BillingRow, Result, TenantRow } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";

/** The grid contract requires a stable per-row id; BillingRow carries none. */
type SubscriptionRow = Omit<BillingRow, "mrr"> & { id: string; mrr: number | null };

const statusTone = (s: BillingRow["status"]): "ok" | "warn" | "danger" =>
  s === "current" ? "ok" : s === "past_due" ? "warn" : "danger";

// Client-safe port of the getBillingRows adapter — server.ts is "server-only"
// and must not be imported here.
const adaptSubscription = (wire: unknown): SubscriptionRow => {
  const r = wire as Record<string, unknown>;
  const tenant = r?.tenantName ?? r?.tenantId;
  const status = String(r?.status ?? "").toLowerCase();
  return {
    id: String(r?.id ?? r?.accountId ?? r?.tenantId ?? r?.tenantName ?? "—"),
    tenant: tenant == null ? "—" : String(tenant),
    plan: r?.plan == null ? "—" : String(r.plan),
    mrr: r?.mrr == null || !Number.isFinite(Number(r.mrr)) ? null : Number(r.mrr),
    seats: Number(r?.seats ?? 0),
    status: status.includes("past") ? "past_due" : status.includes("cancel") ? "canceled" : "current",
  };
};

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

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
  const t = useTranslations("platformB.subscriptions");
  const common = useTranslations("platformB.common");
  const planLabels: Record<(typeof PLANS)[number], string> = {
    enterprise: t("dialog.plans.enterprise"),
    district: t("dialog.plans.district"),
    school: t("dialog.plans.school"),
    family: t("dialog.plans.family"),
  };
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
        aria-label={t("dialog.title")}
        className="w-[min(480px,100%)] rounded-xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">{t("dialog.title")}</h2>
        <p className="mt-1.5 text-sm text-slate-500">
          {t("dialog.description")}
        </p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          {t("dialog.tenant")}
          {tenants.length ? (
            <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className={FIELD}>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          ) : (
            <input value={tenantId} onChange={(e) => setTenantId(e.target.value)} placeholder={t("dialog.tenantPlaceholder")} className={FIELD} />
          )}
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            {t("dialog.plan")}
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className={FIELD}>
              {PLANS.map((p) => (
                <option key={p} value={p}>
                  {planLabels[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-600">
            {t("dialog.licensingTier")}
            <input value={tier} onChange={(e) => setTier(e.target.value)} placeholder={t("dialog.tierPlaceholder", { plan: planLabels[plan as (typeof PLANS)[number]] ?? plan })} className={FIELD} />
          </label>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            {t("dialog.seatLimit")}
            <input value={seatLimit} onChange={(e) => setSeatLimit(digits(e.target.value))} inputMode="numeric" placeholder={t("dialog.optional")} className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            {t("dialog.duration")}
            <input value={durationDays} onChange={(e) => setDurationDays(digits(e.target.value))} inputMode="numeric" placeholder="365" className={FIELD} />
          </label>
        </div>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>{common("cancel")}</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (!tenantId.trim()) return setErr(t("dialog.errors.tenantRequired"));
              if (!plan.trim()) return setErr(t("dialog.errors.planRequired"));
              const days = durationDays ? Number(durationDays) : 365;
              if (!Number.isInteger(days) || days < 1 || days > 3650) return setErr(t("dialog.errors.durationRange"));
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
            {busy ? t("dialog.provisioning") : t("dialog.provision")}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Subscriptions console on the server-cursor grid: search, tabs, sort and
 * paging round-trip through admin-svc; the browser holds one page, never the
 * full accounts array. Tab keys equal the old DataTable tab labels so existing
 * ?tab= deep links (e.g. ?tab=Past due) keep resolving. Provisioning stays
 * step-up gated via useStepUp; its router.refresh() only reaches the
 * server-rendered stat strip now, so reloadKey re-fetches the grid page after
 * a successful provision.
 */
export function SubscriptionsClient({
  tenants,
  canManage,
  operator,
}: {
  tenants: TenantRow[];
  canManage: boolean;
  operator: Operator;
}) {
  const common = useTranslations("platformB.common");
  const t = useTranslations("platformB.subscriptions");
  const locale = useLocale();
  const currency = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" });
  const [creating, setCreating] = useState(false);
  const [reload, setReload] = useState(0);
  const { run, node } = useStepUp(operator);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/billing/accounts", adaptSubscription), []);

  // The wrapped fn is also what useStepUp retries after elevation (with the
  // exact identity grant), so the grid reloads on the success of either path.
  const runReload: StepUpRun = (operation, actionLabel, fn) =>
    run(operation, actionLabel, async (stepUpToken) => {
      const res = await fn(stepUpToken);
      if (res.status === "success") setReload((n) => n + 1);
      return res;
    });

  const statusLabels: Record<BillingRow["status"], string> = {
    current: t("statuses.current"),
    past_due: t("statuses.pastDue"),
    canceled: t("statuses.canceled"),
  };
  const planLabels: Record<string, string> = {
    enterprise: t("dialog.plans.enterprise"),
    district: t("dialog.plans.district"),
    school: t("dialog.plans.school"),
    family: t("dialog.plans.family"),
  };
  const columns: GridColumn<SubscriptionRow>[] = [
    { key: "tenant", label: t("columns.tenant"), sortable: true, cardRole: "title", cell: (r) => <span className="font-semibold text-ink">{r.tenant}</span> },
    { key: "plan", label: t("columns.plan"), sortable: true, cell: (r) => <span className="text-slate-500">{planLabels[r.plan] ?? r.plan}</span> },
    { key: "seats", label: t("columns.seats"), align: "right", sortable: true, cell: (r) => <span className="text-slate-500">{r.seats ? r.seats.toLocaleString(locale) : "—"}</span> },
    { key: "mrr", label: t("columns.mrr"), align: "right", sortable: true, cell: (r) => r.mrr == null ? (
      <span className="text-slate-500" title={common("mrrUnavailableReason")}>
        {common("unavailable")}
        <span className="block text-xs">{common("mrrUnavailableReason")}</span>
      </span>
    ) : <span className="text-slate-500">{currency.format(r.mrr)}</span> },
    { key: "status", label: t("columns.status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{statusLabels[r.status]}</Badge> },
  ];

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setCreating(true)}>{t("actions.provision")}…</Button>
        </div>
      ) : null}
      <AdminDataGrid
        sourceId={SOURCE_IDS.billingAccounts}
        heading={t("gridHeading")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.tenant}
        canManage={canManage}
        reloadKey={reload}
        tabs={[
          { key: "Current", label: t("tabs.current") },
          { key: "Past due", label: t("tabs.pastDue") },
          { key: "Canceled", label: t("tabs.canceled") },
        ]}
        emptyTitle={t("empty.title")}
        emptyBody={t("empty.body")}
      />
      {creating ? (
        <ProvisionDialog
          tenants={tenants}
          onCancel={() => setCreating(false)}
          onSubmit={async (v) => {
            setCreating(false);
            await runReload("billing.mutate", t("stepUp.provisionAction", { tenantId: v.tenantId }), (stepUpToken) => createSubscription(v, stepUpToken));
          }}
        />
      ) : null}
      {node}
    </>
  );
}
