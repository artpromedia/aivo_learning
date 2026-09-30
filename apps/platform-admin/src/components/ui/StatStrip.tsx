import type { ReactNode } from "react";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import type { OverviewReadState } from "@/lib/platform-api/types";

type Tone = "neutral" | "ok" | "warn" | "danger" | "info";
const DOT: Record<Tone, string> = {
  neutral: "bg-slate-400", ok: "bg-emerald-500", warn: "bg-amber-500", danger: "bg-red-500", info: "bg-sky-500",
};

export interface StatItem {
  label: string;
  /** null = the summary read failed — renders an explicit Unavailable, never 0. */
  value: string | null;
  foot?: string;
  tone?: Tone;
}

export interface StatProvenance {
  state: OverviewReadState;
  source: string;
  readAt: string;
  sourceAsOf?: string;
}

/**
 * The 4-up summary strip above each console's table. When the page passes the
 * source read result, the strip carries one provenance line for all four
 * figures — and a failed read shows "Unavailable" cells instead of zeros.
 */
export function StatStrip({ items, provenance }: { items: StatItem[]; provenance?: StatProvenance }) {
  return (
    <div className="mb-[18px]">
      <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
        {items.map((s) => (
          <div key={s.label} className="rounded-2xl border border-plane-200 bg-white px-[18px] py-[15px] shadow-sm">
            <div className="flex items-center gap-2">
              <span className={`inline-block h-2 w-2 rounded-full ${s.value == null ? "bg-slate-300" : DOT[s.tone ?? "neutral"]}`} />
              <span className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{s.label}</span>
            </div>
            {s.value == null ? (
              <div
                className="mt-[9px] font-heading text-[14px] font-semibold text-freshness-unavailable"
                title="This figure could not be read. It is not zero."
              >
                Unavailable
              </div>
            ) : (
              <div className="mt-[7px] font-heading text-[23px] font-semibold tabular-nums text-ink">{s.value}</div>
            )}
            {s.foot && s.value != null ? <div className="mt-px text-[11.5px] font-semibold text-slate-400">{s.foot}</div> : null}
          </div>
        ))}
      </div>
      {provenance ? (
        <div data-e2e="provenance" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
          <FreshnessBadge
            freshness={freshnessOf(provenance.state)}
            asOf={provenance.sourceAsOf ? utcTime(provenance.sourceAsOf) : undefined}
          />
          <SourceLine source={provenance.source} updated={`read ${utcTime(provenance.readAt)} UTC`} />
        </div>
      ) : null}
    </div>
  );
}

/** Entity avatar + name cell (district logo chip), reused across tables/drawers. */
export function EntityCell({ name, mono, color, sub }: { name: string; mono: string; color: string; sub?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold"
        style={{ background: `${color}1A`, color, border: `1px solid ${color}33` }}
      >
        {mono}
      </span>
      <div className="min-w-0">
        <div className="truncate font-bold text-ink">{name}</div>
        {sub ? <div className="truncate text-[12px] text-slate-400">{sub}</div> : null}
      </div>
    </div>
  );
}

/** Read-only banner shown when the operator has `read` (not `manage`) on a console. */
export function ReadOnlyPill() {
  return (
    <span className="inline-flex h-10 items-center gap-[7px] whitespace-nowrap rounded-full border border-ws-border bg-ws-surface px-4 text-[13px] font-bold text-slate-600">
      Read-only access
    </span>
  );
}

/** Scoped-workspace banner shown to non-super roles. */
export function ScopedBanner({ roleLabel, color }: { roleLabel: string; color: string }) {
  return (
    <div className="mb-[18px] flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-card px-4 py-[9px]" style={{ background: `${color}12`, border: `1px solid ${color}33` }}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className="text-[13px] font-bold text-slate-700">Scoped workspace · {roleLabel}</span>
      <span className="text-[12px] font-semibold text-slate-600">— navigation and actions are limited to this role&apos;s granted permissions.</span>
    </div>
  );
}
