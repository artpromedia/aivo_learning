"use client";

import { platformRecoveryParamsSchema } from "@aivo/admin-contracts";
import { RecoveryEvidence } from "./RecoveryEvidence";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { BillingRow } from "@/lib/platform-api/types";
import { wireValueLabel } from "@/i18n/wire-value-label";

/** The grid contract requires a stable per-row id; BillingRow carries none. */
type BillingAccountRow = BillingRow & { id: string; tenantId?: string };

const statusTone = (s: BillingRow["status"]) =>
  s === "current" ? "ok" : s === "past_due" ? "danger" : "neutral";

// Client-safe port of the getBillingRows adapter — server.ts is "server-only"
// and must not be imported here.
const adaptAccount = (wire: unknown): BillingAccountRow => {
  const r = wire as Record<string, unknown>;
  const tenant = r?.tenantName ?? r?.tenantId;
  const status = String(r?.status ?? "").toLowerCase();
  return {
    tenantId: typeof r?.tenantId === "string" && typeof r?.id === "string" ? r.tenantId : undefined,
    id: String(r?.id ?? r?.accountId ?? r?.tenantId ?? r?.tenantName ?? "—"),
    tenant: tenant == null ? "—" : String(tenant),
    plan: r?.plan == null ? "—" : String(r.plan),
    mrr: r?.mrr == null ? null : Number(r.mrr),
    seats: r?.seats == null ? null : Number(r.seats),
    status: status.includes("past") ? "past_due" : status.includes("cancel") ? "canceled" : "current",
  };
};

/**
 * Cross-tenant billing accounts on the server-cursor grid: search, tabs, sort
 * and paging round-trip through admin-svc; the browser holds one page, never
 * the full accounts array.
 */
export function BillingClient({ canManage, evidence = false }: { evidence?: boolean; canManage: boolean }) {
  const common = useTranslations("platformB.common");
  const t = useTranslations("platformB.common.billing");
  const notice = useTranslations("platformB.billing");
  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/billing/accounts", adaptAccount), []);

  const columns: GridColumn<BillingAccountRow>[] = [
    { key: "tenant", label: t("tenant"), sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.tenant}</span> },
    { key: "plan", label: t("plan"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone="info">{r.plan}</Badge> },
    { key: "mrr", label: t("revenue"), align: "right", sortable: true, cell: (r) => r.mrr == null
      ? <span className="text-slate-600" title={common("mrrUnavailableReason")}>{common("unknown")}</span>
      : <span className="font-bold tabular-nums text-ink">{`$${r.mrr.toLocaleString()}`}</span> },
    { key: "seats", label: t("seats"), align: "right", sortable: true, cell: (r) => r.seats == null
      ? <span className="text-slate-600">{common("unknown")}</span>
      : <span className="tabular-nums">{r.seats.toLocaleString()}</span> },
    { key: "status", label: t("status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{wireValueLabel(r.status, (key) => common(key as never))}</Badge> },
  ];

  if (evidence) {
    columns.push({
      key: "notice", label: notice("notice.column"), cell: (row) => {
        if (row.status !== "past_due") return null;
        const target = platformRecoveryParamsSchema.safeParse({ tenantId: row.tenantId, subscriptionId: row.id });
        return target.success ? <RecoveryEvidence key={row.id} {...target.data} /> : null;
      },
    });
  }

  return (
    <AdminDataGrid
      sourceId={SOURCE_IDS.billingAccounts}
      heading={t("heading")}
      columns={columns}
      fetcher={fetcher}
      rowName={(r) => r.tenant}
      canManage={canManage}
      tabs={[
        // Tab KEYS must equal the old DataTable labels so ?tab= deep links keep resolving.
        { key: "Current", label: common("statuses.current") },
        { key: "Past due", label: common("statuses.pastDue") },
        { key: "Canceled", label: common("statuses.canceled") },
      ]}
      emptyTitle={t("emptyTitle")}
      emptyBody={t("emptyBody")}
    />
  );
}
