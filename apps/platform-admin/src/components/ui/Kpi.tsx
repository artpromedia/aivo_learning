import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { Sparkline } from "@/components/ui/charts";
import { FreshnessBadge, SourceLine, type Freshness } from "@/components/ui/FreshnessBadge";

/**
 * Colorful, clickable KPI card for the operational dashboard (§8). Each card is
 * an anchor to a filtered operational list (e.g. "Failed emails" →
 * /platform/emails?tab=Failed), so the overview is a launchpad, not a dead-end.
 * Cards with no href render as a static tile (still color-coded).
 */

export type KpiTone = "violet" | "cyan" | "emerald" | "amber" | "rose" | "indigo" | "sky" | "slate";

const TONES: Record<KpiTone, { ring: string; chip: string; bar: string; spark: string; hover: string }> = {
  violet: { ring: "border-violet-200", chip: "bg-violet-100 text-violet-700", bar: "bg-violet-500", spark: "#7C3AED", hover: "hover:border-violet-300" },
  cyan: { ring: "border-cyan-200", chip: "bg-cyan-100 text-cyan-700", bar: "bg-cyan-500", spark: "#06B6D4", hover: "hover:border-cyan-300" },
  emerald: { ring: "border-emerald-200", chip: "bg-emerald-100 text-emerald-700", bar: "bg-emerald-500", spark: "#10B981", hover: "hover:border-emerald-300" },
  amber: { ring: "border-amber-200", chip: "bg-amber-100 text-amber-700", bar: "bg-amber-500", spark: "#F59E0B", hover: "hover:border-amber-300" },
  rose: { ring: "border-rose-200", chip: "bg-rose-100 text-rose-700", bar: "bg-rose-500", spark: "#EF4444", hover: "hover:border-rose-300" },
  indigo: { ring: "border-indigo-200", chip: "bg-indigo-100 text-indigo-700", bar: "bg-indigo-500", spark: "#6366F1", hover: "hover:border-indigo-300" },
  sky: { ring: "border-sky-200", chip: "bg-sky-100 text-sky-700", bar: "bg-sky-500", spark: "#0EA5E9", hover: "hover:border-sky-300" },
  slate: { ring: "border-plane-200", chip: "bg-plane-100 text-slate-600", bar: "bg-slate-400", spark: "#64748B", hover: "hover:border-plane-300" },
};

export interface KpiCardProps {
  label: string;
  value: string | number;
  tone?: KpiTone;
  href?: string;
  icon?: ReactNode;
  /** Optional inline trend sparkline data. */
  spark?: number[];
  /** Optional period-over-period delta (percent). */
  deltaPct?: number;
  /** Small caption under the value (e.g. "of 4,200 seats"). */
  caption?: string;
  /** Higher-emphasis attention flag (renders a red dot) — e.g. failures > 0. */
  alert?: boolean;
  /**
   * The underlying data source could not be read. Renders an explicit muted
   * "Unavailable" state instead of a value — so a failed upstream read is never
   * shown as a real number (e.g. a fabricated 0).
   */
  unavailable?: boolean;
  /**
   * Honest-data labelling (design §B): where the number came from, when it was
   * read, and how much to trust it. When `source` is set, the card renders the
   * source + updated line; `freshness` adds the trust badge; `methodology`
   * explains derived figures. `unavailable: true` implies freshness
   * "unavailable" without repeating it.
   */
  source?: string;
  updated?: string;
  freshness?: Freshness;
  methodology?: string;
}

export function KpiCard({
  label, value, tone = "slate", href, icon, spark, deltaPct, caption, alert, unavailable,
  source, updated, freshness, methodology,
}: KpiCardProps) {
  const t = TONES[tone];
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon ? <span className={cn("grid h-7 w-7 place-items-center rounded-lg", t.chip)}>{icon}</span> : null}
          <span className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{label}</span>
          {alert && !unavailable ? <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-label="needs attention" /> : null}
          {unavailable ? <span className="h-1.5 w-1.5 rounded-full bg-slate-400" aria-label="data unavailable" /> : null}
        </div>
        {href ? <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 transition group-hover:text-slate-500" /> : null}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div>
          {unavailable ? (
            <div className="font-heading text-[15px] font-semibold leading-none text-slate-400" title="Source unavailable — the upstream read failed">
              Unavailable
            </div>
          ) : (
            <div className="font-heading text-[24px] font-semibold leading-none text-ink">
              {typeof value === "number" ? value.toLocaleString() : value}
            </div>
          )}
          {caption ? <div className="mt-1 text-[11px] font-semibold text-slate-400">{caption}</div> : null}
        </div>
        {spark && spark.length > 1 && !unavailable ? <Sparkline values={spark} color={t.spark} /> : null}
      </div>
      {typeof deltaPct === "number" ? (
        <div className={cn("mt-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold", deltaPct >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
          {deltaPct >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
          {Math.abs(deltaPct)}%
        </div>
      ) : null}
      {source || freshness || unavailable ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-plane-100 pt-1.5">
          {freshness || unavailable ? (
            <FreshnessBadge freshness={unavailable ? "unavailable" : freshness!} asOf={updated} />
          ) : null}
          {source && updated ? <SourceLine source={source} updated={updated} methodology={methodology} /> : null}
        </div>
      ) : null}
    </>
  );

  const cls = cn(
    "group block rounded-2xl border bg-white px-[18px] py-[15px] shadow-sm transition",
    t.ring,
    href ? cn("hover:shadow-md", t.hover) : "",
  );

  return href ? (
    <Link href={href} className={cls}>
      <span className={cn("mb-2.5 -mt-0.5 block h-[3px] w-9 rounded-full", t.bar)} />
      {body}
    </Link>
  ) : (
    <div className={cls}>
      <span className={cn("mb-2.5 -mt-0.5 block h-[3px] w-9 rounded-full", t.bar)} />
      {body}
    </div>
  );
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 xl:grid-cols-4">{children}</div>;
}
