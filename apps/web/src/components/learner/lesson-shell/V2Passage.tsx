"use client";

import * as React from "react";
import { useAACContext } from "@aivo/aac-bridge";
import { useTranslations } from "next-intl";
import { GeneratedButton } from "./GeneratedAccessControls";
import styles from "./V2Passage.module.css";

type Span = [start: number, end: number];
type Props = {
  prompt: string;
  phrases: readonly { id: string; label: string }[];
  selected: readonly string[];
  onChange: (ids: string[]) => void;
  onPendingChange?: (pending: boolean) => void;
  disabled: boolean;
};

function marked(ranges: Span[], index: number) {
  return ranges.some(([start, end]) => start <= index && index <= end);
}

// Studio saves a set of phrase IDs. After a resume each contiguous run can be
// undone as one highlight. Keep the learner's actual edit order while mounted.
function restored(mask: boolean[]): Span[] {
  const ranges: Span[] = [];
  mask.forEach((on, index) => {
    if (!on) return;
    if (mask[index - 1]) ranges[ranges.length - 1]![1] = index;
    else ranges.push([index, index]);
  });
  return ranges;
}

export function V2Passage({ prompt, phrases, selected, onChange, onPendingChange, disabled }: Props) {
  const t = useTranslations("learner.lesson");
  const scanning = useAACContext().enabled;
  const [anchor, setAnchor] = React.useState<number | null>(null);
  const [edits, setEdits] = React.useState<Span[]>([]);
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);
  const description = React.useId();
  const mask = phrases.map(phrase => selected.includes(phrase.id));
  const ranges = mask.every((on, i) => on === marked(edits, i)) ? edits : restored(mask);
  const pending = anchor !== null;

  function start(index: number | null) {
    setAnchor(index);
    onPendingChange?.(index !== null);
  }

  function commit(next: Span[]) {
    setEdits(next);
    onChange(phrases.filter((_, i) => marked(next, i)).map(phrase => phrase.id));
  }

  function pick(index: number) {
    if (anchor === null) return start(index);
    start(null);
    if (index === anchor) return;
    const first = Math.min(anchor, index);
    const last = Math.max(anchor, index);
    const keep = ranges.filter(([low, high]) => high < first || low > last);
    commit([...keep, [first, last]]);
  }

  function navigate(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (disabled || scanning || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "Escape" && pending) {
      event.preventDefault();
      start(null);
      return;
    }
    const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = index - forward; break;
      case "ArrowRight": next = index + forward; break;
      case "ArrowUp": next = index - 1; break;
      case "ArrowDown": next = index + 1; break;
      case "Home": next = 0; break;
      case "End": next = phrases.length - 1; break;
      default: return;
    }
    event.preventDefault();
    buttons.current[next]?.focus();
  }

  return (
    <div className={styles.panel}>
      <div className={styles.passage} role="group" aria-label={prompt} aria-describedby={description} dir="auto">
        {phrases.map(({ id, label }, index) => {
          const repeated = phrases.some((item, i) => i !== index && item.label === label);
          return (
            <GeneratedButton
              key={id}
              ref={node => { buttons.current[index] = node; }}
              type="button"
              className={styles.phrase}
              aria-label={repeated ? `${index + 1}. ${label}` : label}
              aria-pressed={mask[index]}
              aria-current={anchor === index ? "step" : undefined}
              disabled={disabled}
              onClick={() => pick(index)}
              onKeyDown={event => navigate(event, index)}
            >
              {label}
            </GeneratedButton>
          );
        })}
      </div>
      <div className={styles.actions}>
        <span id={description} role="status" aria-atomic="true">
          {pending ? (
            <>{t("teaching.domains.echo.start")} · <bdi>{phrases[anchor]?.label}</bdi> → {t("teaching.domains.echo.end")}</>
          ) : ranges.length ? (
            t("stage.literacy.annotationState", { count: selected.length, total: phrases.length })
          ) : (
            <>{t("visual.highlightWords")} · {t("teaching.domains.echo.start")} → {t("teaching.domains.echo.end")}</>
          )}
        </span>
        <GeneratedButton
          type="button"
          className={styles.undo}
          disabled={disabled || (!pending && !ranges.length)}
          onClick={() => pending ? start(null) : commit(ranges.slice(0, -1))}
        >
          {pending ? t("speechCapture.cancel") : t("stage.literacy.undo")}
        </GeneratedButton>
      </div>
    </div>
  );
}
