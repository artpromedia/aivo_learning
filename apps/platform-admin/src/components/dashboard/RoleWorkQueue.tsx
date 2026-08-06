import Link from "next/link";
import { cn } from "@/lib/cn";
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
  neutral: "bg-plane-100 text-slate-600",
};

export function RoleWorkQueue({ queue }: { queue: QueueView }) {
  const readable = isReadable(queue.state);
  return (
    <section
      aria-label={queue.title}
      className="overflow-hidden rounded-2xl border border-plane-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-2.5 px-[18px] pb-2.5 pt-[14px]">
        <h2 className="font-heading text-[15px] font-semibold text-ink">{queue.title}</h2>
        {readable ? (
          <span className="rounded-full border border-plane-200 bg-plane-100 px-2 py-0.5 text-[11.5px] font-extrabold tabular-nums text-slate-600">
            {queue.totalInRead.toLocaleString("en-US")}
          </span>
        ) : null}
        <Link
          href={queue.console.href}
          className="ml-auto text-[12.5px] font-extrabold text-aivo-primary-dark underline-offset-[3px] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
        >
          {queue.console.label} →
        </Link>
      </div>
      {!readable ? (
        <div className="px-[18px] pb-4 text-[12.5px] font-semibold text-slate-500">
          {queue.state === "permission_limited"
            ? "Limited by backend policy for your role."
            : "Couldn’t read this queue — it is unavailable, not empty."}
        </div>
      ) : queue.rows.length === 0 ? (
        <div className="px-[18px] pb-4 text-[12.5px] font-semibold text-slate-400">{queue.emptyLabel}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-plane-100 bg-plane-50 text-left text-[10.5px] uppercase tracking-[0.07em] text-slate-400">
                {queue.columns.map((c) => (
                  <th key={c} scope="col" className="whitespace-nowrap px-[14px] py-[9px] font-extrabold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {queue.rows.map((row) => (
                <tr key={row.id} className="border-t border-plane-100">
                  {row.cells.map((cell, i) => (
                    <td key={i} className="whitespace-nowrap px-[14px] py-[9px] tabular-nums">
                      {cell.tone ? (
                        <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-bold capitalize", CELL_TONE[cell.tone])}>
                          {cell.text}
                        </span>
                      ) : (
                        <span className={cell.strong ? "font-bold text-ink" : "text-slate-600"}>{cell.text}</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="border-t border-plane-100 px-[18px] py-2">
        <DataProvenance state={queue.state} source={queue.source} readAt={queue.readAt} sourceAsOf={queue.sourceAsOf} />
      </div>
    </section>
  );
}
