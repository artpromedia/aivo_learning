import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import type { OverviewReadState } from "@/lib/platform-api/types";

/**
 * The provenance footer every dashboard number carries: freshness badge +
 * source + read-at, with "read at" and "source as of" kept SEPARATE — request
 * time is never passed off as data time (command-center spec, Phase 2).
 */
export function DataProvenance({
  state,
  source,
  readAt,
  sourceAsOf,
  methodology,
  className,
}: {
  state: OverviewReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
  methodology?: string;
  className?: string;
}) {
  return (
    <div className={className} data-e2e="provenance">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <FreshnessBadge freshness={freshnessOf(state)} asOf={sourceAsOf ? utcTime(sourceAsOf) : undefined} />
        <SourceLine source={source} updated={`read ${utcTime(readAt)} UTC`} methodology={methodology} />
        {sourceAsOf ? (
          <span className="text-[10.5px] font-semibold text-slate-400">source as of {utcTime(sourceAsOf)} UTC</span>
        ) : null}
      </div>
    </div>
  );
}
