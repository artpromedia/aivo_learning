"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSectionSource } from "@/components/ui/SectionState";
import { worstFreshness } from "@/lib/section-state";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import type { OverviewReadState } from "@/lib/platform-api/types";

// The server and the first hydration render use UTC. The browser can
// resolve its own time zone once React switches to the client snapshot.
const subscribe = () => () => {};

type Tone = "neutral" | "ok" | "warn" | "danger" | "info";
const DOT: Record<Tone, string> = {
  neutral: "bg-slate-500", ok: "bg-emerald-500", warn: "bg-amber-500", danger: "bg-red-500", info: "bg-sky-500",
};

export interface StatItem {
  /** Stable key for the tile (`data-stat`), so a browser test selects it without its translated label. */
  id?: string;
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
 *
 * F12: the strip's source id defaults to `provenance.source`. A grid that
 * declares the same id shares its failure: if either read fails, every figure
 * renders Unavailable (never a number or 0). A failure on a different source
 * leaves the figures alone; the freshness chip always shows the page's worst
 * state. Without an id (and no provenance) the strip falls back to
 * page-level behaviour.
 */
export function StatStrip({
  items,
  provenance,
  sourceId,
  localTimestamps = false,
}: {
  items: StatItem[];
  provenance?: StatProvenance;
  /** Overrides `provenance.source` as the section-state key. */
  sourceId?: string;
  /** Opt in to dated, zone-labelled read and stale times in the browser. */
  localTimestamps?: boolean;
}) {
  const t = useTranslations("platformOverview");
  const locale = useLocale();
  const local = useSyncExternalStore(subscribe, () => localTimestamps, () => false);
  const formatter = local ? new Intl.DateTimeFormat(locale, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric",
    minute: "2-digit", second: "2-digit", timeZoneName: "short",
  }) : null;
  const timestamp = (raw: string) => {
    if (!formatter) return `${utcTime(raw)} ${t("utc")}`;
    const date = new Date(raw);
    return Number.isNaN(date.valueOf()) ? t("kpiUnavailable") : formatter.format(date);
  };
  const own = provenance ? freshnessOf(provenance.state) : null;
  const section = useSectionSource(
    sourceId ?? provenance?.source,
    own ? { kind: "summary", status: own === "unavailable" ? "failed" : "ready", freshness: own } : null,
  );
  const kpisAvailable = section?.kpisAvailable ?? true;
  const shown = own ? (worstFreshness([own, ...(section?.freshness ? [section.freshness] : [])]) ?? own) : null;
  return (
    <div className="mb-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((s) => {
          const value = kpisAvailable ? s.value : null;
          return (
            <div key={s.label} data-stat={s.id} className="rounded-md border border-plane-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2">
                <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${value == null ? "bg-slate-300" : DOT[s.tone ?? "neutral"]}`} />
                <span className="text-xs font-bold text-slate-600">{s.label}</span>
              </div>
              {value == null ? (
                <div
                  data-state-id="data.unavailable"
                  className="mt-2 font-heading text-sm font-semibold text-freshness-unavailable"
                  title={t("kpiUnavailableHint")}
                >
                  {t("kpiUnavailable")}
                </div>
              ) : (
                <div className="mt-1.5 font-heading text-xl font-semibold tabular-nums text-ink">{value}</div>
              )}
              {s.foot && value != null ? <div data-stat-foot className="mt-px text-xs font-semibold text-slate-600">{s.foot}</div> : null}
            </div>
          );
        })}
      </div>
      {provenance && shown ? (
        <div data-e2e="provenance" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
          <FreshnessBadge
            freshness={shown}
            asOf={provenance.sourceAsOf
              ? (localTimestamps ? timestamp(provenance.sourceAsOf) : utcTime(provenance.sourceAsOf))
              : undefined}
          />
          <SourceLine source={provenance.source} updated={t("readFromSource", { time: timestamp(provenance.readAt) })} />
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
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-extrabold text-slate-800"
        style={{ background: `${color}1A`, border: `1px solid ${color}55` }}
      >
        {mono}
      </span>
      <div className="min-w-0">
        <div className="truncate font-bold text-ink">{name}</div>
        {sub ? <div className="truncate text-xs text-slate-500">{sub}</div> : null}
      </div>
    </div>
  );
}

/** Read-only banner shown when the operator has `read` (not `manage`) on a console. */
export function ReadOnlyPill() {
  const t = useTranslations("platformB.common");
  return (
    <span className="inline-flex h-10 items-center gap-[7px] whitespace-nowrap rounded-pill border border-ws-border bg-ws-surface px-4 text-sm font-bold text-slate-600">
      {t("readOnly")}
    </span>
  );
}

/** Scoped-workspace banner shown to non-super roles. */
export function ScopedBanner({ roleLabel, color }: { roleLabel: string; color: string }) {
  const t = useTranslations("platformOverview");
  return (
    <div className="mb-[18px] flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-card px-4 py-[9px]" style={{ background: `${color}12`, border: `1px solid ${color}33` }}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className="text-sm font-bold text-slate-700">{t("scopedWorkspace", { role: roleLabel })}</span>
      <span className="text-xs font-semibold text-slate-600">{t("scopedPermissions")}</span>
    </div>
  );
}
