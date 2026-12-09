"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { CountrySelect } from "./CountrySelect";
import { countryByCode } from "./countries";

/**
 * Phone entry (design contract §4): country picker + national-number input.
 * The CANONICAL value handed to `onChange` is always E.164 digits
 * ("+<dial><national>"); display grouping is render-only and never mutates
 * the canonical digits.
 */
export function PhoneField({
  country,
  onCountryChange,
  value,
  onChange,
  label,
  searchLabel,
  listLabel,
  error = false,
  disabled = false,
  id = "phone-input",
}: {
  /** ISO country code, e.g. "US". */
  country: string;
  onCountryChange: (code: string) => void;
  /** E.164 value, e.g. "+15551234567" (or "" while empty). */
  value: string;
  onChange: (e164: string) => void;
  /** Localized field label. */
  label: string;
  searchLabel: string;
  listLabel: string;
  error?: boolean;
  disabled?: boolean;
  id?: string;
}) {
  const dial = countryByCode(country).dial;

  // National digits = canonical minus the current dial prefix.
  const national = value.startsWith(`+${dial}`)
    ? value.slice(dial.length + 1)
    : value.replace(/\D/g, "");

  const display = formatNational(national, country);

  const handleNational = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 14);
    onChange(digits.length > 0 ? `+${dial}${digits}` : "");
  };

  const handleCountry = (code: string) => {
    onCountryChange(code);
    const nextDial = countryByCode(code).dial;
    onChange(national.length > 0 ? `+${nextDial}${national}` : "");
  };

  return (
    <div className="flex items-stretch gap-2">
      <CountrySelect
        value={country}
        onChange={handleCountry}
        searchLabel={searchLabel}
        listLabel={listLabel}
      />
      <div
        className={cn(
          "aivo-access-field flex min-h-[48px] min-w-0 flex-1 items-center rounded-input border-[1.5px] px-3.5 transition-shadow",
          error
            ? "border-error bg-error/5 focus-within:ring-4 focus-within:ring-error/15"
            : "border-default bg-card focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15",
        )}
      >
        <input
          id={id}
          type="tel"
          dir="ltr"
          autoComplete="tel-national"
          inputMode="tel"
          value={display}
          onChange={(e) => handleNational(e.target.value)}
          disabled={disabled}
          aria-label={label}
          aria-invalid={error || undefined}
          className="w-full min-w-0 border-none bg-transparent text-base text-ink outline-none placeholder:text-muted"
        />
      </div>
    </div>
  );
}

/** Render-only grouping; the canonical digits are never touched. */
function formatNational(digits: string, country: string): string {
  if (digits.length === 0) return "";
  if ((country === "US" || country === "CA") && digits.length > 3) {
    const area = digits.slice(0, 3);
    const mid = digits.slice(3, 6);
    const rest = digits.slice(6, 10);
    return [`(${area})`, mid, rest].filter(Boolean).join(" ").trim();
  }
  return digits.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
}
