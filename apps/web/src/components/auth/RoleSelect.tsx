"use client";

import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Label } from "@/components/primitives/Input";

export interface RoleOption<T extends string> {
  id: T;
  icon: LucideIcon;
  /** Already-translated label. */
  label: string;
  /** Already-translated supporting line (rendered in the "radio" variant). */
  sub?: string;
}

interface RoleSelectProps<T extends string> {
  /** Translated section label (e.g. "I am a…"). */
  label: string;
  options: RoleOption<T>[];
  value: T;
  onChange: (id: T) => void;
  /**
   * When set, also emit a hidden `<input name=...>` carrying the current value
   * so the picker works inside a server-action `<form action={...}>` (sign-in),
   * not only controlled JSON-posting forms (sign-up).
   */
  name?: string;
  /**
   * Visual density. "radio" = radio-dot + icon + label/sub (sign-up); "tile" =
   * compact gradient icon-chip + label (sign-in). Both render an accessible
   * single-select radiogroup.
   */
  variant?: "radio" | "tile";
}

/**
 * Shared onboarding role picker. Previously this markup was inlined ad-hoc in
 * SignupForm and SigninForm; this is the single dedicated component the
 * onboarding role-claim flow renders so the choice (and its a11y semantics)
 * stay consistent across surfaces.
 */
export function RoleSelect<T extends string>({
  label,
  options,
  value,
  onChange,
  name,
  variant = "radio",
}: RoleSelectProps<T>) {
  return (
    <div>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <Label>{label}</Label>
      <div
        role="radiogroup"
        aria-label={label}
        className={cn(
          "mb-5 grid gap-2.5",
          variant === "tile" ? "grid-cols-2" : "sm:grid-cols-2",
        )}
      >
        {options.map(({ id, icon: Icon, label: optLabel, sub }) => {
          const on = value === id;
          if (variant === "tile") {
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(id)}
                className={cn(
                  "flex items-center gap-2.5 rounded-[13px] border-[1.5px] px-3 py-2.5 text-left text-sm font-extrabold transition-all",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  on
                    ? "border-primary bg-gradient-primary text-white"
                    : "border-default bg-card text-slate-700 hover:border-primary-light",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-lg",
                    on ? "bg-white/20 text-white" : "bg-primary/10 text-primary",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                {optLabel}
              </button>
            );
          }
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(id)}
              className={cn(
                "flex items-center gap-3.5 rounded-input border-2 px-4 py-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                on ? "border-primary bg-primary/5" : "border-default bg-card hover:border-primary-light",
              )}
            >
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full border-2",
                  on ? "border-primary" : "border-slate-300",
                )}
              >
                {on && <span className="size-2.5 rounded-full bg-primary" />}
              </span>
              <Icon className={cn("size-6", on ? "text-primary" : "text-slate-500")} aria-hidden />
              <span className="min-w-0">
                <span className="block text-[15px] font-extrabold text-ink">{optLabel}</span>
                {sub ? <span className="block text-[12.5px] text-muted">{sub}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
