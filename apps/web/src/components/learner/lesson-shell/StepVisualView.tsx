"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { StepVisual, TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";

export interface StepVisualViewProps {
  visual: StepVisual;
  tutor: TutorShellIdentity;
  /** Sentence clue words underline only after a hint / right / support. */
  revealClues: boolean;
  largeText: boolean;
}

/**
 * The step's visual block: segmented bars, decodable sentence or emoji scene.
 * Every visual carries a text equivalent (specs/04 §2) — bars announce
 * "Bar A: 1 of 2 parts shaded", scenes use their caption.
 */
export function StepVisualView({ visual, tutor, revealClues, largeText }: StepVisualViewProps) {
  const t = useTranslations("learner.lesson");

  if (visual.type === "bars") {
    return (
      <div className="space-y-3 rounded-[18px] border border-subtle bg-surface px-4 py-4">
        {visual.bars.map((bar) => (
          <div key={bar.label} role="img" aria-label={t("a11y.visualBars", { label: bar.label, fill: bar.fill, den: bar.den })}>
            <div className="mb-1 text-[11.5px] font-extrabold text-muted" aria-hidden>
              {bar.label}
            </div>
            <div className="flex h-9 gap-1" aria-hidden>
              {Array.from({ length: bar.den }).map((_, i) => (
                <span
                  key={i}
                  className={cn("min-w-0 flex-1 rounded-[6px] border-2", i >= bar.fill && "border-slate-200 bg-white")}
                  style={i < bar.fill ? { background: tutor.color, borderColor: tutor.color } : undefined}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (visual.type === "sentence") {
    const hot = new Set(visual.hot ?? []);
    const clue = new Set(visual.clue ?? []);
    return (
      <p
        className={cn(
          "flex flex-wrap gap-x-2 gap-y-1.5 rounded-[18px] border border-subtle bg-surface px-4 py-4 font-heading font-semibold leading-relaxed text-ink",
          largeText ? "text-[24px]" : "text-[21px]",
        )}
      >
        {visual.words.map((word, i) => (
          <span
            key={`${i}-${word}`}
            className={cn(
              hot.has(i) && "rounded-[8px] bg-amber-100 px-1.5 text-amber-900",
              revealClues && clue.has(i) && "text-teal-700 underline decoration-teal-500 decoration-[3px] underline-offset-4",
            )}
          >
            {word}
          </span>
        ))}
      </p>
    );
  }

  return (
    <figure className="flex flex-col items-center gap-3 rounded-[18px] border border-subtle bg-surface px-4 py-5">
      <div
        className="grid size-[108px] place-items-center rounded-full text-[52px]"
        style={{ background: tutor.tint, border: `2px solid ${tutor.border}` }}
        aria-hidden
      >
        {visual.emoji}
      </div>
      <figcaption className={cn("text-center font-bold text-muted", largeText ? "text-[15.5px]" : "text-sm")}>{visual.caption}</figcaption>
    </figure>
  );
}
