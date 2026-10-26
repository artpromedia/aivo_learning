import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { isReadable } from "@/lib/dashboard/provenance";
import type { ActivityView } from "@/lib/dashboard/types";
import { DataProvenance } from "./DataProvenance";

/**
 * Recent audited receipts, scoped server-side to what the role may read.
 * Rendered only for roles holding the audit console; links there when held.
 */
export function RecentActivity({ activity }: { activity: ActivityView }) {
  const t = useTranslations("platformOverview");
  const readable = isReadable(activity.state);
  return (
    <section aria-label={t("recentActivity")} className="rounded-panel bg-ws-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="font-heading text-[18px] font-semibold text-ink">{t("recentActivity")}</h2>
        <span className="text-[12px] font-bold text-slate-500">{t("auditedReceipts")}</span>
        {activity.href ? (
          <Link
            href={activity.href}
            className="ms-auto text-[12.5px] font-extrabold text-aivo-primary-dark underline-offset-[3px] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            {t("openAuditLog")} →
          </Link>
        ) : null}
      </div>
      {!readable ? (
        <p className="mt-4 rounded-card border border-dashed border-plane-300 bg-white px-4 py-5 text-center text-[12.5px] font-semibold text-slate-600">
          {activity.state === "permission_limited"
            ? t("activityPermissionLimited")
            : t("activityUnavailable")}
        </p>
      ) : activity.rows.length === 0 ? (
        <p className="mt-4 rounded-card bg-white px-4 py-5 text-center text-[12.5px] font-semibold text-slate-600">{t("noAuditedActions")}</p>
      ) : (
        <ul className="mt-4 space-y-1.5">
          {activity.rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-2xl bg-white px-3.5 py-2.5">
              <span
                aria-hidden
                className={cn("h-2 w-2 shrink-0 rounded-full", row.outcome === "success" ? "bg-series-1" : "bg-red-600")}
              />
              <code className="text-[12px] font-bold text-slate-700">{row.action}</code>
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-600">{row.actor}</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10.5px] font-extrabold",
                  row.outcome === "success" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700",
                )}
              >
                {row.outcome === "success" ? t("outcomeSuccess") : t("outcomeFailure")}
              </span>
              <span className="text-[11.5px] font-semibold tabular-nums text-slate-500">{row.at}</span>
            </li>
          ))}
        </ul>
      )}
      <DataProvenance
        className="mt-4 border-t border-ws-border pt-2.5"
        state={activity.state}
        source={activity.source}
        readAt={activity.readAt}
        sourceAsOf={activity.sourceAsOf}
      />
    </section>
  );
}
