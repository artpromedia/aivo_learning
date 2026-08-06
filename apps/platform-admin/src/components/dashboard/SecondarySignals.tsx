import Link from "next/link";
import type { SignalRow } from "@/lib/dashboard/types";

/**
 * "All platform signals" — background counts demoted from the KPI grid,
 * collapsed by default behind a zero-JS, keyboard-accessible disclosure.
 * Plain text rows, not cards: these are reference figures, not decisions.
 */
export function SecondarySignals({ signals }: { signals: SignalRow[] }) {
  if (signals.length === 0) return null;
  return (
    <details className="rounded-2xl border border-plane-200 bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-[18px] py-3 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-[11px] text-slate-400 transition-transform [details[open]_&]:rotate-90 motion-reduce:transition-none">
          ▸
        </span>
        <span className="font-heading text-[14.5px] font-semibold text-slate-700">All platform signals</span>
        <span className="text-[12px] font-bold text-slate-400">background counts — demoted from the KPI grid</span>
      </summary>
      <div className="grid grid-cols-1 gap-x-6 px-[18px] pb-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {signals.map((s) => (
          <div key={s.label} className="flex items-baseline gap-2 border-t border-plane-50 py-2 text-[13px]">
            <span className="font-bold text-slate-500">{s.label}</span>
            {s.href ? (
              <Link
                href={s.href}
                className="ml-auto font-extrabold tabular-nums text-ink underline-offset-[3px] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
              >
                {s.value}
              </Link>
            ) : (
              <span className="ml-auto font-extrabold tabular-nums text-ink">{s.value}</span>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
