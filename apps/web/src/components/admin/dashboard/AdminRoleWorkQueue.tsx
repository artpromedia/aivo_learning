/**
 * Role work queue: the top slice of real work rows with an honest
 * "showing N of M" and a console link for the rest. The dataset never
 * moves to the browser; a truncated aggregation says so.
 */
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { isReadable } from "@aivo/admin-contracts";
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
  return (
    <AdminStaticCard className="flex h-full flex-col gap-3" surface="panel">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-heading text-[17px] font-bold text-ink">{ft(t, queue.title)}</h3>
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
          className="ms-auto text-sm font-semibold text-primary hover:underline"
        >
          {ft(t, queue.console.label)} <span aria-hidden="true">→</span>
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
        // Keyboard-operable scroll region (WCAG 2.1.1): at narrow viewports
        // the table overflows horizontally and its rows hold no focusable
        // content, so the container itself must take focus to scroll.
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={ft(t, queue.title)}>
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
                  {row.cells.map((cell, i) => {
                    const text = cell.textKey ? ft(t, cell.textKey) : (cell.text ?? "");
                    const toneClass = cell.tone && cell.tone !== "neutral" ? CELL_TONE[cell.tone] : "";
                    const inner = toneClass ? (
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${toneClass}`}>{text}</span>
                    ) : (
                      text
                    );
                    return (
                      <td
                        key={i}
                        className={`border-b border-default px-2 py-2 ${cell.strong ? "font-semibold text-ink" : "text-muted"}`}
                      >
                        {i === 0 && row.href ? (
                          <Link href={row.href} className="underline underline-offset-2 hover:text-primary">
                            {inner}
                          </Link>
                        ) : (
                          inner
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
