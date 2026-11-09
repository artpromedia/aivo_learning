/**
 * Role work queue: the top slice of real work rows with an honest
 * "showing N of M" and a console link for the rest. The dataset never
 * moves to the browser; a truncated aggregation says so.
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { formatMetric, isReadable } from "@aivo/admin-contracts";
import type { QueueView } from "@/lib/admin-dashboard/types";
import { AdminStaticCard } from "@/components/admin/ui/AdminInteractiveCard";
import { AdminProvenance, AdminStaleStamp } from "./AdminProvenance";
import { ft } from "./intl";

const CELL_TONE: Record<string, string> = {
  ok: "bg-emerald-50 text-emerald-700",
  warn: "bg-amber-50 text-amber-800",
  danger: "bg-red-50 text-red-700",
  neutral: "",
};

export async function AdminRoleWorkQueue({ queue }: { queue: QueueView }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const renderCell = (row: QueueView["rows"][number], cell: QueueView["rows"][number]["cells"][number], index: number) => {
    const text = cell.metric
      ? formatMetric(cell.metric.value, cell.metric.format, locale) ?? ""
      : cell.textKey
        ? ft(t, cell.textKey)
        : (cell.text ?? "");
    const toneClass = cell.tone && cell.tone !== "neutral" ? CELL_TONE[cell.tone] : "";
    const content = toneClass ? (
      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${toneClass}`}>{text}</span>
    ) : (
      text
    );
    if (!row.href || index !== queue.identityColumn) return content;
    const label = row.actionLabel ? ft(t, row.actionLabel) : text;
    return (
      <Link href={row.href} aria-label={`${label}: ${text}`} className="underline underline-offset-2 hover:text-primary">
        {content}
      </Link>
    );
  };
  return (
    <AdminStaticCard className="flex h-full flex-col gap-3" surface="panel">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-heading text-lg font-bold text-ink">{ft(t, queue.title)}</h3>
        {isReadable(queue.state) && queue.rows.length > 0 ? (
          <span className="rounded-full border border-ws-border bg-card px-2 py-0.5 text-xs text-muted">
            {t("admin.dashboard.queue.showing", {
              shown: queue.rows.length,
              total: queue.totalInRead,
            })}
            {queue.aggregationPartial ? ` · ${t("admin.dashboard.queue.aggregationPartial")}` : ""}
          </span>
        ) : null}
        {queue.state === "stale" && (queue.snapshotAt ?? queue.sourceAsOf) ? (
          <AdminStaleStamp verifiedAt={(queue.snapshotAt ?? queue.sourceAsOf)!} />
        ) : null}
        <Link
          href={queue.console.href}
          className="ms-auto inline-flex items-center gap-1 text-sm font-semibold text-ink hover:underline"
        >
          {ft(t, queue.console.label)} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      {!isReadable(queue.state) ? (
        <div className="rounded-input border border-dashed border-default bg-card px-4 py-6 text-center text-sm text-muted">
          {queue.state === "permission_limited"
            ? t("admin.dashboard.panelState.permissionLimited")
            : queue.state === "not_configured"
              ? t("admin.dashboard.panelState.notConfigured")
              : t("admin.dashboard.queue.pausedDetail")}
        </div>
      ) : queue.rows.length === 0 ? (
        <div className="rounded-input border border-dashed border-default bg-card px-4 py-6 text-center text-sm text-muted">
          {ft(t, queue.emptyLabel)}
        </div>
      ) : (
        <>
        <div className="hidden overflow-x-auto sm:block" tabIndex={0} role="region" aria-label={ft(t, queue.title)}>
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead>
              <tr>
                {queue.columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className="border-b border-default px-2 py-1.5 text-start text-xs font-semibold uppercase tracking-wide text-muted"
                  >
                    {ft(t, col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {queue.rows.map((row) => (
                <tr key={row.id}>
                  {row.cells.map((cell, i) => (
                    <td key={i} className={`border-b border-default px-2 py-2 ${cell.strong ? "font-semibold text-ink" : "text-muted"}`}>
                      {renderCell(row, cell, i)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 sm:hidden">
          {queue.rows.map((row) => (
            <article key={row.id} className="rounded-input border border-default bg-card p-3">
              <dl className="grid gap-2">
                {row.cells.map((cell, index) => (
                  <div key={index} className="flex items-start justify-between gap-3">
                    <dt className="text-xs font-semibold text-muted">{ft(t, queue.columns[index])}</dt>
                    <dd className={`text-end text-sm ${cell.strong ? "font-semibold text-ink" : "text-muted"}`}>
                      {renderCell(row, cell, index)}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
        </>
      )}
      <AdminProvenance
        state={queue.state}
        sourceCategory={queue.sourceCategory}
        readAt={queue.readAt}
        sourceAsOf={queue.sourceAsOf}
        snapshotAt={queue.snapshotAt}
        suppressStateBadge={!isReadable(queue.state)}
        className="mt-auto"
      />
    </AdminStaticCard>
  );
}
