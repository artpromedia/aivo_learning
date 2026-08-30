"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ToolPanel } from "./ToolPanel";

/**
 * The shared body of the three step-by-step tools (look around, move,
 * stretch) in design handoff D5.
 *
 * Everything here is local. The steps are i18n strings, the state is one
 * number, and there is no fetch, no asset and no timer, so all three tools
 * work with the device in flight mode.
 *
 * Three rules the steppers keep:
 *   · Every step is visible at once, in a real ordered list. Hiding the rest
 *     behind a Next button makes the learner hold the sequence in their head.
 *   · Nothing advances on its own. There is no per-step timer, no auto-play,
 *     and no completion state: leaving at step two is finishing.
 *   · The learner is never told how they did. There is no score, no streak
 *     and no record that any of this happened.
 */
export interface StepGuideProps {
  title: string;
  emoji: string;
  /** One line per step, already translated and in order. */
  steps: readonly string[];
  onDone: () => void;
}

export function StepGuide({ title, emoji, steps, onDone }: StepGuideProps) {
  const t = useTranslations("learner.calm");
  const [index, setIndex] = React.useState(0);
  const current = steps[Math.min(index, steps.length - 1)] ?? "";
  const atFirst = index <= 0;
  const atLast = index >= steps.length - 1;

  const navButton =
    "inline-flex min-h-[52px] min-w-[132px] items-center justify-center rounded-2xl border-2 border-subtle bg-white px-6 py-3 text-[15.5px] font-bold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-45";

  return (
    <ToolPanel title={title} emoji={emoji} doneLabel={t("done")} onDone={onDone}>
      <ol className="mx-auto max-w-[420px] space-y-2.5 text-left">
        {steps.map((step, i) => {
          const active = i === index;
          return (
            <li
              key={step}
              aria-current={active ? "step" : undefined}
              data-active={active ? "true" : "false"}
              className={
                active
                  ? "rounded-2xl border-2 border-primary-light bg-[#F6F3FE] px-4 py-3.5 text-[16.5px] font-bold text-ink"
                  : "rounded-2xl border-2 border-subtle bg-white px-4 py-3.5 text-[15.5px] font-semibold text-muted"
              }
            >
              {step}
            </li>
          );
        })}
      </ol>

      {/* The step the learner is on, announced politely as it changes. */}
      <p role="status" aria-live="polite" className="sr-only">
        {current}
      </p>

      <p className="mt-4 text-[13.5px] font-bold text-muted-faint">{t("steps.noRush")}</p>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          className={navButton}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={atFirst}
        >
          {t("steps.back")}
        </button>
        <button
          type="button"
          className={navButton}
          onClick={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
          disabled={atLast}
        >
          {t("steps.next")}
        </button>
      </div>
    </ToolPanel>
  );
}
