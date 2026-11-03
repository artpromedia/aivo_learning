"use client";

import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { stepperReducer } from "@aivo/lesson-shell";
import { controlStyle, registerTarget } from "./kitStyles";

export interface StepperProps {
  register: AgeBand;
  value: number;
  min: number;
  max: number;
  step?: number;
  label?: string;
  onChange: (value: number) => void;
}

export function Stepper({
  register,
  value,
  min,
  max,
  step = 1,
  label,
  onChange,
}: StepperProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  const model = { value, min, max, step };
  const change = (type: "increment" | "decrement") => {
    onChange(stepperReducer(model, { type }).value);
  };
  return (
    <div role="group" aria-label={label ?? t("stepper")} style={{ display: "flex", alignItems: "center", gap: "var(--register-" + register + "-gap)" }}>
      <button
        type="button"
        aria-label={t("previous")}
        data-register-target={register}
        style={{ ...controlStyle, minWidth: registerTarget(register), minHeight: registerTarget(register) }}
        disabled={value <= min}
        onClick={() => change("decrement")}
      >
        −
      </button>
      <output aria-live="polite">{value}</output>
      <button
        type="button"
        aria-label={t("next")}
        data-register-target={register}
        style={{ ...controlStyle, minWidth: registerTarget(register), minHeight: registerTarget(register) }}
        disabled={value >= max}
        onClick={() => change("increment")}
      >
        +
      </button>
    </div>
  );
}
