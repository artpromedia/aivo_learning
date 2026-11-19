"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { domainLevelForMode, domainSurfaceVariant, type DomainSurfaceVariant } from "@aivo/lesson-shell/client";
import { registerFallbackForContentBand } from "@aivo/learner-ui/presentation";
import type { DomainTaskCtx } from "./index";
import type { ReadAloudScope } from "@/lib/lesson-shell/read-aloud";
import { WorkbenchFrame } from "../../stage/kit/WorkbenchFrame";
import { controlStyle, registerSurface, targetStyle } from "../../stage/kit/kitStyles";

export function useDomainVariant(ctx: DomainTaskCtx): DomainSurfaceVariant {
  return domainSurfaceVariant(
    ctx.step.domainTask?.schema ?? "",
    ctx.register ?? registerFallbackForContentBand("k5"),
    domainLevelForMode(ctx.presentationMode ?? "safe_unknown"),
    { safeUnknown: !ctx.presentationMode || ctx.presentationMode === "safe_unknown" },
  );
}

export function DomainFrame({
  variant,
  title,
  prompt,
  shortPrompt,
  testId,
  titleTestId,
  dataTrack,
  children,
}: {
  variant: DomainSurfaceVariant;
  title: string;
  prompt?: string;
  shortPrompt?: string;
  testId: string;
  titleTestId?: string;
  dataTrack?: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("learningPatterns.domain");
  const shownPrompt = variant.promptLength === "short" ? shortPrompt ?? prompt : prompt;
  return (
    <div
      data-testid={testId}
      data-domain-frame={testId}
      data-register={variant.register}
      data-level={variant.level}
      data-track={dataTrack}
      style={{
        ...registerSurface(variant.register),
        border: 0,
        padding: 0,
        background: "transparent",
      }}
    >
      <style>{`
        [data-domain-frame="${testId}"] button,
        [data-domain-frame="${testId}"] input,
        [data-domain-frame="${testId}"] textarea,
          [data-domain-frame="${testId}"] select {
            min-height: var(--register-${variant.register}-target);
            font-size: var(--register-${variant.register}-type-body);
            color: var(--ink);
            background: var(--card);
            border: 1px solid var(--border-default);
            border-radius: var(--radius-row);
          }
          [data-domain-frame="${testId}"] .domain-card {
            color: var(--ink);
            background: var(--card);
            border: 1px solid var(--border-default);
            border-radius: var(--radius-card);
          }
          [data-domain-frame="${testId}"] .domain-chip {
            color: var(--ink);
            background: var(--card);
            border-color: var(--border-default);
          }
          [data-domain-frame="${testId}"] .domain-chip-selected {
            color: var(--ink);
            background: var(--brand-wash);
            border-color: var(--brand-600);
          }
      `}</style>
      <WorkbenchFrame register={variant.register} title={title} titleTestId={titleTestId}>
        {shownPrompt ? (
          <p data-testid="domain-prompt" style={{ margin: 0, fontSize: `var(--register-${variant.register}-type-prompt)` }}>
            {shownPrompt}
          </p>
        ) : null}
        {children}
        {variant.partnerNote ? <PartnerNote /> : null}
      </WorkbenchFrame>
    </div>
  );
}

export function PartnerNote() {
  const t = useTranslations("learningPatterns.domain");
  return <p role="note" data-testid="domain-partner-note">{t("partnerNote")}</p>;
}

export function ScanControls({
  labels,
  onSelect,
  testId,
  register,
}: {
  labels: string[];
  onSelect: (i: number) => void;
  testId?: string;
  register?: AgeBand;
}) {
  const t = useTranslations("learningPatterns.domain");
  const [index, setIndex] = React.useState(0);
  const activeIndex = labels.length ? index % labels.length : 0;
  const style = register ? targetStyle(register) : undefined;
  const gap = register ? `var(--register-${register}-gap, 0.5rem)` : "0.5rem";
  return (
    <div role="group" aria-label={t("singleSwitch")} data-testid={testId} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap }}>
      <button
        type="button"
        data-testid={testId ? `${testId}-next` : undefined}
        style={{ ...style, ...controlStyle, minWidth: "max-content" }}
        disabled={!labels.length}
        onClick={() => setIndex((current) => (current + 1) % Math.max(labels.length, 1))}
      >
        {t("nextChoice")}
      </button>
      <button
        type="button"
        data-testid={testId ? `${testId}-select` : undefined}
        style={{ ...style, ...controlStyle, minWidth: "max-content" }}
        disabled={!labels.length}
        onClick={() => onSelect(activeIndex)}
      >
        {t("selectChoice")}
      </button>
      <p aria-live="polite" role="status" data-testid={testId ? `${testId}-status` : undefined}>
        {labels.length ? t("choicePosition", { n: activeIndex + 1, total: labels.length, label: labels[activeIndex] }) : ""}
      </p>
    </div>
  );
}

export function ChoiceTiles({
  variant,
  legend,
  visuallyHiddenLegend = false,
  options,
  value,
  multiple = false,
  onChange,
  testIdPrefix,
  onHear,
  onActivate,
}: {
  variant: DomainSurfaceVariant;
  legend: string;
  visuallyHiddenLegend?: boolean;
  options: { value: string; label: string }[];
  value: string | string[];
  multiple?: boolean;
  onChange: (value: string | string[]) => void;
  testIdPrefix?: string;
  onHear?: (label: string) => void;
  onActivate?: (label: string) => void;
}) {
  const t = useTranslations("learningPatterns.domain");
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const choose = (option: { value: string; label: string }) => {
    onActivate?.(option.label);
    if (multiple) {
      const next = selected.includes(option.value)
        ? selected.filter((item) => item !== option.value)
        : [...selected, option.value];
      onChange(next);
    } else {
      onChange(option.value);
    }
  };
  const keyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowDown" && event.key !== "ArrowLeft" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    const next = (index + direction + options.length) % options.length;
    const nextRadio = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next];
    nextRadio?.focus();
    if (!multiple && options[next]) choose(options[next]);
  };
  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
      <legend
        style={{
          fontSize: `var(--register-${variant.register}-type-label)`,
          ...(visuallyHiddenLegend
            ? {
                position: "absolute",
                width: 1,
                height: 1,
                padding: 0,
                margin: -1,
                overflow: "hidden",
                clip: "rect(0, 0, 0, 0)",
                whiteSpace: "nowrap",
                border: 0,
              }
            : {}),
        }}
      >
        {legend}
      </legend>
      <div
        role={multiple ? "group" : "radiogroup"}
        aria-label={legend}
        style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${variant.register}-gap)` }}
      >
        {options.map((option, index) => {
          const isSelected = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              role={multiple ? undefined : "radio"}
              aria-checked={multiple ? undefined : isSelected}
              aria-pressed={multiple ? isSelected : undefined}
              tabIndex={multiple ? undefined : isSelected || (!selected.length && index === 0) ? 0 : -1}
              data-testid={testIdPrefix ? `${testIdPrefix}-${index}` : undefined}
              data-register-target={variant.register}
              onKeyDown={(event) => keyDown(event, index)}
              onClick={() => choose(option)}
              style={{
                ...targetStyle(variant.register),
                ...controlStyle,
                backgroundColor: isSelected ? "var(--brand-wash)" : "var(--card)",
                borderColor: isSelected ? "var(--brand-600)" : "var(--border-default)",
                minWidth: "max( var(--register-" + variant.register + "-target), 9rem)",
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {variant.singleSwitch ? (
        <ScanControls
          register={variant.register}
          labels={options.map((option) => option.label)}
          testId={testIdPrefix ? `${testIdPrefix}-scan` : undefined}
          onSelect={(index) => {
            const option = options[index];
            if (option) choose(option);
          }}
        />
      ) : null}
      {onHear ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${variant.register}-gap)` }}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              data-register-target={variant.register}
              style={{ ...targetStyle(variant.register), ...controlStyle }}
              onClick={() => onHear(option.label)}
            >
              {t("hearChoice", { label: option.label })}
            </button>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}

export function ChunkPager({
  variant,
  count,
  renderPart,
  partLabel,
}: {
  variant: DomainSurfaceVariant;
  count: number;
  renderPart: (i: number) => React.ReactNode;
  partLabel?: (i: number) => string;
}) {
  const t = useTranslations("learningPatterns.domain");
  const [current, setCurrent] = React.useState(0);
  if (!variant.chunked) {
    return <>{Array.from({ length: count }, (_, index) => renderPart(index))}</>;
  }
  if (!count) return null;
  return (
    <section data-testid="domain-chunk" data-domain-chunk={current} style={{ display: "grid", gap: `var(--register-${variant.register}-gap)` }}>
      <p aria-live="polite" role="status">
        {t("partPosition", { n: current + 1, total: count, label: partLabel?.(current) ?? "" })}
      </p>
      {renderPart(current)}
      <div style={{ display: "flex", gap: `var(--register-${variant.register}-gap)` }}>
        <button
          type="button"
          data-testid="domain-chunk-back"
          disabled={current === 0}
          style={{ ...targetStyle(variant.register), ...controlStyle }}
          onClick={() => setCurrent((value) => Math.max(0, value - 1))}
        >
          {t("back")}
        </button>
        <button
          type="button"
          data-testid="domain-chunk-next"
          disabled={current >= count - 1}
          style={{ ...targetStyle(variant.register), ...controlStyle }}
          onClick={() => setCurrent((value) => Math.min(count - 1, value + 1))}
        >
          {t("next")}
        </button>
      </div>
    </section>
  );
}

export function HearButton({
  readAloud,
  scope = "stimulus",
  text,
  label,
  register,
  testId,
}: {
  readAloud?: DomainTaskCtx["readAloud"];
  scope?: ReadAloudScope;
  text: string;
  label: string;
  register: AgeBand;
  testId?: string;
}) {
  if (!readAloud || !text.trim()) return null;
  return (
    <button
      type="button"
      data-testid={testId}
      data-register-target={register}
      style={{ ...targetStyle(register), ...controlStyle }}
      onClick={() => readAloud(text, { scope })}
    >
      {label}
    </button>
  );
}

export function TypeInstead({
  defaultShown,
  register,
  children,
}: {
  defaultShown: boolean;
  register: AgeBand;
  children: React.ReactNode;
}) {
  const t = useTranslations("learningPatterns.domain");
  const [shown, setShown] = React.useState(defaultShown);
  return (
    <div style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
      <button
        type="button"
        aria-expanded={shown}
        data-testid="domain-type-instead"
        data-register-target={register}
        style={{ ...targetStyle(register), ...controlStyle }}
        onClick={() => setShown((open) => !open)}
      >
        {t(shown ? "hideTyping" : "typeInstead")}
      </button>
      {shown ? children : null}
    </div>
  );
}

export function DomainTextField({
  register,
  label,
  value,
  onChange,
  testId,
  type = "text",
  disabled = false,
}: {
  register: AgeBand;
  label: string;
  value: string;
  onChange: (value: string) => void;
  testId?: string;
  type?: "text" | "number";
  disabled?: boolean;
}) {
  // A number field is a text input (FE-T1: locale digits and decimal commas),
  // and its callers echo back the PARSED value. While the learner types, show
  // their own text so "2.", "-" or "2," are not replaced mid-entry; once they
  // leave the field, show the stored value.
  const [draft, setDraft] = React.useState<string | null>(null);
  const isNumber = type === "number";
  return (
    <label style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
      <span style={{ fontSize: `var(--register-${register}-type-label)` }}>{label}</span>
      <input
        type="text"
        inputMode={isNumber ? "decimal" : undefined}
        data-testid={testId}
        disabled={disabled}
        aria-label={label}
        value={isNumber && draft !== null && !disabled ? draft : value}
        onFocus={isNumber ? () => setDraft(value) : undefined}
        onBlur={isNumber ? () => setDraft(null) : undefined}
        onChange={(event) => {
          const raw = event.currentTarget.value;
          if (isNumber) setDraft(raw);
          onChange(raw);
        }}
        data-register-target={register}
        style={{
          ...targetStyle(register),
          width: "100%",
          paddingInline: "var(--space-3)",
          color: "var(--ink)",
          backgroundColor: "var(--card)",
          border: "1px solid var(--border-default)",
          borderRadius: "var(--radius-row)",
        }}
      />
    </label>
  );
}

export function DomainTextArea({
  register,
  label,
  value,
  onChange,
  testId,
  minRows = 3,
}: {
  register: AgeBand;
  label: string;
  value: string;
  onChange: (value: string) => void;
  testId?: string;
  minRows?: number;
}) {
  return (
    <label style={{ display: "grid", gap: `var(--register-${register}-gap)` }}>
      <span style={{ fontSize: `var(--register-${register}-type-label)` }}>{label}</span>
      <textarea
        data-testid={testId}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        data-register-target={register}
        style={{
          ...targetStyle(register),
          width: "100%",
          minHeight: `calc(var(--register-${register}-target) * ${minRows})`,
          padding: "var(--space-3)",
          color: "var(--ink)",
          backgroundColor: "var(--card)",
          border: "1px solid var(--border-default)",
          borderRadius: "var(--radius-row)",
          resize: "vertical",
        }}
      />
    </label>
  );
}
