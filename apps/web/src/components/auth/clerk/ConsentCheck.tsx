"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Consent checkbox (design contract §4): 22px box, purple accent, label is
 * the children (translated rich text). A real <input type="checkbox"> keeps
 * native semantics; the drawn box is presentation.
 */
export function ConsentCheck({
  checked,
  onChange,
  children,
  error = false,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: React.ReactNode;
  error?: boolean;
  id?: string;
}) {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  return (
    <label
      htmlFor={inputId}
      className={cn(
        "flex min-h-[48px] cursor-pointer items-start gap-3 rounded-input border p-3 text-start",
        "focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus",
        error ? "border-error" : checked ? "border-primary bg-primary/5" : "border-default bg-card",
      )}
    >
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          id={inputId}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error || undefined}
          className="peer size-[22px] cursor-pointer appearance-none rounded-md border-[1.5px] border-[color:var(--access-control)] bg-card checked:border-primary checked:bg-primary"
        />
        <Check
          className="pointer-events-none absolute left-1/2 top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 peer-checked:opacity-100"
          aria-hidden
        />
      </span>
      <span
        className={cn(
          "min-w-0 break-words text-base leading-snug",
          error ? "font-bold text-red-700" : "text-ink",
        )}
      >
        {children}
      </span>
    </label>
  );
}
