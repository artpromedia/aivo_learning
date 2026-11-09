"use client";

import { adaptBillingAccount } from "@/lib/platform-api/row-adapters";
import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { BillingRow } from "@/lib/platform-api/types";
import { wireValueLabel } from "@/i18n/wire-value-label";

/** The grid contract requires a stable per-row id; BillingRow carries none. */
type BillingAccountRow = BillingRow & { id: string };

const statusTone = (s: BillingRow["status"]) =>
  s === "current" ? "ok" : s === "past_due" ? "danger" : "neutral";

// Shared canonical adapter (mrr/seats stay null when admin-svc does not measure them).
const adaptAccount = (wire: unknown): BillingAccountRow => adaptBillingAccount(wire);

/**
 * Cross-tenant billing accounts on the server-cursor grid: search, tabs, sort
 * and paging round-trip through admin-svc; the browser holds one page, never
 * the full accounts array.
 */
export function BillingClient({ canManage }: { canManage: boolean }) {
  const common = useTranslations("platformB.common");
  const t = useTranslations("platformB.common.billing");
  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/billing/accounts", adaptAccount), []);

  const columns: GridColumn<BillingAccountRow>[] = [
    { key: "tenant", label: t("tenant"), sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.tenant}</span> },
    { key: "plan", label: t("plan"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone="info">{r.plan}</Badge> },
    { key: "mrr", label: t("revenue"), align: "right", sortable: true, cell: (r) => r.mrr == null ? <span className="text-slate-400" title={common("notMeasured")}>—</span> : <span className="font-bold tabular-nums text-ink">{`$${r.mrr.toLocaleString()}`}</span> },
    { key: "seats", label: t("seats"), align: "right", sortable: true, cell: (r) => r.seats == null ? <span className="text-slate-400" title={common("notMeasured")}>—</span> : <span className="tabular-nums">{r.seats.toLocaleString()}</span> },
    { key: "status", label: t("status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{wireValueLabel(r.status, (key) => common(key as never))}</Badge> },
  ];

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
