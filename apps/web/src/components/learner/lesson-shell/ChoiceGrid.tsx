"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, RotateCcw } from "lucide-react";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { FOCUS_RING, ringStyle } from "./identity";

export interface ChoiceGridProps {
  step: Step;
  phase: StepPhase;
  awaitingNext: boolean;
  tutor: TutorShellIdentity;
  largeText: boolean;
  /** reducedChoices flag is on → render only `step.reduced` indexes. */
  reducedOn: boolean;
  /** checkin/reflect: any tap accepted, no right/wrong styling. */
  unscored?: boolean;
  onPick: (choiceIndex: number) => void;
}

/**
 * Tap-target choice grid. States are never color-only: correct carries a ✓
 * glyph, wrong a ↻ glyph, each with sr-only text. In solve-together
 * (`support`) the correct answer highlights and the rest dim to 50%.
 */
export function ChoiceGrid({ step, phase, awaitingNext, tutor, largeText, reducedOn, unscored, onPick }: ChoiceGridProps) {
  const t = useTranslations("learner.lesson");
  const [picked, setPicked] = React.useState<number | null>(null);

  const all = step.choices ?? [];
  // REDUCED CHOICES RULE: the engine guarantees the subset keeps the correct
  // answer; we submit ORIGINAL indexes so server scoring lines up.
  const indexes =
    reducedOn && step.reduced?.length ? step.reduced.filter((i) => i >= 0 && i < all.length) : all.map((_, i) => i);

  const support = phase === "support";
  const disabled = awaitingNext;

  return (
    <div role="group" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {indexes.map((choiceIndex) => {
        const choice = all[choiceIndex];
        const isPicked = picked === choiceIndex;
        const showRight = !unscored && ((phase === "right" && isPicked) || (support && choice.correct === true));
        const showWrong = !unscored && phase === "wrong" && isPicked;
        const dimmed = support && choice.correct !== true;
        const acceptedPick = unscored && isPicked && (phase === "accepted" || awaitingNext);
        return (
          <button
            key={choiceIndex}
            type="button"
            disabled={disabled}
            onClick={() => {
              setPicked(choiceIndex);
              onPick(choiceIndex);
            }}
            className={cn(
              "flex items-center gap-3 rounded-[16px] border-[2.5px] px-4 py-3 text-left font-heading font-semibold text-ink transition disabled:cursor-not-allowed",
              largeText ? "min-h-[64px] text-[17px]" : "min-h-[56px] text-[15.5px]",
              FOCUS_RING,
              showRight
                ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                : showWrong
                  ? "border-amber-400 bg-amber-50 text-amber-900"
                  : acceptedPick
                    ? "border-violet-300 bg-violet-50 text-violet-900"
                    : "border-[#EFEAFA] bg-white hover:border-primary-light",
              dimmed && "opacity-50",
            )}
            style={ringStyle(tutor.color)}
          >
            {choice.e && (
              <span className="text-[20px]" aria-hidden>
                {choice.e}
              </span>
            )}
            <span className="flex-1">{choice.t}</span>
            {showRight && (
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-500">
                <Check className="size-4 text-white" strokeWidth={3} aria-hidden />
                <span className="sr-only">{t("a11y.choiceCorrect")}</span>
              </span>
            )}
            {showWrong && (
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-400">
                <RotateCcw className="size-4 text-white" strokeWidth={3} aria-hidden />
                <span className="sr-only">{t("a11y.choiceTryAgain")}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
