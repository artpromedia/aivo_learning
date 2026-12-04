"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, RotateCcw } from "lucide-react";
import { useAACTarget } from "@aivo/aac-bridge";
import type { AnswerReveal, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import {
  ChoiceShell,
  type ChoiceShellOption,
  type ChoiceShellOptionDecoratorProps,
} from "@/components/assessment/choice-shell";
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
 * Tap-target choice grid backed by the shared ChoiceShell. States are never
 * color-only: correct carries a ✓ glyph, wrong a ↻ glyph, each with sr-only
 * text. In solve-together (`support`) the correct answer highlights and the
 * rest dim to 50%.
 *
 * AAC input (WS5): every choice registers itself as an aac-bridge scan target
 * via `useAACTarget`, so when the lesson shell mounts an `AACTargetProvider`
 * (learner has `aacEnabled` in their canonical accessibility prefs) a
 * switch-scanning learner selects choices through the SAME activation path a
 * tap uses. With no provider mounted the hook is inert and the grid behaves
 * exactly as before.
 */
export function ChoiceGrid({
  step,
  phase,
  awaitingNext,
  reveal,
  tutor,
  largeText,
  reducedOn,
  bigTargets,
  unscored,
  initialPicked,
  onPick,
}: ChoiceGridProps) {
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
    reducedOn && step.reduced?.length
      ? step.reduced.filter((i) => i >= 0 && i < all.length)
      : all.map((_, i) => i);

  const support = phase === "support";
  const disabled = awaitingNext;
  const isLarge = largeText || !!bigTargets;

  const pick = React.useCallback(
    (choiceIndex: number) => {
      setPicked(choiceIndex);
      onPick(choiceIndex);
    },
    [onPick],
  );

  const stateById = React.useMemo(() => {
    // Solve-together highlight set: only what the server revealed on THIS
    // verdict. Nothing revealed (or any other phase) means nothing highlights
    // and nothing dims.
    const revealed = support && reveal?.choiceIndexes?.length ? new Set(reveal.choiceIndexes) : null;
    const map = new Map<
      string,
      {
        choiceIndex: number;
        showRight: boolean;
        showWrong: boolean;
        dimmed: boolean;
        acceptedPick: boolean;
        draftSelected: boolean;
      }
    >();
    for (const choiceIndex of indexes) {
      const isPicked = picked === choiceIndex;
      const showRight = !unscored && ((phase === "right" && isPicked) || (revealed?.has(choiceIndex) ?? false));
      const showWrong = !unscored && phase === "wrong" && isPicked;
      const dimmed = revealed != null && !revealed.has(choiceIndex);
      const acceptedPick = !!unscored && isPicked && (phase === "accepted" || awaitingNext);
      const draftSelected = phase === "idle" && initialPicked != null && isPicked && !awaitingNext;
      map.set(String(choiceIndex), {
        choiceIndex,
        showRight,
        showWrong,
        dimmed,
        acceptedPick,
        draftSelected,
      });
    }
    return map;
  }, [indexes, picked, unscored, phase, support, reveal?.choiceIndexes, awaitingNext, initialPicked]);

  const options: ChoiceShellOption[] = indexes.map((choiceIndex) => {
    const choice = all[choiceIndex];
    const id = String(choiceIndex);
    const st = stateById.get(id)!;
    return {
      id,
      label: choice.t,
      icon: choice.e,
      buttonStyle: ringStyle(tutor.color),
      dataAttributes: {
        "data-draft-selected": st.draftSelected ? "true" : undefined,
      },
      buttonClassName: cn(
        "border-[2.5px] font-heading font-semibold text-ink transition disabled:cursor-not-allowed",
        isLarge ? "min-h-[64px] text-lg" : "min-h-[56px] text-base",
        FOCUS_RING,
        st.showRight
          ? "border-emerald-500 bg-emerald-50 text-emerald-900"
          : st.showWrong
            ? "border-amber-400 bg-amber-50 text-amber-900"
            : st.acceptedPick || st.draftSelected
              ? "border-violet-300 bg-violet-50 text-violet-900"
              : "border-brand-wash bg-card hover:border-primary-light",
        st.dimmed && "opacity-50",
      ),
    };
  });

  const OptionDecorator = React.useMemo(() => {
    const stepId = step.id;
    return function LessonAACOptionDecorator({
      option,
      disabled: optionDisabled,
      onActivate,
      children,
    }: ChoiceShellOptionDecoratorProps) {
      const aac = useAACTarget(
        `lesson-choice-${stepId}-${option.id}`,
        option.label,
        onActivate,
        !optionDisabled,
      );
      return <>{children({ ref: aac.ref, highlighted: aac.isHighlighted })}</>;
    };
  }, [step.id]);

  const correctLabel = t("a11y.choiceCorrect");
  const tryAgainLabel = t("a11y.choiceTryAgain");

  return (
    <ChoiceShell
      mode="action"
      showLetterBadges={false}
      options={options}
      disabled={disabled}
      largeText={isLarge}
      gridClassName="gap-3"
      OptionDecorator={OptionDecorator}
      highlightedClassName="ring-[3px] ring-offset-2"
      onSelect={(id) => pick(Number(id))}
      getActionAriaPressed={(option) =>
        stateById.get(option.id)?.draftSelected ? true : undefined
      }
      renderFeedbackBadge={(option) => {
        const st = stateById.get(option.id);
        if (!st) return null;
        if (st.showRight) {
          return (
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-500">
              <Check className="size-4 text-white" strokeWidth={3} aria-hidden />
              <span className="sr-only">{correctLabel}</span>
            </span>
          );
        }
        if (st.showWrong) {
          return (
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-amber-400">
              <RotateCcw className="size-4 text-white" strokeWidth={3} aria-hidden />
              <span className="sr-only">{tryAgainLabel}</span>
            </span>
          );
        }
        return null;
      }}
    />
  );
}
