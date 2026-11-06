"use client";

import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import { registerTarget } from "./kitStyles";

export interface LocaleNumberInputProps {
  register: AgeBand;
  value: string;
  locale: string;
  label?: string;
  onChange: (value: string) => void;
}

export function LocaleNumberInput({
  register,
  value,
  locale,
  label,
  onChange,
}: LocaleNumberInputProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  const parsed = value.trim() ? parseLocaleNumber(value, locale) : null;
  const invalid = parsed !== null && !parsed.ok;
  return (
    <label style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
      <span>{label ?? t("value")}</span>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        aria-label={label ?? t("value")}
        aria-invalid={invalid}
        aria-describedby={invalid ? "workbench-number-error" : undefined}
        data-register-target={register}
        onChange={(event) => onChange(event.currentTarget.value)}
        style={{
          boxSizing: "border-box",
          minHeight: registerTarget(register),
          minWidth: registerTarget(register),
          width: "100%",
          paddingInline: "var(--space-3)",
          color: "var(--ink)",
          backgroundColor: "var(--card)",
          border: "1px solid var(--border-default)",
          borderRadius: "var(--radius-row)",
          fontSize: `var(--register-${register}-type-body)`,
        }}
      />
      {invalid && (
        <span id="workbench-number-error" role="status" aria-live="polite">
          {t("invalidNumber")}
        </span>
      )}
    </label>
  );
}
