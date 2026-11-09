"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import {
  parseChemNotation,
  parseLocaleNumber,
  speakFormula,
} from "@aivo/lesson-shell/client";
import { DataTableChart } from "../../kit/DataTableChart";
import { LocaleNumberInput } from "../../kit/LocaleNumberInput";
import { ScanSlider } from "../../kit/ScanSlider";
import { SimControls } from "../../kit/SimControls";
import { Stepper } from "../../kit/Stepper";
import { WorkbenchFrame } from "../../kit/WorkbenchFrame";

export function ChemFormula({ formula }: { formula: string }) {
  const tokens = parseChemNotation(formula);
  return (
    <span dir="ltr" aria-label={speakFormula(tokens)} className="whitespace-nowrap">
      {tokens.map((token, index) => {
        if (token.type === "count") return <sub key={index}>{token.value}</sub>;
        if (token.type === "charge") {
          return (
            <sup key={index}>
              {`${token.magnitude === 1 ? "" : token.magnitude}${token.sign}`}
            </sup>
          );
        }
        if (token.type === "separator") {
          return <React.Fragment key={index}> + </React.Fragment>;
        }
        if (token.type === "element") {
          return <React.Fragment key={index}>{token.symbol}</React.Fragment>;
        }
        if ("value" in token) {
          return <React.Fragment key={index}>{String(token.value)}</React.Fragment>;
        }
        return null;
      })}
    </span>
  );
}

export function QuantityInput({
  label,
  unit,
  value,
  onChange,
  register,
}: {
  label: string;
  unit: string;
  value: number;
  onChange: (value: number) => void;
  register: AgeBand;
}) {
  const locale = useLocale();
  const t = useTranslations("learningPatterns.science");
  const [raw, setRaw] = React.useState(String(value));
  React.useEffect(() => setRaw(String(value)), [value]);
  return (
    <div className="grid gap-1">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <LocaleNumberInput
            register={register}
            value={raw}
            locale={locale}
            label={label}
            onChange={(next) => {
              setRaw(next);
              const parsed = parseLocaleNumber(next, locale);
              if (parsed.ok) onChange(parsed.value);
            }}
          />
        </div>
        <span dir="ltr" className="pb-3">
          {unit || t("unitless")}
        </span>
      </div>
    </div>
  );
}

export function ScienceStepper({
  label,
  value,
  onChange,
  register,
  min = 0,
  max = 999,
  step = 1,
  scan = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  register: AgeBand;
  min?: number;
  max?: number;
  step?: number;
  scan?: boolean;
}) {
  const locale = useLocale();
  return scan ? (
    <ScanSlider
      register={register}
      locale={locale}
      value={value}
      min={min}
      max={max}
      step={step}
      label={label}
      onChange={onChange}
    />
  ) : (
    <div className="grid gap-1">
      <span>{label}</span>
      <Stepper
        register={register}
        value={value}
        min={min}
        max={max}
        step={step}
        label={label}
        onChange={onChange}
      />
    </div>
  );
}

export function ScienceDescription({ children }: { children: React.ReactNode }) {
  return (
    <p
      data-testid="science-description"
      aria-live="polite"
      role="status"
      className="min-h-6 text-sm text-text-secondary"
    >
      {children}
    </p>
  );
}

export function ScienceFrame({
  title,
  prompt,
  description,
  register,
  children,
}: {
  title: string;
  prompt: string;
  description: string;
  register: AgeBand;
  children: React.ReactNode;
}) {
  return (
    <WorkbenchFrame register={register} title={title}>
      <div className="grid gap-3">
        <p>{prompt}</p>
        <ScienceDescription>{description}</ScienceDescription>
        {children}
      </div>
    </WorkbenchFrame>
  );
}

export function ModelNote() {
  const t = useTranslations("learningPatterns.science");
  return (
    <p className="rounded-md border border-border-default px-3 py-2 text-sm">
      {t("modelNote")}
    </p>
  );
}

export function ScienceCheck({
  disabled,
  onClick,
}: {
  disabled: boolean;
  onClick: () => void;
}) {
  const t = useTranslations("learningPatterns.science");
  return (
    <button
      type="button"
      className="min-h-11 rounded-md bg-action-primary px-4 text-action-primary-foreground"
      disabled={disabled}
      onClick={onClick}
    >
      {t("check")}
    </button>
  );
}

export function ScienceSimControls({
  register,
  totalSteps,
  reducedMotion,
  onStep,
  onReset,
}: {
  register: AgeBand;
  totalSteps: number;
  reducedMotion: boolean;
  onStep: () => void;
  onReset: () => void;
}) {
  return (
    <SimControls
      register={register}
      totalSteps={totalSteps}
      reducedMotion={reducedMotion}
      onStep={onStep}
      onPlay={onStep}
      onReset={onReset}
    />
  );
}

export { DataTableChart };
