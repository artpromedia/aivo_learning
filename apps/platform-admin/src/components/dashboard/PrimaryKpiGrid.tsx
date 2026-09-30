import { PrimaryKpiCard } from "./PrimaryKpiCard";
import type { KpiView } from "@/lib/dashboard/types";

/**
 * ≤6 primary KPIs: one row that fills the width ≥1280 (auto-fit, so four
 * KPIs get four wide cards rather than six slots with gaps) → 3-up → 2-up →
 * 1-up. Never more than six.
 */
export function PrimaryKpiGrid({ kpis }: { kpis: KpiView[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2 min-[900px]:grid-cols-3 plane-wide:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
      {kpis.slice(0, 6).map((kpi) => (
        <PrimaryKpiCard key={kpi.id} kpi={kpi} />
      ))}
    </div>
  );
}
