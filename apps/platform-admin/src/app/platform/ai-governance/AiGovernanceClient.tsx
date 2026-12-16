"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { AiCostRow, SafetyIncidentRow } from "@/lib/platform-api/types";

type CostRow = AiCostRow & { id: string };
type IncidentGridRow = Omit<SafetyIncidentRow, "status"> & { status: string };

const sevTone = (s: string) => (s === "critical" || s === "high" ? "danger" : s === "medium" ? "warn" : "neutral");

// Client-safe mirrors of the server.ts adapters (server.ts is server-only and
// must not be imported here). Wire shape: admin-svc ai-costs / moderation.
const adaptCost = (wire: unknown): CostRow => {
  const r = wire as Record<string, unknown>;
  const budget = r?.budget as Record<string, unknown> | undefined;
  if (!r || !r.tenantId || !Number.isFinite(r.requestCount24h) || !Number.isFinite(r.estimatedCostUsd24h)) throw new Error("INVALID_AI_COST");
  const tenant = String(r.tenantName ?? r.tenantId);
  return {
    id: String(r?.tenantId ?? tenant),
    budgetAvailable: budget?.budgetAvailable === true,
    tenant,
    type: String(r?.tenantType ?? ""),
    requests24h: Number(r.requestCount24h),
    costUsd24h: Number(r.estimatedCostUsd24h),
    warned: Boolean(budget?.warned),
    exceeded: Boolean(budget?.exceeded),
  };
};

const adaptIncident = (wire: unknown): IncidentGridRow => {
  const r = wire as Record<string, unknown>;
  if (!r || !Number.isFinite(r.flagConfidence)) throw new Error("INVALID_MODERATION_CONFIDENCE");
  const confidence = Number(r.flagConfidence);
  const status = String(r?.status ?? "").toLowerCase();
  return {
    id: String(r?.id ?? ""),
    severity: (confidence >= 0.8 ? "high" : confidence >= 0.5 ? "medium" : "low") as SafetyIncidentRow["severity"],
    category: String(r?.flagReason ?? r?.contentType ?? ""),
    summary: String(r?.contentType ?? r?.content ?? ""),
    tenant: r?.tenantId ? String(r.tenantId) : null,
    status: (status.includes("resolv") || status.includes("clear")
      ? "resolved"
      : status.includes("review")
        ? "reviewing"
        : status.includes("open")
          ? "open"
          : "unknown"),
    openedAt: typeof r?.createdAt === "string" ? r.createdAt : r?.createdAt ? String(r.createdAt) : "",
  };
};


/**
 * Full tenant costs and the first moderation page. Neither endpoint speaks
 * the cursor grid query contract, so query controls are deliberately absent.
 */
export function AiGovernanceClient({ canReadIncidents = false }: { canReadIncidents?: boolean }) {
  const t = useTranslations("platformB.aiGovernance");
  const common = useTranslations("platformB.common");
  const locale = useLocale();
  const costFetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/platform/ai-costs", adaptCost), []);
  const incidentFetcher = useMemo(
    () => canReadIncidents ? cursorFetcher("admin/api/admin-svc/moderation", adaptIncident) : null,
    [canReadIncidents],
  );

  const tenantTypes: Record<string, string> = {
    district: t("tenantTypes.district"),
    school: t("tenantTypes.school"),
    organization: t("tenantTypes.organization"),
  };
  const incidentStatuses: Record<string, string> = {
    open: t("incidentStatuses.open"),
    reviewing: t("incidentStatuses.reviewing"),
    resolved: t("incidentStatuses.resolved"),
    unknown: common("unavailable"),
  };
  const severities: Record<string, string> = {
    high: t("severities.high"),
    medium: t("severities.medium"),
    low: t("severities.low"),
    unknown: common("unavailable"),
  };

  const costColumns: GridColumn<CostRow>[] = [
    { key: "tenant", label: t("columns.tenant"), cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.tenant}</span> },
    { key: "type", label: t("columns.type"), cell: (r) => <Badge tone="neutral">{tenantTypes[r.type] ?? common("unavailable")}</Badge> },
    { key: "requests", label: t("columns.requests"), align: "right", cell: (r) => <span className="tabular-nums text-slate-600">{new Intl.NumberFormat(locale).format(r.requests24h)}</span> },
    { key: "cost", label: t("columns.cost"), align: "right", cell: (r) => <span className="font-bold tabular-nums text-ink">{new Intl.NumberFormat(locale, { style: "currency", currency: "USD" }).format(r.costUsd24h)}</span> },
    { key: "budget", label: t("columns.budget"), cardRole: "badge", cell: (r) => <Badge tone={!r.budgetAvailable ? "neutral" : r.exceeded ? "danger" : r.warned ? "warn" : "ok"}>{!r.budgetAvailable ? common("unavailable") : r.exceeded ? t("budgetStates.overCap") : r.warned ? t("budgetStates.warning") : t("budgetStates.ok")}</Badge> },
  ];

  const incColumns: GridColumn<IncidentGridRow>[] = [
    { key: "severity", label: t("columns.severity"), cardRole: "badge", cell: (r) => <Badge tone={sevTone(r.severity)}>{severities[r.severity] ?? common("unavailable")}</Badge> },
    { key: "category", label: t("columns.category"), cardRole: "title", cell: (r) => <span className="font-semibold text-ink">{r.category || t("flagFallback")}</span> },
    { key: "summary", label: t("columns.summary"), cell: (r) => <span className="text-slate-600">{r.summary}</span> },
    { key: "tenant", label: t("columns.tenant"), cell: (r) => <span className="text-slate-500">{r.tenant ?? t("platformWide")}</span> },
    { key: "status", label: t("columns.status"), cardRole: "badge", cell: (r) => <Badge tone={r.status === "resolved" ? "ok" : r.status === "reviewing" ? "warn" : "neutral"}>{incidentStatuses[r.status] ?? common("unavailable")}</Badge> },
    { key: "openedAt", label: t("columns.opened"), cell: (r) => <span className="text-slate-500">{r.openedAt}</span> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminDataGrid
        sourceId={SOURCE_IDS.aiCosts}
        heading={t("usageHeading")}
        queryControls={false}
        columns={costColumns}
        fetcher={costFetcher}
        rowName={(r) => r.tenant}
        emptyTitle={t("usageEmptyTitle")}
        emptyBody={t("usageEmptyBody")}
      />
      {incidentFetcher && (
        <AdminDataGrid
          sourceId={SOURCE_IDS.moderation}
          heading={t("incidentsHeading")}
          columns={incColumns}
          fetcher={incidentFetcher}
          rowName={(r) => r.category || t("flagFallback")}
          queryControls={false}
          emptyTitle={t("incidentsEmptyTitle")}
          emptyBody={t("incidentsEmptyBody")}
        />
      )}
    </div>
  );
}
