"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, MapPin, Scissors } from "lucide-react";
import type { ClientStudioTask } from "@aivo/lesson-shell/client";
import type { Work } from "@aivo/studio-slices/core";
import { GeneratedButton, revealFocusedTarget } from "./GeneratedAccessControls";
import styles from "./V2Model.module.css";

type Kind = "place-on-a-line" | "split-into-parts";
type Scale = { min: number; max: number; step: number; unit?: string };
type NumericTask = ClientStudioTask & { model: Record<string, Scale> };
type Props = {
  kind: Kind;
  task: ClientStudioTask;
  work: Work;
  onChange: (work: Work) => void;
  disabled: boolean;
};

const PAGE_SIZE = 8;

// Every option names one movable marker or cut. For cuts the bounds are the
// selectable interior marks. Never derive a scale or correct cuts from prose.
export function modelSupported(task: ClientStudioTask): task is NumericTask {
  const { model, options } = task;
  if (task.action !== "model" || !model || !options.length ||
      Object.keys(model).length !== options.length ||
      new Set(options.map(item => item.id)).size !== options.length) return false;
  return options.every(({ id }) => {
    const { min, max, step } = model[id] ?? {};
    if (min == null || max == null || step == null || !Number.isFinite(step) || step <= 0 ||
        !(min >= -1_000_000 && min < max && max <= 1_000_000)) return false;
    const intervals = Math.round((max - min) / step);
    return intervals > 0 && Number.isSafeInteger(intervals) &&
      Math.abs(min + intervals * step - max) <= Number.EPSILON * Math.max(1, Math.abs(min), Math.abs(max)) * 4;
  });
}

function decimalPlaces(value: number) {
  const [mantissa, exponent] = String(value).split("e");
  return (mantissa!.split(".")[1]?.length ?? 0) - Number(exponent ?? 0);
}

function tick(scale: Scale, index: number) {
  if (index === 0) return scale.min;
  if (index === Math.round((scale.max - scale.min) / scale.step)) return scale.max;
  // Keep the served decimal precision. For example −0.3 + 3 × 0.1 is exactly zero.
  const decimals = Math.min(100, Math.max(0, decimalPlaces(scale.min), decimalPlaces(scale.step)));
  return Number((scale.min + index * scale.step).toFixed(decimals));
}

export function modelComplete(task: ClientStudioTask, work: Work, kind?: Kind) {
  if (!work.recordedCounts || !modelSupported(task)) return false;
  const values = task.options.map(({ id }) => work.quantities[id]);
  if (kind === "split-into-parts" && new Set(values).size !== values.length) return false;
  return task.options.every(({ id }) => {
    const scale = task.model[id]!;
    const value = work.quantities[id];
    return value !== undefined && value >= scale.min && value <= scale.max &&
      tick(scale, Math.round((value - scale.min) / scale.step)) === value;
  });
}

export function V2Model(props: Props) {
  if (!modelSupported(props.task)) return null;
  return <Editor key={props.task.taskId} {...props} task={props.task} />;
}

function Editor({ task, work, kind, onChange, disabled }: Props & { task: NumericTask }) {
  const [active, setActive] = React.useState(0);
  const [page, setPage] = React.useState(0);
  const axis = React.useRef<HTMLDivElement>(null);
  const markerStatus = React.useId();
  const focusAfterPaging = React.useRef<number | null>(null);
  const locale = useLocale();
  const t = useTranslations("common.actions");
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 17, useGrouping: false });
  const marker = task.options[active]!;
  const scale = task.model[marker.id]!;
  const split = kind === "split-into-parts";
  const Icon = split ? Scissors : MapPin;
  const last = Math.round((scale.max - scale.min) / scale.step);
  const first = page * PAGE_SIZE;
  const label = (index: number) => {
    const name = task.options[index]!.label;
    return task.options.some((item, i) => i !== index && item.label === name)
      ? name + " " + number.format(index + 1) : name;
  };
  const format = (value: number, unit?: string) => [number.format(value), unit].filter(Boolean).join(" ");
  const quantities = work.recordedCounts ? work.quantities : {};
  const occupied = (value: number) => task.options.some(({ id }) => id !== marker.id && quantities[id] === value);

  function place(value: number) {
    const next = { ...quantities };
    if (split && next[marker.id] === value) delete next[marker.id];
    else next[marker.id] = value;
    onChange({ ...work, recordedCounts: true, quantities: next });
  }

  function focus(index: number) {
    axis.current?.querySelector<HTMLButtonElement>(`[data-tick="${index}"]`)?.focus();
  }

  React.useEffect(() => {
    if (focusAfterPaging.current !== null) focus(focusAfterPaging.current);
    focusAfterPaging.current = null;
  }, [page]);

  function navigate(event: React.KeyboardEvent, index: number) {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    let next = index + delta;
    while (split && next >= 0 && next <= last && occupied(tick(scale, next))) next += delta;
    if (next < 0 || next > last) return;
    const nextPage = Math.floor(next / PAGE_SIZE);
    if (nextPage === page) focus(next);
    else {
      focusAfterPaging.current = next;
      setPage(nextPage);
    }
  }

  return (
    <div className={styles.model}>
      <div role="group" aria-label={task.prompt} className={styles.markers}>
        {task.options.map(({ id }, i) => (
          <GeneratedButton key={id} type="button" disabled={disabled} aria-pressed={i === active}
            aria-label={label(i)} aria-describedby={markerStatus + i} onClick={() => { setActive(i); setPage(0); }}>
            <Icon aria-hidden size={20} />
            <bdi>{label(i)}</bdi>
            <span id={markerStatus + i} aria-live="polite">
              {quantities[id] !== undefined && <bdi>{format(quantities[id], task.model[id]?.unit)}</bdi>}
            </span>
          </GeneratedButton>
        ))}
      </div>
      <div ref={axis} role="group" aria-label={label(active)} dir="ltr" onFocus={revealFocusedTarget}
        className={split ? `${styles.scale} ${styles.bar}` : styles.scale}>
        {Array.from({ length: Math.min(PAGE_SIZE, last - first + 1) }, (_, offset) => {
          const index = first + offset;
          const value = tick(scale, index);
          const selected = quantities[marker.id] === value;
          const used = occupied(value);
          const text = format(value, scale.unit);
          return (
            <div key={index} className={styles.tick} data-marked={selected || used || undefined}>
              <GeneratedButton type="button" data-tick={index} aria-pressed={selected}
                aria-label={label(active) + " · " + text} disabled={disabled || (split && used && !selected)}
                onKeyDown={event => navigate(event, index)} onClick={() => place(value)}>
                {selected && <Check aria-hidden size={18} />}
                <bdi>{text}</bdi>
              </GeneratedButton>
            </div>
          );
        })}
      </div>
      {last >= PAGE_SIZE && (
        <div className={styles.pages}>
          <GeneratedButton type="button" disabled={disabled || !page} onClick={() => setPage(page - 1)}>
            {t("prev")}
          </GeneratedButton>
          <GeneratedButton type="button" disabled={disabled || first + PAGE_SIZE > last} onClick={() => setPage(page + 1)}>
            {t("next")}
          </GeneratedButton>
        </div>
      )}
    </div>
  );
}
