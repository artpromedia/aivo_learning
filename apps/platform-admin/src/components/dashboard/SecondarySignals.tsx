import Link from "next/link";
import { useTranslations } from "next-intl";
import type { SignalRow } from "@/lib/dashboard/types";

/**
 * "All platform signals" — background counts demoted from the KPI grid,
 * collapsed by default behind a zero-JS, keyboard-accessible disclosure.
 * Plain text rows, not cards: these are reference figures, not decisions.
 */
export function SecondarySignals({ signals }: { signals: SignalRow[] }) {
  const t = useTranslations("platformOverview");
  if (signals.length === 0) return null;
  return (
    <details className="rounded-panel border border-ws-border bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2.5 rounded-panel px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary sm:px-6 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-[11px] text-slate-500 rtl:-scale-x-100 transition-transform [details[open]_&]:rotate-90 motion-reduce:transition-none">
          ▸
        </span>
        <span className="font-heading text-[16px] font-semibold text-slate-800">{t("allPlatformSignals")}</span>
        <span className="text-[12px] font-bold text-slate-500">{t("backgroundSignals")}</span>
      </summary>
      <div className="grid grid-cols-1 gap-x-6 px-5 pb-4 sm:grid-cols-2 sm:px-6 xl:grid-cols-3">
        {signals.map((s) => (
          <div key={s.label} className="flex items-baseline gap-2 border-t border-ws-border py-2.5 text-[13px]">
            <span className="font-bold text-slate-600">{s.label}</span>
            {s.href ? (
              <Link
                href={s.href}
                className="ms-auto font-extrabold tabular-nums text-ink underline-offset-[3px] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
              >
                {s.value}
              </Link>
            ) : (
              <span className="ms-auto font-extrabold tabular-nums text-ink">{s.value}</span>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
