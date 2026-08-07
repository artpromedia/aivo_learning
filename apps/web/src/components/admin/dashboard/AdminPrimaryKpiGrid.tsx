/**
 * KPI grid — renders at most six cards. The cap is enforced in the
 * view-model builder AND here (belt + suspenders), never through CSS.
 */
import { MAX_PRIMARY_KPIS } from "@aivo/admin-contracts";
import type { KpiView } from "@/lib/admin-dashboard/types";
import { AdminPrimaryKpiCard } from "./AdminPrimaryKpiCard";

export function AdminPrimaryKpiGrid({ kpis }: { kpis: KpiView[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {kpis.slice(0, MAX_PRIMARY_KPIS).map((kpi) => (
        <AdminPrimaryKpiCard key={kpi.id} kpi={kpi} />
      ))}
    </div>
  );
}
