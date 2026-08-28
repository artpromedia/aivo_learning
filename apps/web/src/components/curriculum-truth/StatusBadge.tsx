"use client";

/**
 * <StatusBadge state={code} /> — the one badge for every syllabus-sync
 * state (Slice 0 shared experience contract). Non-color-only by
 * construction: tone glyph + translated label, never a bare tint. Labels
 * come from the `states.<code>` catalog keys; `detail` carries an optional
 * server-derived suffix (e.g. freshness "2h ago") the caller already
 * localized — this component never computes ages itself.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { stateGlyph, stateTone, type StateCode, type StateTone } from "./states";

const TONE_CLASSES: Record<StateTone, string> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  info: "bg-cyan-50 text-cyan-700 border-cyan-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-red-50 text-red-700 border-red-200",
  slate: "bg-slate-100 text-slate-600 border-slate-200",
};

export interface StatusBadgeProps {
  state: StateCode;
  /** Optional pre-localized suffix (freshness age, count) — server-derived. */
  detail?: string;
  size?: "sm" | "md";
  /** Set only when the badge announces a LIVE state change. */
  live?: boolean;
  className?: string;
}

export function StatusBadge({ state, detail, size = "md", live = false, className }: StatusBadgeProps) {
  const t = useTranslations("states.curriculum");
  return (
    <span
      role={live ? "status" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill border font-extrabold leading-none",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        TONE_CLASSES[stateTone(state)],
        className,
      )}
    >
      <span aria-hidden>{stateGlyph(state)}</span>
      {t(state)}
      {detail ? <span className="font-semibold opacity-80">· {detail}</span> : null}
    </span>
  );
}
