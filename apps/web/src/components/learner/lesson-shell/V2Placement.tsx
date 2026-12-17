"use client";

import * as React from "react";
import { useAACContext } from "@aivo/aac-bridge";
import { Blocks, Bug, Check, Highlighter, MapPin, Ruler, Scissors, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PlacementWidget } from "@/lib/lesson-shell/v2Renderers";
import { GeneratedButton, revealFocusedTarget } from "./GeneratedAccessControls";
import styles from "./V2Placement.module.css";

type Piece = { label: string; lang?: string };
type Props = {
  kind: PlacementWidget;
  prompt: string;
  pieces: readonly Piece[];
  targets: readonly string[];
  /** Each value indexes the served targets. -1 means that piece is still in the bank. */
  values: readonly number[];
  onChange: (positions: number[]) => void;
  disabled: boolean;
  /** Only a board with physical cells has grid geometry. Named groups may share a column. */
  columns?: number;
};

const tools = {
  "place-on-a-line": Ruler,
  "share-out": Share2,
  "split-into-parts": Scissors,
  "find-on-map": MapPin,
  "highlight-in-passage": Highlighter,
  "fix-the-bug": Bug,
  "test-and-improve": Blocks,
};

function distinguish(labels: readonly string[]) {
  return labels.map((label, i) => labels.indexOf(label) === labels.lastIndexOf(label)
    ? label : `${label} (${i + 1})`);
}

/** Repositioning preserves the source's wire index. No categories, answer keys or scores reach this control. */
export function V2Placement({ kind, prompt, pieces, targets, values, disabled, columns, onChange }: Props) {
  const t = useTranslations("learner.lesson.stage.kit");
  const compare = useTranslations("learner.lesson.teaching.domains.echo");
  const test = useTranslations("learningPatterns.p4.common");
  const scanning = useAACContext().enabled;
  const [active, setActive] = React.useState<number | null>(null);
  const [trials, setTrials] = React.useState<(readonly number[])[]>([]);
  const [trace, setTrace] = React.useState<number | null>(null);
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);
  const Tool = tools[kind];
  const isCut = kind === "split-into-parts";
  const onLine = isCut || kind === "place-on-a-line";
  const labels = distinguish(pieces.map(piece => piece.label));
  const destinations = distinguish(targets);
  const namesAt = (positions: readonly number[], i: number) => labels.filter((_, p) => positions[p] === i);
  const describe = (positions: readonly number[]) =>
    destinations.map((label, i) => [label, ...namesAt(positions, i)].join(" · ")).join(" ／ ");

  // Enabling the targets must precede the focus move. Leave switch focus to the scanner.
  const focusAfterPick = React.useRef<number | null>(null);
  React.useLayoutEffect(() => {
    if (focusAfterPick.current === null) return;
    buttons.current[focusAfterPick.current]?.focus();
    focusAfterPick.current = null;
  }, [active]);

  function pick(index: number) {
    setActive(index);
    if (scanning) return;
    const destination = Math.max(0, values[index] ?? -1);
    if (active === index) buttons.current[destination]?.focus();
    else focusAfterPick.current = destination;
  }

  function place(index: number) {
    if (active === null || disabled) return;
    // Cuts toggle at a boundary. A grid cell holds a single token. Named ticks and bins can hold many.
    const next = values.map((value, piece) => {
      if (piece === active) return isCut && value === index ? -1 : index;
      return (isCut || columns) && value === index ? -1 : value;
    });
    setTrace(null);
    onChange(next);
  }

  function move(event: React.KeyboardEvent<HTMLButtonElement>, i: number) {
    const rtl = event.currentTarget.matches(":dir(rtl)");
    let next = i;
    switch (event.key) {
      case "ArrowRight": next += rtl ? -1 : 1; break;
      case "ArrowLeft": next += rtl ? 1 : -1; break;
      case "ArrowDown": next += columns ?? 1; break;
      case "ArrowUp": next -= columns ?? 1; break;
      case "Home": next = 0; break;
      case "End": next = targets.length - 1; break;
      default: return;
    }
    event.preventDefault();
    if (columns && (event.key === "ArrowLeft" || event.key === "ArrowRight")
        && Math.floor(i / columns) !== Math.floor(next / columns)) return;
    buttons.current[next]?.focus();
  }

  return (
    <div className={styles.panel} data-v2-placement={kind} role="group" aria-label={prompt}>
      <p>{t("tapPlace")}</p>
      <div className={styles.bank}>
        {pieces.map((piece, index) => (
          <GeneratedButton key={index} type="button" disabled={disabled}
            aria-pressed={active === index} aria-label={labels[index]} lang={piece.lang}
            onClick={() => pick(index)}>
            <Tool aria-hidden size={22} /><bdi>{labels[index]}</bdi>
            {values[index]! >= 0 && <Check aria-hidden size={18} />}
          </GeneratedButton>
        ))}
      </div>
      <div className={styles.window} dir={columns || onLine ? "ltr" : undefined}
        onFocus={columns || onLine ? revealFocusedTarget : undefined}>
        <div className={columns ? styles.grid : onLine ? styles.axis : styles.places}
          style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(var(--generated-control-size), 1fr))` } : undefined}>
          {destinations.map((label, index) => {
            const assigned = namesAt(values, index);
            return (
              <GeneratedButton key={index} type="button" disabled={disabled || active === null}
                ref={node => { buttons.current[index] = node; }}
                aria-label={label} aria-pressed={active !== null && values[active] === index}
                aria-current={trace === index ? "step" : undefined}
                scanLabel={[active === null ? "" : labels[active], label, ...assigned].filter(Boolean).join(", ")}
                onKeyDown={event => move(event, index)} onClick={() => place(index)}>
                {kind === "fix-the-bug" && <span aria-hidden>{index + 1}</span>}
                <bdi>{label}</bdi>
                {assigned.length > 0 && <strong>
                  {kind === "share-out" && <span>{assigned.length} · </span>}
                  <bdi>{assigned.join(", ")}</bdi>
                </strong>}
              </GeneratedButton>
            );
          })}
        </div>
      </div>
      {kind === "test-and-improve" && (
        <GeneratedButton type="button" disabled={disabled}
          onClick={() => setTrials(previous => [...previous.slice(-1), values])}>
          {test("test")}
        </GeneratedButton>
      )}
      {kind === "fix-the-bug" && (
        <GeneratedButton type="button" disabled={disabled}
          onClick={() => setTrace(current => current === null ? 0 : (current + 1) % targets.length)}>
          {t("step")}
        </GeneratedButton>
      )}
      <div role="status" aria-atomic="true" className={styles.status}>
        {trace !== null && <p>{trace + 1} · {namesAt(values, trace).join(", ") || destinations[trace]}</p>}
        {trials.map((trial, i) => (
          <p key={i}><strong>{i === 0 ? compare("before") : compare("after")}</strong> {describe(trial)}</p>
        ))}
        <span className={styles.summary}>
          {labels.map((label, i) => values[i]! >= 0 && <span key={i}>{label} → {destinations[values[i]!]}</span>)}
        </span>
      </div>
    </div>
  );
}
