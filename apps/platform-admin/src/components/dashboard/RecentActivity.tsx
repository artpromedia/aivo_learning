import Link from "next/link";
import { cn } from "@/lib/cn";
import { isReadable } from "@/lib/dashboard/provenance";
import type { ActivityView } from "@/lib/dashboard/types";
import { DataProvenance } from "./DataProvenance";

/**
 * Recent audited receipts, scoped server-side to what the role may read.
 * Rendered only for roles holding the audit console; links there when held.
 */
export function RecentActivity({ activity }: { activity: ActivityView }) {
  const readable = isReadable(activity.state);
  return (
    <section aria-label="Recent activity" className="rounded-2xl border border-plane-200 bg-white p-[18px] shadow-sm">
      <div className="flex items-center gap-2.5">
        <h2 className="font-heading text-[15px] font-semibold text-ink">Recent activity</h2>
        <span className="text-[11.5px] font-bold text-slate-400">audited receipts</span>
        {activity.href ? (
          <Link
            href={activity.href}
            className="ml-auto text-[12.5px] font-extrabold text-aivo-primary-dark underline-offset-[3px] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            Open audit log →
          </Link>
        ) : null}
      </div>
      {!readable ? (
        <p className="mt-3 text-[12.5px] font-semibold text-slate-500">
          {activity.state === "permission_limited"
            ? "Limited by backend policy for your role."
            : "Couldn’t read the audit log — activity is unavailable, not empty."}
        </p>
      ) : activity.rows.length === 0 ? (
        <p className="mt-3 text-[12.5px] font-semibold text-slate-400">No audited actions in this read.</p>
      ) : (
        <ul className="mt-2.5">
          {activity.rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-plane-50 py-2 first:border-t-0">
              <code className="text-[12px] font-bold text-slate-700">{row.action}</code>
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-500">{row.actor}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10.5px] font-extrabold",
                  row.outcome === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700",
                )}
              >
                {row.outcome}
              </span>
              <span className="text-[11.5px] font-semibold tabular-nums text-slate-400">{row.at}</span>
            </li>
          ))}
        </ul>
      )}
      <DataProvenance
        className="mt-2.5 border-t border-plane-100 pt-2"
        state={activity.state}
        source={activity.source}
        readAt={activity.readAt}
        sourceAsOf={activity.sourceAsOf}
      />
    </section>
  );
}
