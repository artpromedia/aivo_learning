"use client";

import { Badge } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { AiCostRow, SafetyIncidentRow } from "@/lib/platform-api/types";

type CostRow = AiCostRow & { id: string };

const sevTone = (s: string) => (s === "critical" || s === "high" ? "danger" : s === "medium" ? "warn" : "neutral");

export function AiGovernanceClient({ costs, incidents }: { costs: AiCostRow[]; incidents: SafetyIncidentRow[] }) {
  const costRows: CostRow[] = costs.map((c, i) => ({ ...c, id: `${c.tenant}-${i}` }));

  const costColumns: Column<CostRow>[] = [
    { key: "tenant", label: "Tenant", sortValue: (r) => r.tenant, cell: (r) => <span className="font-bold text-ink">{r.tenant}</span> },
    { key: "type", label: "Type", sortValue: (r) => r.type, cell: (r) => <Badge tone="neutral">{r.type}</Badge> },
    { key: "requests", label: "Requests", align: "right", sortValue: (r) => r.requests24h, cell: (r) => <span className="tabular-nums text-slate-600">{r.requests24h.toLocaleString()}</span> },
    { key: "cost", label: "Est. cost", align: "right", sortValue: (r) => r.costUsd24h, cell: (r) => <span className="font-bold tabular-nums text-ink">${r.costUsd24h.toFixed(2)}</span> },
    { key: "budget", label: "Budget", sortValue: (r) => (r.exceeded ? 2 : r.warned ? 1 : 0), cell: (r) => <Badge tone={r.exceeded ? "danger" : r.warned ? "warn" : "ok"}>{r.exceeded ? "over cap" : r.warned ? "warning" : "ok"}</Badge> },
  ];

  const incColumns: Column<SafetyIncidentRow>[] = [
    { key: "severity", label: "Severity", sortValue: (r) => r.severity, cell: (r) => <Badge tone={sevTone(r.severity)}>{r.severity}</Badge> },
    { key: "category", label: "Category", sortValue: (r) => r.category, cell: (r) => <span className="font-semibold text-ink">{r.category}</span> },
    { key: "summary", label: "Summary", cell: (r) => <span className="text-slate-600">{r.summary}</span> },
    { key: "tenant", label: "Tenant", sortValue: (r) => r.tenant ?? "", cell: (r) => <span className="text-slate-500">{r.tenant ?? "platform-wide"}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={r.status === "resolved" ? "ok" : r.status === "reviewing" ? "warn" : "neutral"}>{r.status}</Badge> },
    { key: "openedAt", label: "Opened", sortValue: (r) => r.openedAt, cell: (r) => <span className="text-slate-400">{r.openedAt}</span> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <DataTable heading="AI usage & budgets (24h)" rows={costRows} columns={costColumns} pageSize={6} />
      <DataTable
        heading="Safety incidents"
        rows={incidents}
        columns={incColumns}
        pageSize={6}
        tabs={[
          { label: "Open", predicate: (r) => r.status === "open" },
          { label: "Reviewing", predicate: (r) => r.status === "reviewing" },
          { label: "Resolved", predicate: (r) => r.status === "resolved" },
        ]}
      />
    </div>
  );
}
