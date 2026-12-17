"use client";

import * as React from "react";
import { useAACContext } from "@aivo/aac-bridge";
import { MapPin, Music2, Pause, Play, SquareTerminal, StepForward, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SequenceWidget } from "@/lib/lesson-shell/v2Renderers";
import { GeneratedButton } from "./GeneratedAccessControls";
import styles from "./V2Sequence.module.css";

interface Props {
  kind: SequenceWidget;
  prompt: string;
  items: readonly { id: string; label: string }[];
  order: readonly string[];
  onChange: (ids: string[]) => void;
  onPendingChange?: (pending: boolean) => void;
  disabled: boolean;
}

const symbols = {
  "run-the-steps": SquareTerminal,
  "echo-the-rhythm": Music2,
  "plan-a-route": MapPin,
};

/**
 * Both order carriers supply labelled pieces with unique IDs. The preview walks
 * the learner's own sequence. Only the server can judge the path or pattern.
 */
export function V2Sequence({ kind, prompt, items, order, onChange, onPendingChange, disabled }: Props) {
  const t = useTranslations("learner.lesson");
  const scanning = useAACContext().enabled;
  const [picked, setPicked] = React.useState<string | null>(null);
  const [cursor, setCursor] = React.useState(-1);
  const [playing, setPlaying] = React.useState(false);
  const bank = React.useRef<(HTMLButtonElement | null)[]>([]);
  const slots = React.useRef<(HTMLButtonElement | null)[]>([]);
  const Icon = symbols[kind];
  const signature = JSON.stringify(order);
  const labels = new Map(items.map(({ id, label }, index) => {
    // Distinguish repeated sounds and commands without exposing their opaque IDs.
    const repeats = items.filter(item => item.label === label).length;
    const n = items.slice(0, index + 1).filter(item => item.label === label).length;
    return [id, repeats > 1 ? `${label} (${n})` : label];
  }));
  const position = (i: number) => t("stepOf", { current: i + 1, total: items.length });
  const describe = (i: number) => [position(i), labels.get(order[i]!)].filter(Boolean).join(", ");

  React.useEffect(() => {
    setPicked(null);
    setCursor(-1);
    setPlaying(false);
  }, [signature, disabled]);

  React.useEffect(() => {
    onPendingChange?.(picked !== null);
  }, [picked, onPendingChange]);

  React.useEffect(() => {
    if (!playing || disabled) return;
    if (cursor >= order.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setCursor(cursor + 1), kind === "echo-the-rhythm" ? 520 : 1000);
    return () => window.clearTimeout(timer);
  }, [playing, disabled, cursor, order.length, kind]);

  function pick(id: string) {
    setPlaying(false);
    setCursor(-1);
    setPicked(picked === id ? null : id);
  }

  // Insert, or move an existing item. The persisted response has neither holes
  // nor duplicated IDs, including when the learner revises a complete sequence.
  function place(index: number) {
    if (picked === null) {
      if (order[index]) pick(order[index]);
      return;
    }
    const next = order.filter(id => id !== picked);
    next.splice(index, 0, picked);
    setPicked(null);
    onChange(next);
  }

  function undo() {
    if (!order.length) return;
    const last = order.length - 1;
    // Avoid dropping keyboard focus when a slot becomes disabled.
    if (!scanning && document.activeElement === slots.current[last]) {
      if (last > 0) slots.current[last - 1]?.focus();
      else bank.current[items.findIndex(item => item.id === order[last])]?.focus();
    }
    onChange(order.slice(0, last));
  }

  function navigate(event: React.KeyboardEvent<HTMLButtonElement>, index: number, inBank: boolean) {
    if (disabled || scanning || event.altKey || event.metaKey || event.ctrlKey) return;
    const { key } = event;
    if (key === "Backspace" || key === "Escape") {
      event.preventDefault();
      if (key === "Backspace") undo();
      else setPicked(null);
      return;
    }
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
    event.preventDefault();
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const backward = key === "ArrowUp" || key === (rtl ? "ArrowRight" : "ArrowLeft");
    const aiming = inBank && picked !== null;
    const row = inBank && !aiming ? bank.current : slots.current;
    const available = row.filter(b => b && !b.disabled);
    const last = available.length - 1;
    const destination = key === "Home" ? 0 : key === "End" ? last
      : aiming ? (backward ? last : 0) : Math.min(last, Math.max(0, index + (backward ? -1 : 1)));
    available[destination]?.focus();
  }

  return (
    <div className={styles.sequence} role="group" aria-label={prompt} data-v2-sequence={kind}>
      <p>{t("stage.band.p7.tapPlace")}</p>
      <div className={styles.row} role="group" aria-label={t("stage.band.p7.items")}>
        {items.map(({ id }, index) => (
          <GeneratedButton key={id} type="button" ref={node => { bank.current[index] = node; }}
            aria-label={labels.get(id)} aria-pressed={picked === id} disabled={disabled}
            onKeyDown={event => navigate(event, index, true)} onClick={() => pick(id)}>
            <Icon size={22} aria-hidden />
            <bdi>{labels.get(id)}</bdi>
          </GeneratedButton>
        ))}
      </div>
      <ol className={styles.row} aria-label={t("stage.band.p7.destination")}>
        {items.map((_, index) => {
          const placed = order[index];
          return (
            <li key={index}>
              <GeneratedButton type="button" ref={node => { slots.current[index] = node; }}
                aria-label={describe(index)} aria-current={cursor === index ? "step" : undefined}
                disabled={disabled || (!placed && (!picked || index > order.length || order.includes(picked)))}
                onKeyDown={event => navigate(event, index, false)} onClick={() => place(index)}>
                <span className={styles.number}>{index + 1}</span>
                {placed && <bdi>{labels.get(placed)}</bdi>}
              </GeneratedButton>
            </li>
          );
        })}
      </ol>
      <div className={styles.actions} role="group" aria-label={t("stage.band.p7.preview")}>
        <GeneratedButton type="button" disabled={disabled || !order.length}
          scanLabel={playing ? t("stage.kit.pause") : t("modelReplay")}
          onClick={() => {
            setPicked(null);
            if (!playing) setCursor(0);
            setPlaying(!playing);
          }}>
          {playing ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
          {playing ? t("stage.kit.pause") : t("modelReplay")}
        </GeneratedButton>
        <GeneratedButton type="button" disabled={disabled || !order.length}
          scanLabel={t("stage.kit.step")} onClick={() => {
            setPlaying(false);
            setPicked(null);
            setCursor((cursor + 1) % order.length);
          }}>
          <StepForward size={20} aria-hidden />{t("stage.kit.step")}
        </GeneratedButton>
        <GeneratedButton type="button" disabled={disabled || !order.length}
          scanLabel={t("stage.band.p7.undo")} onClick={undo}>
          <Undo2 size={20} aria-hidden />{t("stage.band.p7.undo")}
        </GeneratedButton>
      </div>
      <p role="status" aria-atomic="true">
        {picked ? t("stage.band.p7.selection", { value: labels.get(picked)! })
          : cursor >= 0 && order[cursor] ? describe(cursor) : order.map(id => labels.get(id)).join(" · ")}
      </p>
    </div>
  );
}
