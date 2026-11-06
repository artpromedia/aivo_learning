"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { SceneBandActivity } from "@aivo/content-pack/client";
import { controlStyle, registerTarget, registerSurface, targetStyle } from "../kit/kitStyles";

export type P4Activity = Exclude<
  SceneBandActivity,
  { kind: "fracline" | "angle" | "balance" | "coordplot" | "evidence" | "funcgraph" }
>;
export type P4Derived = Record<string, number>;
export type P4Translate = (
  key: string,
  values?: Record<string, string | number | boolean>,
) => string;

export interface P4ModelContext {
  config: Record<string, unknown>;
  values: P4Derived | null;
  setField: (field: string, value: unknown) => void;
  reset: () => void;
  register: AgeBand;
  locked: boolean;
  translate: P4Translate;
  reducedMotion: boolean;
  resetVersion: number;
  rtl: boolean;
}

export type P4ModelProps<Activity extends P4Activity> = P4ModelContext & {
  activity: Activity;
};

export function configRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

export function modelPanelStyle(register: AgeBand): React.CSSProperties {
  return {
    ...registerSurface(register),
    minWidth: 0,
  };
}

export function controlStyleFor(register: AgeBand): React.CSSProperties {
  return {
    ...controlStyle,
    ...targetStyle(register),
    paddingInline: "var(--space-3)",
    color: "var(--ink)",
    fontSize: `var(--register-${register}-type-body)`,
  };
}

export function P4Panel({
  register,
  label,
  children,
}: {
  register: AgeBand;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={label} style={modelPanelStyle(register)}>
      {children}
    </section>
  );
}

export interface P4Choice {
  value: string | number;
  label: string;
  glyph?: string;
}

export function p4PartLabel(part: { id: string; hint?: string }): string {
  return part.hint?.trim() || part.id.replace(/[-_]+/g, " ");
}

export function p4PictureGlyph(label: string, index: number): string {
  const option = label.toLocaleLowerCase();
  if (/sun|solar/.test(option)) return "☼";
  if (/shade|shadow|dark/.test(option)) return "◒";
  if (/moon|phase/.test(option)) return "◐";
  if (/root/.test(option)) return "↘";
  if (/stem|trunk/.test(option)) return "│";
  if (/leaf|leaves/.test(option)) return "◇";
  if (/nucleus/.test(option)) return "●";
  if (/membrane|cell wall/.test(option)) return "◯";
  if (/chloroplast/.test(option)) return "◉";
  if (/cytoplasm/.test(option)) return "◎";
  if (/water|liquid|stream|rain/.test(option)) return "≈";
  if (/ice|solid|rock|stone/.test(option)) return "▦";
  if (/gas|vapor|air/.test(option)) return "⋯";
  if (/magnet/.test(option)) return "∩";
  if (/battery/.test(option)) return "⊞";
  if (/bulb|light/.test(option)) return "⊗";
  if (/switch/.test(option)) return "↗";
  if (/wire/.test(option)) return "─";
  if (/gap|open/.test(option)) return "⋯";
  if (/wood|bridge|truss|beam/.test(option)) return "▥";
  if (/metal|steel/.test(option)) return "▤";
  if (/triangle|triangular|shape/.test(option)) return "△";
  if (/circle|round|wheel/.test(option)) return "○";
  if (/fast|increase|more|strong/.test(option)) return "⇢";
  if (/slow|decrease|less|soft/.test(option)) return "⇠";
  if (/dominant|allele|trait/.test(option)) return option.slice(0, 1).toLocaleUpperCase();
  if (/^[a-z]{1,4}$/i.test(label.trim())) return label.trim().toLocaleUpperCase();
  return ["△", "□", "○", "◇"][index % 4] ?? "◇";
}

export function P4Select({
  id,
  label,
  value,
  choices,
  register,
  locked,
  onChange,
}: {
  id: string;
  label: string;
  value: string | number;
  choices: readonly P4Choice[];
  register: AgeBand;
  locked: boolean;
  onChange: (value: string) => void;
}) {
  const generatedId = React.useId();
  const controlId = `${id}-${generatedId}`;
  return (
    register === "prek2" ? (
      <div role="group" aria-label={label} style={{ display: "grid", gap: "var(--space-2)", minWidth: 0 }}>
        <span>{label}</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(var(--register-prek2-target), 1fr))", gap: "var(--register-prek2-gap)" }}>
          {choices.map((choice, index) => (
            <P4Button
              key={String(choice.value)}
              register={register}
              disabled={locked}
              pressed={String(choice.value) === String(value)}
              ariaLabel={`${label}: ${choice.label}`}
              style={{ display: "grid", justifyItems: "center", alignContent: "center", gap: "var(--space-1)" }}
              onClick={() => onChange(String(choice.value))}
            >
              <span aria-hidden="true" style={{ fontSize: `var(--register-${register}-type-heading)` }}>{choice.glyph ?? p4PictureGlyph(choice.label, index)}</span>
              <span>{choice.label}</span>
            </P4Button>
          ))}
        </div>
      </div>
    ) : (
      <label htmlFor={controlId} style={{ display: "grid", gap: "var(--space-2)", minWidth: 0 }}>
        <span>{label}</span>
        <select
          id={controlId}
          data-register-target={register}
          value={String(value)}
          disabled={locked}
          onChange={(event) => onChange(event.currentTarget.value)}
          style={{
            boxSizing: "border-box",
            width: "100%",
            minWidth: registerTarget(register),
            minHeight: registerTarget(register),
            paddingInline: "var(--space-3)",
            color: "var(--ink)",
            backgroundColor: "var(--card)",
            border: "1px solid var(--border-default)",
            borderRadius: "var(--radius-row)",
            fontSize: `var(--register-${register}-type-body)`,
          }}
        >
          {choices.map((choice) => (
            <option key={String(choice.value)} value={String(choice.value)}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
    )
  );
}

export function P4Button({
  register,
  children,
  disabled = false,
  pressed,
  onClick,
  ariaLabel,
  style,
}: {
  register: AgeBand;
  children: React.ReactNode;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
  ariaLabel?: string;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      data-register-target={register}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      style={{
        ...controlStyleFor(register),
        ...style,
        backgroundColor: pressed ? "var(--brand-wash)" : "var(--card)",
        borderColor: pressed ? "var(--brand-600)" : "var(--border-default)",
        cursor: disabled ? "not-allowed" : "pointer",
      }}
    >
      {children}
    </button>
  );
}

export function P4SequenceStepper({
  register,
  values,
  value,
  label,
  locked,
  onChange,
}: {
  register: AgeBand;
  values: readonly number[];
  value: number;
  label: string;
  locked: boolean;
  onChange: (value: number) => void;
}) {
  const t = useTranslations("learner.lesson.stage.kit");
  const index = Math.max(0, values.indexOf(value));
  const current = values[index] ?? values[0] ?? value;
  return (
    <div role="group" aria-label={label} style={{ display: "grid", gap: "var(--space-2)" }}>
      <span>{label}</span>
      <div style={{ display: "flex", alignItems: "center", gap: `var(--register-${register}-gap)` }}>
        <P4Button
          register={register}
          disabled={locked || index <= 0}
          ariaLabel={`${t("previous")} ${label}`}
          onClick={() => onChange(values[index - 1] ?? current)}
        >
          −
        </P4Button>
        <output aria-live="polite" style={{ minWidth: registerTarget(register), textAlign: "center" }}>
          {current}
        </output>
        <P4Button
          register={register}
          disabled={locked || index >= values.length - 1}
          ariaLabel={`${t("next")} ${label}`}
          onClick={() => onChange(values[index + 1] ?? current)}
        >
          +
        </P4Button>
      </div>
    </div>
  );
}

export function p4OptionLabel(translate: P4Translate, index: number): string {
  return translate(`common.options.choice${index + 1}`);
}
