"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, RotateCcw } from "lucide-react";
import type { AnswerReveal, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";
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
  /** PX1 / AG15: select first, then explicitly confirm (or dwell to confirm for eye gaze). */
  confirmBeforeSubmit?: boolean;
  /** Eye-gaze dwell duration in ms when confirmBeforeSubmit is active (> 0 enables dwell-to-confirm). */
  dwellMs?: number;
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
  confirmBeforeSubmit = false,
  dwellMs = 0,
  onPick,
}: ChoiceGridProps) {
  const t = useTranslations("learner.lesson");
  const [picked, setPicked] = React.useState<number | null>(initialPicked ?? null);
  const [pendingChoice, setPendingChoice] = React.useState<number | null>(null);
  const [dwellActive, setDwellActive] = React.useState(false);
  const dwellTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDwell = React.useCallback(() => {
    if (dwellTimerRef.current) {
      clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
    setDwellActive(false);
  }, []);

  React.useEffect(() => {
    setPendingChoice(null);
    clearDwell();
  }, [step.id, awaitingNext, clearDwell]);

  React.useEffect(() => () => clearDwell(), [clearDwell]);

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

  const commitPick = React.useCallback(
    (choiceIndex: number) => {
      clearDwell();
      setPendingChoice(null);
      setPicked(choiceIndex);
      onPick(choiceIndex);
    },
    [clearDwell, onPick],
  );

  const pick = React.useCallback(
    (choiceIndex: number) => {
      if (confirmBeforeSubmit) {
        clearDwell();
        setPendingChoice(choiceIndex);
        return;
      }
      commitPick(choiceIndex);
    },
    [confirmBeforeSubmit, clearDwell, commitPick],
  );

  const confirmPending = React.useCallback(() => {
    if (pendingChoice === null || disabled) return;
    commitPick(pendingChoice);
  }, [pendingChoice, disabled, commitPick]);

  const cancelPending = React.useCallback(() => {
    clearDwell();
    setPendingChoice(null);
  }, [clearDwell]);

  const startDwell = React.useCallback(() => {
    if (!confirmBeforeSubmit || pendingChoice === null || disabled || !(dwellMs > 0)) return;
    clearDwell();
    setDwellActive(true);
    dwellTimerRef.current = setTimeout(() => {
      dwellTimerRef.current = null;
      setDwellActive(false);
      commitPick(pendingChoice);
    }, dwellMs);
  }, [confirmBeforeSubmit, pendingChoice, disabled, dwellMs, clearDwell, commitPick]);

  const confirmTarget = useLearnerAccessTarget(
    `lesson-choice-confirm-${step.id}`,
    t("confirmSubmit.confirmAction"),
    confirmPending,
    confirmBeforeSubmit && pendingChoice !== null && !disabled,
  );
  const cancelTarget = useLearnerAccessTarget(
    `lesson-choice-cancel-${step.id}`,
    t("confirmSubmit.changeChoice"),
    cancelPending,
    confirmBeforeSubmit && pendingChoice !== null && !disabled,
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
        pendingConfirm: boolean;
      }
    >();
    for (const choiceIndex of indexes) {
      const isPicked = picked === choiceIndex;
      const pendingConfirm = confirmBeforeSubmit && pendingChoice === choiceIndex && !awaitingNext;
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
        pendingConfirm,
      });
    }
    return map;
  }, [indexes, picked, pendingChoice, confirmBeforeSubmit, unscored, phase, support, reveal?.choiceIndexes, awaitingNext, initialPicked]);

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
        "data-pending-confirm": st.pendingConfirm ? "true" : undefined,
      },
      buttonClassName: cn(
        "border-[2.5px] font-heading font-semibold text-ink transition disabled:cursor-not-allowed",
        isLarge ? "min-h-[64px] text-lg" : "min-h-[56px] text-base",
        FOCUS_RING,
        st.showRight
          ? "border-emerald-500 bg-emerald-50 text-emerald-900"
          : st.showWrong
            ? "border-amber-400 bg-amber-50 text-amber-900"
            : st.pendingConfirm
              ? "border-action bg-action/10 text-ink ring-2 ring-action"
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
      const aac = useLearnerAccessTarget(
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
  const pendingLabel = pendingChoice !== null ? all[pendingChoice]?.t : undefined;

  return (
    <div className="space-y-3">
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
        getActionAriaPressed={(option) => {
          const st = stateById.get(option.id);
          return st?.draftSelected || st?.pendingConfirm ? true : undefined;
        }}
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

      {confirmBeforeSubmit && pendingChoice !== null && !disabled && (
        <div
          role="region"
          aria-live="polite"
          data-testid="choice-confirm-bar"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-surface p-3"
        >
          <span className="text-sm font-semibold text-ink">
            {t("confirmSubmit.selectedPrompt", { choice: pendingLabel ?? "" })}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              ref={cancelTarget.ref}
              type="button"
              data-testid="choice-confirm-cancel"
              onClick={cancelPending}
              className={cn(
                "min-h-[56px] rounded-md border border-default bg-card px-4 py-2 text-sm font-bold text-ink hover:bg-surface",
                FOCUS_RING,
                cancelTarget.isHighlighted && "ring-[3px] ring-offset-2",
              )}
            >
              {t("confirmSubmit.changeChoice")}
            </button>
            <button
              ref={confirmTarget.ref}
              type="button"
              data-testid="choice-confirm-submit"
              data-dwell-active={dwellActive ? "true" : "false"}
              onClick={confirmPending}
              onPointerEnter={startDwell}
              onPointerLeave={clearDwell}
              onFocus={startDwell}
              onBlur={clearDwell}
              className={cn(
                "min-h-[56px] rounded-md bg-action px-5 py-2 text-base font-extrabold text-white hover:bg-action-hover",
                FOCUS_RING,
                confirmTarget.isHighlighted && "ring-[3px] ring-offset-2",
              )}
            >
              {dwellActive ? t("confirmSubmit.dwelling") : t("confirmSubmit.confirmAction")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
