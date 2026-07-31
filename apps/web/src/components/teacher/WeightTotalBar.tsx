"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/**
 * Live category-weight summary (design board 1c, AC-07), driven by the
 * SERVER grade policy — never a client assumption:
 *
 *   • `relative` (the live engine: weights normalised at compute time):
 *     per-row effective shares are rendered by the rows via
 *     `effectiveShares`; this bar states the rule and the current weight
 *     total. Nothing blocks.
 *   • `percent_100` (future tenant policy, implemented and branch-tested):
 *     progress bar + "Live total: N%" + a named delta while Σ≠100 — the
 *     PANEL blocks Save on that condition (aria-describedby points here).
 *
 * A drafted (uncommitted) weight participates via `draft` so the total is
 * live while a row edits. Hidden until at least one category exists.
 */
export interface WeightRow {
  id: string;
  weight: number;
}

export interface WeightDraft {
  /** Category id being edited, or null for the add-form draft row. */
  id: string | null;
  /** Drafted weight — null/invalid input contributes nothing. */
  weight: number | null;
}

/** Total weight counting a drafted value in place of its row's committed one. */
export function weightTotal(rows: WeightRow[], draft?: WeightDraft | null): number {
  let total = 0;
  for (const r of rows) {
    const drafted = draft && draft.id === r.id;
    const w = drafted ? draft.weight : r.weight;
    if (typeof w === "number" && Number.isFinite(w) && w > 0) total += w;
  }
  if (draft && draft.id === null && typeof draft.weight === "number" && Number.isFinite(draft.weight) && draft.weight > 0) {
    total += draft.weight;
  }
  return total;
}

/** Per-row effective share (%) under the relative policy: weight ÷ Σ × 100. */
export function effectiveShares(rows: WeightRow[], draft?: WeightDraft | null): Map<string, number> {
  const total = weightTotal(rows, draft);
  const out = new Map<string, number>();
  for (const r of rows) {
    const drafted = draft && draft.id === r.id;
    const w = drafted ? draft.weight : r.weight;
    const valid = typeof w === "number" && Number.isFinite(w) && w > 0;
    out.set(r.id, total > 0 && valid ? Math.round(((w as number) / total) * 100) : 0);
  }
  return out;
}

/** percent_100 only: Save is blocked while the (draft-inclusive) total ≠ 100. */
export function percentBlocked(weightMode: "relative" | "percent_100", rows: WeightRow[], draft?: WeightDraft | null): boolean {
  if (weightMode !== "percent_100") return false;
  return weightTotal(rows, draft) !== 100;
}

export interface WeightTotalBarProps {
  weightMode: "relative" | "percent_100";
  rows: WeightRow[];
  draft?: WeightDraft | null;
  /** id target for row Save buttons' aria-describedby in the blocking case. */
  id?: string;
  className?: string;
}

export function WeightTotalBar({ weightMode, rows, draft, id, className }: WeightTotalBarProps) {
  const t = useTranslations("teacher.assignments");
  if (rows.length === 0) return null;
  const total = weightTotal(rows, draft);

  if (weightMode === "relative") {
    return (
      <div
        id={id}
        aria-live="polite"
        data-testid="weight-total-bar"
        className={cn("rounded-[11px] border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-[12.5px] text-emerald-800", className)}
      >
        {t("weightBar.relativeNote", { total })}
      </div>
    );
  }

  const ok = total === 100;
  const delta = Math.abs(100 - total);
  return (
    <div
      id={id}
      aria-live="polite"
      data-testid="weight-total-bar"
      className={cn(
        "rounded-[11px] border px-3.5 py-2.5 text-[12.5px]",
        ok ? "border-emerald-200 bg-emerald-50/60 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 font-extrabold">
        <span>{t("weightBar.liveTotal", { total })}</span>
        {ok && <span>{t("weightBar.ok")}</span>}
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-pill bg-white/70" aria-hidden>
        <div
          className={cn("h-full rounded-pill transition-all motion-reduce:transition-none", ok ? "bg-emerald-500" : "bg-amber-500")}
          style={{ width: `${Math.max(0, Math.min(100, total))}%` }}
        />
      </div>
      {!ok && (
        <p className="mt-1 font-bold">
          {total < 100 ? t("weightBar.addDelta", { delta }) : t("weightBar.removeDelta", { delta })}
        </p>
      )}
    </div>
  );
}
