"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, RotateCcw } from "lucide-react";
import { useAACTarget } from "@aivo/aac-bridge";
import type { AnswerReveal, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { FOCUS_RING, ringStyle } from "./identity";

export interface ChoiceGridProps {
  step: ClientStep;
  phase: StepPhase;
  awaitingNext: boolean;
  /**
   * The server's solve-together reveal (`AnswerResponse.reveal`), read only
   * in the `support` phase. `step.choices[].correct` is never on the wire
   * (A06), so this is the ONLY source for the highlight/dim treatment.
   */
  reveal?: AnswerReveal | null;
  tutor: TutorShellIdentity;
  largeText: boolean;
  /** reducedChoices flag is on → render only `step.reduced` indexes. */
  reducedOn: boolean;
  /**
   * D1: the learner picked "Look or choose", which asks for the biggest
   * targets this grid can give. It changes the SIZE of the tiles and nothing
   * else: the same choices are offered and the same answer is worth the same.
   */
  bigTargets?: boolean;
  /** checkin/reflect: any tap accepted, no right/wrong styling. */
  unscored?: boolean;
  /** Uncommitted choice index carried over from Learner Stage V1 when stageEnabled flips mid-step. */
  initialPicked?: number | null;
  onPick: (choiceIndex: number) => void;
}

/**
 * Tap-target choice grid. States are never color-only: correct carries a ✓
 * glyph, wrong a ↻ glyph, each with sr-only text. In solve-together
 * (`support`) the correct answer highlights and the rest dim to 50%.
 *
 * AAC input (WS5): every choice registers itself as an aac-bridge scan target
 * via `useAACTarget`, so when the lesson shell mounts an `AACTargetProvider`
 * (learner has `aacEnabled` in their canonical accessibility prefs) a
 * switch-scanning learner selects choices through the SAME activation path a
 * tap uses. With no provider mounted the hook is inert and the grid behaves
 * exactly as before.
 */
export function ChoiceGrid({ step, phase, awaitingNext, reveal, tutor, largeText, reducedOn, bigTargets, unscored, initialPicked, onPick }: ChoiceGridProps) {
  const t = useTranslations("learner.lesson");
  const [picked, setPicked] = React.useState<number | null>(initialPicked ?? null);

  React.useEffect(() => {
    if (initialPicked != null) {
      setPicked((prev) => prev ?? initialPicked);
    }
  }, [initialPicked]);

  const all = step.choices ?? [];
  // REDUCED CHOICES RULE: the engine guarantees the subset keeps the correct
  // answer; we submit ORIGINAL indexes so server scoring lines up.
  const indexes =
    reducedOn && step.reduced?.length ? step.reduced.filter((i) => i >= 0 && i < all.length) : all.map((_, i) => i);

  const support = phase === "support";
  // Solve-together highlight set: only what the server revealed on THIS
  // verdict. Nothing revealed (or any other phase) means nothing highlights
  // and nothing dims.
  const revealed = support && reveal?.choiceIndexes?.length ? new Set(reveal.choiceIndexes) : null;
  const disabled = awaitingNext;

  const pick = React.useCallback(
    (choiceIndex: number) => {
      setPicked(choiceIndex);
      onPick(choiceIndex);
    },
    [onPick],
  );

  return (
    <div role="group" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {indexes.map((choiceIndex) => {
        const choice = all[choiceIndex];
        const isPicked = picked === choiceIndex;
        const showRight = !unscored && ((phase === "right" && isPicked) || (revealed?.has(choiceIndex) ?? false));
        const showWrong = !unscored && phase === "wrong" && isPicked;
        const dimmed = revealed != null && !revealed.has(choiceIndex);
        const acceptedPick = !!unscored && isPicked && (phase === "accepted" || awaitingNext);
        const draftSelected = phase === "idle" && initialPicked != null && isPicked && !awaitingNext;
        return (
          <ChoiceButton
            key={choiceIndex}
            stepId={step.id}
            choiceIndex={choiceIndex}
            emoji={choice.e}
            text={choice.t}
            disabled={disabled}
            largeText={largeText || !!bigTargets}
            tutor={tutor}
            showRight={showRight}
            showWrong={showWrong}
            dimmed={dimmed}
            acceptedPick={acceptedPick}
            draftSelected={draftSelected}
            correctLabel={t("a11y.choiceCorrect")}
            tryAgainLabel={t("a11y.choiceTryAgain")}
            onPick={pick}
          />
        );
      })}
    </div>
  );
}

/**
 * One choice tile. Extracted so each choice can legally call `useAACTarget`:
 * the scanner walks choices in render order, highlights the current one
 * (`data-aac-highlighted` + the tutor-accent ring keyboard focus already uses;
 * the provider moves REAL focus, so screen readers announce each choice as the
 * scan lands on it), and a switch press fires the EXACT SAME `onPick` a tap
 * fires. Disabled choices (awaiting "Next") leave the scan cycle so a switch
 * user never burns scan passes on a control that would no-op.
 */
function ChoiceButton({
  stepId,
  choiceIndex,
  emoji,
  text,
  disabled,
  largeText,
  tutor,
  showRight,
  showWrong,
  dimmed,
  acceptedPick,
  draftSelected,
  correctLabel,
  tryAgainLabel,
  onPick,
}: {
  stepId: string;
  choiceIndex: number;
  emoji?: string;
  text: string;
  disabled: boolean;
  largeText: boolean;
  tutor: TutorShellIdentity;
  showRight: boolean;
  showWrong: boolean;
  dimmed: boolean;
  acceptedPick: boolean;
  draftSelected?: boolean;
  correctLabel: string;
  tryAgainLabel: string;
  onPick: (choiceIndex: number) => void;
}) {
  const activate = React.useCallback(() => {
    if (!disabled) onPick(choiceIndex);
  }, [disabled, onPick, choiceIndex]);
  const aac = useAACTarget(`lesson-choice-${stepId}-${choiceIndex}`, text, activate, !disabled);

  return (
    <button
      ref={aac.ref}
      type="button"
      disabled={disabled}
      onClick={activate}
      aria-pressed={draftSelected ? true : undefined}
      data-draft-selected={draftSelected || undefined}
      data-aac-highlighted={aac.isHighlighted || undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg border-[2.5px] px-4 py-3 text-left font-heading font-semibold text-ink transition disabled:cursor-not-allowed",
        largeText ? "min-h-[64px] text-lg" : "min-h-[56px] text-base",
        FOCUS_RING,
        aac.isHighlighted && "ring-[3px] ring-offset-2",
        showRight
          ? "border-emerald-500 bg-emerald-50 text-emerald-900"
          : showWrong
            ? "border-amber-400 bg-amber-50 text-amber-900"
            : acceptedPick || draftSelected
              ? "border-violet-300 bg-violet-50 text-violet-900"
              : "border-[#EFEAFA] bg-white hover:border-primary-light",
        dimmed && "opacity-50",
      )}
      style={ringStyle(tutor.color)}
    >
      {emoji && (
        <span className="text-xl" aria-hidden>
          {emoji}
        </span>
      )}
      <span className="flex-1">{text}</span>
      {showRight && (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-500">
          <Check className="size-4 text-white" strokeWidth={3} aria-hidden />
          <span className="sr-only">{correctLabel}</span>
        </span>
      )}
      {showWrong && (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-400">
          <RotateCcw className="size-4 text-white" strokeWidth={3} aria-hidden />
          <span className="sr-only">{tryAgainLabel}</span>
        </span>
      )}
    </button>
  );
}
