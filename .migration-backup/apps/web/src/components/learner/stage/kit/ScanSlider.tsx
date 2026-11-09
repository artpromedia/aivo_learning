"use client";

import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { formatLocaleNumber } from "@aivo/lesson-shell/client";
import { registerTarget } from "./kitStyles";

export interface ScanSliderProps {
  register: AgeBand;
  value: number;
  min: number;
  max: number;
  step?: number;
  locale?: string;
  label?: string;
  onChange: (value: number) => void;
}

export function ScanSlider({
  register,
  value,
  min,
  max,
  step = 1,
  locale = "en",
  label,
  onChange,
}: ScanSliderProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  const description = `${t("value")}: ${formatLocaleNumber(value, locale)}`;
  return (
    <div>
      <label style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
        <span>{label ?? t("slider")}</span>
        <input
          type="range"
          aria-label={label ?? t("slider")}
          aria-valuetext={description}
          data-register-target={register}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
          style={{ width: "100%", minHeight: registerTarget(register), accentColor: "var(--brand-600)" }}
        />
      </label>
      <output aria-live="polite" role="status">
        {description}
      </output>
    </div>
  );
}
