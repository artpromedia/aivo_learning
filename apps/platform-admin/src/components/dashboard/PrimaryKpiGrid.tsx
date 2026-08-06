import { PrimaryKpiCard } from "./PrimaryKpiCard";
import type { KpiView } from "@/lib/dashboard/types";

/** ≤6 primary KPIs: 6-up ≥1280 → 3-up → 2-up → 1-up. Never more than six. */
export function PrimaryKpiGrid({ kpis }: { kpis: KpiView[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-2 min-[900px]:grid-cols-3 plane-wide:grid-cols-6">
      {kpis.slice(0, 6).map((kpi) => (
        <PrimaryKpiCard key={kpi.id} kpi={kpi} />
      ))}
    </div>
  );
}
