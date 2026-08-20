"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * One-time-code input (design contract §4 + §6).
 *
 * Single-input model: ONE real <input> (autocomplete="one-time-code",
 * inputmode="numeric") stretched invisibly across six aria-hidden visual
 * cells — never six tab stops. Paste and OS/keyboard code autofill land in
 * the one input; the cells are pure presentation.
 */
export function OtpInput({
  length = 6,
  value,
  onChange,
  onComplete,
  disabled = false,
  error = false,
  label,
  id = "otp-input",
  "data-testid": testId,
}: {
  length?: number;
  value: string;
  onChange: (next: string) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  error?: boolean;
  /** Localized accessible label, e.g. "6-digit adult verification code". */
  label: string;
  id?: string;
  /** Stable E2E id (spec/11) on the ONE real input. */
  "data-testid"?: string;
}) {
  const [focused, setFocused] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, length);
    onChange(digits);
    if (digits.length === length && digits !== value) onComplete?.(digits);
  };

  const activeIndex = Math.min(value.length, length - 1);

  return (
    // No click handler needed: the real input stretches over the whole cell
    // row (absolute inset-0 z-10), so pointer, keyboard, and screen-reader
    // interaction all land on the one genuine form control.
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        data-testid={testId}
        type="text"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        disabled={disabled}
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={length}
        aria-label={label}
        aria-invalid={error || undefined}
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
      />
      <div className="flex justify-center gap-2.5" aria-hidden>
        {Array.from({ length }, (_, i) => {
          const char = value[i] ?? "";
          const isActive = focused && !disabled && i === activeIndex && value.length < length;
          return (
            <div
              key={i}
              className={cn(
                "grid h-14 w-11 place-items-center rounded-input border-[1.5px] bg-card font-heading text-xl font-bold text-ink transition-colors sm:w-12",
                error
                  ? "border-error bg-error/5"
                  : isActive
                    ? "border-primary ring-4 ring-primary/15"
                    : "border-default",
                disabled && "opacity-60",
              )}
            >
              {char}
            </div>
          );
        })}
      </div>
    </div>
  );
}
