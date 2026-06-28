import type { ReactNode } from "react";

type Tone = "neutral" | "ok" | "warn" | "danger" | "info";
const DOT: Record<Tone, string> = {
  neutral: "bg-slate-400", ok: "bg-emerald-500", warn: "bg-amber-500", danger: "bg-red-500", info: "bg-sky-500",
};

export interface StatItem {
  label: string;
  value: string;
  foot?: string;
  tone?: Tone;
}

/** The 4-up summary strip above each console's table. */
export function StatStrip({ items }: { items: StatItem[] }) {
  return (
    <div className="mb-[18px] grid grid-cols-2 gap-3.5 md:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className="rounded-2xl border border-plane-200 bg-white px-[18px] py-[15px] shadow-sm">
          <div className="flex items-center gap-2">
            <span className={`inline-block h-2 w-2 rounded-full ${DOT[s.tone ?? "neutral"]}`} />
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{s.label}</span>
          </div>
          <div className="mt-[7px] font-heading text-[23px] font-semibold text-ink">{s.value}</div>
          {s.foot ? <div className="mt-px text-[11.5px] font-semibold text-slate-400">{s.foot}</div> : null}
        </div>
      ))}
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
    <span className="inline-flex h-10 items-center gap-[7px] whitespace-nowrap rounded-xl border border-plane-200 bg-plane-100 px-4 text-[13px] font-bold text-slate-500">
      Read-only access
    </span>
  );
}

/** Scoped-workspace banner shown to non-super roles. */
export function ScopedBanner({ roleLabel, color }: { roleLabel: string; color: string }) {
  return (
    <div className="mb-[18px] flex items-center gap-2.5 rounded-xl px-4 py-[9px]" style={{ background: `${color}12`, border: `1px solid ${color}33` }}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className="text-[13px] font-bold text-slate-700">Scoped workspace · {roleLabel}</span>
      <span className="text-[12px] font-semibold text-slate-400">— navigation and actions are limited to this role&apos;s granted permissions.</span>
    </div>
  );
}
