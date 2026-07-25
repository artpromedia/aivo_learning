"use client";

import { useMemo } from "react";
import { Badge } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { cursorFetcher } from "@/lib/platform-api/grid";
import type { AiCostRow, SafetyIncidentRow } from "@/lib/platform-api/types";

type CostRow = AiCostRow & { id: string };

const sevTone = (s: string) => (s === "critical" || s === "high" ? "danger" : s === "medium" ? "warn" : "neutral");

// Client-safe mirrors of the server.ts adapters (server.ts is server-only and
// must not be imported here). Wire shape: admin-svc ai-costs / moderation.
const adaptCost = (wire: unknown): CostRow => {
  const r = wire as Record<string, unknown>;
  const budget = r?.budget as Record<string, unknown> | undefined;
  const tenant = String(r?.tenantName ?? r?.tenantId ?? "—");
  return {
    id: String(r?.tenantId ?? tenant),
    tenant,
    type: String(r?.tenantType ?? "—"),
    requests24h: Number(r?.requestCount24h ?? 0),
    costUsd24h: Number(r?.estimatedCostUsd24h ?? 0),
    warned: Boolean(budget?.warned),
    exceeded: Boolean(budget?.exceeded),
  };
};

const adaptIncident = (wire: unknown): SafetyIncidentRow => {
  const r = wire as Record<string, unknown>;
  const confidence = Number(r?.flagConfidence ?? 0);
  const status = String(r?.status ?? "").toLowerCase();
  return {
    id: String(r?.id ?? ""),
    severity: (confidence >= 0.8 ? "high" : confidence >= 0.5 ? "medium" : "low") as SafetyIncidentRow["severity"],
    category: String(r?.flagReason ?? r?.contentType ?? "flag"),
    summary: String(r?.contentType ?? r?.content ?? ""),
    tenant: r?.tenantId ? String(r.tenantId) : null,
    status: (status.includes("resolv") || status.includes("clear")
      ? "resolved"
      : status.includes("review")
        ? "reviewing"
        : "open") as SafetyIncidentRow["status"],
    openedAt: typeof r?.createdAt === "string" ? r.createdAt : r?.createdAt ? String(r.createdAt) : "",
  };
};

// Tab keys must equal the OLD DataTable labels — ?tab= deep links carry them.
const INCIDENT_TABS = [
  { key: "Open", label: "Open" },
  { key: "Reviewing", label: "Reviewing" },
  { key: "Resolved", label: "Resolved" },
] as const;

/**
 * Both governance lists on the server-cursor grid: search/sort/tab/paging
 * round-trip through admin-svc and the browser holds one page of each. This
 * surface is read-only (no mutations), so no reloadKey is wired.
 */
export function AiGovernanceClient() {
  const costFetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/platform/ai-costs", adaptCost), []);
  const incidentFetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/moderation", adaptIncident), []);

  const costColumns: GridColumn<CostRow>[] = [
    { key: "tenant", label: "Tenant", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.tenant}</span> },
    { key: "type", label: "Type", sortable: true, cell: (r) => <Badge tone="neutral">{r.type}</Badge> },
    { key: "requests", label: "Requests", align: "right", sortable: true, cell: (r) => <span className="tabular-nums text-slate-600">{r.requests24h.toLocaleString()}</span> },
    { key: "cost", label: "Est. cost", align: "right", sortable: true, cell: (r) => <span className="font-bold tabular-nums text-ink">${r.costUsd24h.toFixed(2)}</span> },
    { key: "budget", label: "Budget", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={r.exceeded ? "danger" : r.warned ? "warn" : "ok"}>{r.exceeded ? "over cap" : r.warned ? "warning" : "ok"}</Badge> },
  ];

  const incColumns: GridColumn<SafetyIncidentRow>[] = [
    { key: "severity", label: "Severity", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={sevTone(r.severity)}>{r.severity}</Badge> },
    { key: "category", label: "Category", sortable: true, cardRole: "title", cell: (r) => <span className="font-semibold text-ink">{r.category}</span> },
    { key: "summary", label: "Summary", cell: (r) => <span className="text-slate-600">{r.summary}</span> },
    { key: "tenant", label: "Tenant", sortable: true, cell: (r) => <span className="text-slate-500">{r.tenant ?? "platform-wide"}</span> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={r.status === "resolved" ? "ok" : r.status === "reviewing" ? "warn" : "neutral"}>{r.status}</Badge> },
    { key: "openedAt", label: "Opened", sortable: true, cell: (r) => <span className="text-slate-400">{r.openedAt}</span> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminDataGrid
        heading="AI usage & budgets (24h)"
        columns={costColumns}
        fetcher={costFetcher}
        rowName={(r) => r.tenant}
        emptyTitle="No AI usage recorded"
        emptyBody="Per-tenant AI spend appears here as tenants generate requests."
      />
      <AdminDataGrid
        heading="Safety incidents"
        columns={incColumns}
        fetcher={incidentFetcher}
        rowName={(r) => r.category}
        tabs={INCIDENT_TABS}
        emptyTitle="No safety incidents"
        emptyBody="Incidents appear here as moderation flags AI interactions."
      />
    </div>
  );
}
