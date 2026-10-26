import Link from "next/link";
import { cn } from "@/lib/cn";
import { useLocale, useTranslations } from "next-intl";
import { isReadable } from "@/lib/dashboard/provenance";
import type { QueueView } from "@/lib/dashboard/types";
import { DataProvenance } from "./DataProvenance";

/**
 * The role's work queue: a compact, server-rendered slice of the SAME
 * permission-scoped read the owning console uses, with one link into the full
 * console (server-cursor grid, URL state, bulk actions). The overview never
 * moves the dataset into the browser — five rows, then the console.
 */
const CELL_TONE: Record<string, string> = {
  ok: "bg-emerald-50 text-emerald-700",
  warn: "bg-amber-50 text-amber-700",
  danger: "bg-red-50 text-red-700",
  neutral: "bg-ws-surface text-slate-700",
};

export function RoleWorkQueue({ queue }: { queue: QueueView }) {
  const t = useTranslations("platformOverview");
  const locale = useLocale();
  const readable = isReadable(queue.state);
  const renderCell = (row: QueueView["rows"][number], cell: QueueView["rows"][number]["cells"][number], index: number) => {
    const content = cell.tone ? (
      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-bold capitalize", CELL_TONE[cell.tone])}>{cell.text}</span>
    ) : (
      <span className={cell.strong ? "font-bold text-ink" : "text-slate-600"}>{cell.text}</span>
    );
    if (!row.record || index !== queue.identityColumn) return content;
    return (
      <Link
        href={row.record.href}
        aria-label={`${row.record.label}: ${cell.text}`}
        className="font-semibold text-aivo-primary-dark underline underline-offset-2 hover:text-aivo-primary"
      >
        {content}
      </Link>
    );
  };
  return (
    <section
      aria-label={queue.title}
      className="overflow-hidden rounded-panel border border-ws-border bg-white"
    >
      <div className="flex flex-wrap items-center gap-2.5 px-5 pb-3 pt-5 sm:px-6">
        <h2 className="font-heading text-[18px] font-semibold text-ink">{queue.title}</h2>
        {readable ? (
          <span className="rounded-full bg-ws-pill px-2.5 py-0.5 text-[11.5px] font-extrabold tabular-nums text-white">
            {new Intl.NumberFormat(locale).format(queue.totalInRead)}
          </span>
        ) : null}
        <Link
          href={queue.console.href}
          className="ms-auto text-[12.5px] font-extrabold text-aivo-primary-dark underline-offset-[3px] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
        >
          {queue.console.label} →
        </Link>
      </div>
      {!readable ? (
        <div className="mx-5 mb-5 rounded-card border border-dashed border-plane-300 px-4 py-5 text-center text-[12.5px] font-semibold text-slate-600 sm:mx-6">
          {queue.state === "permission_limited"
            ? t("queuePermissionLimited")
            : t("queueUnavailable")}
        </div>
      ) : queue.rows.length === 0 ? (
        <div className="mx-5 mb-5 rounded-card bg-ws-surface px-4 py-5 text-center text-[12.5px] font-semibold text-slate-600 sm:mx-6">{queue.emptyLabel}</div>
      ) : (
        <>
        <div className="hidden overflow-x-auto sm:block" tabIndex={0} role="region" aria-label={queue.title}>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-ws-border bg-ws-surface text-start text-[10.5px] uppercase tracking-[0.07em] text-slate-600">
                {queue.columns.map((c) => (
                  <th key={c} scope="col" className="whitespace-nowrap px-5 py-2.5 text-start font-extrabold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {queue.rows.map((row) => (
                <tr key={row.id} className="border-t border-ws-border">
                  {row.cells.map((cell, i) => (
                    <td key={i} className="whitespace-nowrap px-5 py-3 tabular-nums">{renderCell(row, cell, i)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 px-5 pb-5 sm:hidden">
          {queue.rows.map((row) => (
            <article key={row.id} className="rounded-card border border-ws-border bg-ws-surface p-3">
              <dl className="grid gap-2">
                {row.cells.map((cell, index) => (
                  <div key={index} className="flex items-start justify-between gap-3">
                    <dt className="text-[10.5px] font-extrabold uppercase tracking-wide text-slate-500">{queue.columns[index]}</dt>
                    <dd className="text-end text-[12.5px] tabular-nums">{renderCell(row, cell, index)}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
        </>
      )}
      <div className="border-t border-ws-border px-5 py-2.5 sm:px-6">
        <DataProvenance state={queue.state} source={queue.source} readAt={queue.readAt} sourceAsOf={queue.sourceAsOf} />
      </div>
    </section>
  );
}
