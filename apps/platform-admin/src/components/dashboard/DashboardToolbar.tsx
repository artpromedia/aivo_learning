import Link from "next/link";
import { cn } from "@/lib/cn";
import { utcTime } from "@/lib/dashboard/provenance";
import { PERIODS, type Period } from "@/lib/dashboard/types";
import type { DashboardViewModel } from "@/lib/dashboard/types";
import { ButtonLink } from "@/components/primitives";
import { RefreshButton } from "./RefreshButton";
import { SnapshotStatus } from "./SnapshotStatus";

/**
 * Page context bar (command-center spec §7.1): workspace identity, period
 * control, timezone, manual refresh, read-at clock, overall snapshot chip,
 * and the role's REAL quick actions. The period control renders ONLY when at
 * least one widget on this role's dashboard actually reacts to it — a control
 * that changes nothing must not exist. Auto-refresh and saved workspaces have
 * no backing and are not rendered.
 *
 * Period selection is a set of links writing `?period=` (URL-shareable,
 * server-validated) — zero client state.
 */
export function DashboardToolbar({
  vm,
  team,
}: {
  vm: DashboardViewModel;
  team: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-plane-200 bg-white px-4 py-2.5 shadow-sm">
      <span className="text-[13px] font-extrabold text-slate-600">{team} workspace</span>

      {vm.periodAware ? (
        <nav aria-label="Period" className="inline-flex overflow-hidden rounded-xl border border-plane-200">
          {PERIODS.map((p: Period) => {
            const active = p === vm.period;
            return (
              <Link
                key={p}
                href={`/platform?period=${p}`}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "px-3 py-1.5 text-[12.5px] font-extrabold transition focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aivo-primary",
                  active ? "bg-aivo-primary text-white" : "bg-white text-slate-500 hover:bg-plane-50",
                )}
              >
                {p}
              </Link>
            );
          })}
        </nav>
      ) : (
        <span className="rounded-full border border-plane-200 bg-plane-50 px-2.5 py-1 text-[11.5px] font-extrabold text-slate-500">
          Current snapshot
        </span>
      )}

      <span className="text-[12px] font-bold text-slate-400" title="All timestamps are UTC">
        UTC
      </span>

      <RefreshButton snapshotLabel={`${vm.snapshot.state}, ${vm.snapshot.reporting} of ${vm.snapshot.total} sources reporting`} />

      {vm.quickActions.map((qa) => (
        <ButtonLink key={qa.href} href={qa.href} variant="secondary" className="!h-8 !px-3 !py-0 !text-[12.5px]">
          {qa.label}
        </ButtonLink>
      ))}

      <span className="ml-auto inline-flex flex-wrap items-center gap-2.5">
        <span data-e2e="read-at" className="text-[12.5px] font-bold text-slate-500 tabular-nums">
          Read from source {utcTime(vm.snapshot.readAt)}
        </span>
        <SnapshotStatus snapshot={vm.snapshot} />
      </span>
    </div>
  );
}
