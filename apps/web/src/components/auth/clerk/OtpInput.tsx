"use client";

import * as React from "react";

/** One visible input preserves autofill, selection and paste in either direction. */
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
  const handleChange = (raw: string) => {
    const digits = raw.normalize("NFKC")
      .replace(/[٠-٩۰-۹०-९]/g, (digit) => String(digit.charCodeAt(0) -
        (digit >= "०" ? 2406 : digit >= "۰" ? 1776 : 1632)))
      .replace(/\D/g, "")
      .slice(0, length);
    onChange(digits);
    if (digits.length === length && digits !== value) onComplete?.(digits);
  };

  return (
    <div className="aivo-access-code">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        data-testid={testId}
        dir="ltr"
        type="text"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        disabled={disabled}
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={label}
        aria-invalid={error || undefined}
      />
    </div>
  );
}
