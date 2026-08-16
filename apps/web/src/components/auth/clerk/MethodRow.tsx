"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

export type MethodBadgeTone = "verified" | "primary" | "warn";

const badgeStyles: Record<MethodBadgeTone, string> = {
  verified: "border-teal-200 bg-teal-50 text-teal-700",
  primary: "border-violet-200 bg-violet-50 text-primary",
  warn: "border-amber-200 bg-amber-50 text-amber-800",
};

export interface MethodAction {
  key: string;
  label: string;
  onPress: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
  /** Localized reason announced for a disabled action (e.g. last-method guard). */
  disabledReason?: string;
}

/**
 * Security-center row (design contract §4): method icon, name, masked value,
 * status badges, right-aligned actions. All strings arrive pre-translated.
 */
export function MethodRow({
  icon,
  name,
  value,
  valueLabel,
  badges = [],
  actions = [],
}: {
  icon: React.ReactNode;
  name: string;
  /** Masked display value (never the raw identifier). */
  value?: string;
  /** SR-friendly reading of the masked value, e.g. "email ending in @gmail.com". */
  valueLabel?: string;
  badges?: Array<{ tone: MethodBadgeTone; label: string }>;
  actions?: MethodAction[];
}) {
  return (
    <div className="flex min-h-[72px] flex-wrap items-center gap-x-3.5 gap-y-2 rounded-input border border-default bg-card px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-input bg-primary/10 text-primary" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-heading text-[15px] font-bold text-ink">{name}</span>
          {badges.map((b) => (
            <span
              key={b.label}
              className={cn(
                "rounded-pill border px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide",
                badgeStyles[b.tone],
              )}
            >
              {b.label}
            </span>
          ))}
        </div>
        {value && (
          <span className="mt-0.5 block truncate text-sm text-muted" aria-label={valueLabel}>
            {value}
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={a.onPress}
            disabled={a.disabled}
            title={a.disabled ? a.disabledReason : undefined}
            aria-disabled={a.disabled || undefined}
            className={cn(
              "min-h-[44px] rounded-input px-3 text-sm font-extrabold",
              a.tone === "danger" ? "text-red-600 hover:bg-red-50" : "text-primary hover:bg-primary/5",
              a.disabled && "cursor-not-allowed opacity-50 hover:bg-transparent",
            )}
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
