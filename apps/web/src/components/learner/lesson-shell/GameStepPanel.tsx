"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AnswerRequest, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { StepVisualView } from "./StepVisualView";

export interface GameStepPanelProps {
  step: ClientStep;
  tutor: TutorShellIdentity;
  largeText: boolean;
  reducedChoices: boolean;
  awaitingNext: boolean;
  pickMode: AnswerRequest["inputMode"];
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: AnswerRequest["inputMode"],
  ) => void;
}

/**
 * LS1.3 — Real `game` step renderer (web): rule-based, timer-free practice
 * loop with scored moves, round tracking, rules list, and move submission.
 */
export function GameStepPanel({
  step,
  tutor,
  largeText,
  reducedChoices,
  awaitingNext,
  pickMode,
  onAnswer,
}: GameStepPanelProps) {
  const t = useTranslations("learner.lesson.game");
  const [selectedIndex, setSelectedIndex] = React.useState<number | null>(null);
  const [movesAttempted, setMovesAttempted] = React.useState(0);

  React.useEffect(() => {
    setSelectedIndex(null);
    setMovesAttempted(0);
  }, [step.id]);

  const round = step.gameRound;
  const allChoices = step.choices ?? [];
  const visibleIndices =
    reducedChoices && Array.isArray(step.reduced) && step.reduced.length > 0
      ? step.reduced.filter((idx) => idx >= 0 && idx < allChoices.length)
      : allChoices.map((_, idx) => idx);

  function handleMoveSubmit() {
    if (selectedIndex === null || awaitingNext) return;
    const nextAttempts = movesAttempted + 1;
    setMovesAttempted(nextAttempts);
    onAnswer(
      {
        choiceIndex: selectedIndex,
        gameMove: {
          mechanic: round?.mechanic ?? "match_pair",
          roundNumber: round?.roundNumber ?? 1,
          totalRounds: round?.totalRounds ?? 1,
          attemptCount: nextAttempts,
        },
      },
      pickMode,
    );
  }

  return (
    <section
      data-testid="lesson-game-panel"
      aria-label={step.title ?? t("panelLabel")}
      className="space-y-4 rounded-2xl border border-default bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-block rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-muted">
            {round ? t("roundOf", { current: round.roundNumber, total: round.totalRounds }) : t("round")}
          </span>
          <h3 className={`mt-1 font-heading font-bold text-ink ${largeText ? "text-xl" : "text-lg"}`}>
            {round?.goalLabel ?? step.title ?? t("challenge")}
          </h3>
        </div>
        <div
          data-testid="game-moves-counter"
          className="rounded-xl border border-default bg-surface px-3 py-1 text-xs font-bold text-ink"
        >
          {t("movesTried", { count: movesAttempted })}
          {round?.scoreTarget ? ` · ${t("target", { target: round.scoreTarget })}` : ""}
        </div>
      </div>

      {round?.rules?.length ? (
        <ul data-testid="game-rules-list" className="list-disc space-y-1 pl-5 text-sm text-muted">
          {round.rules.map((rule, idx) => (
            <li key={`${step.id}-rule-${idx}`}>{rule}</li>
          ))}
        </ul>
      ) : null}

      {step.visual ? (
        <StepVisualView
          visual={step.visual}
          tutor={tutor}
          revealClues={awaitingNext}
          largeText={largeText}
        />
      ) : null}

      <div
        role="radiogroup"
        aria-label={t("tiles")}
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
      >
        {visibleIndices.map((choiceIdx) => {
          const choice = allChoices[choiceIdx];
          if (!choice) return null;
          const isSelected = selectedIndex === choiceIdx;
          return (
            <button
              key={`${step.id}-tile-${choiceIdx}`}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={awaitingNext}
              data-testid={`game-move-tile-${choiceIdx}`}
              onClick={() => setSelectedIndex(choiceIdx)}
              className={`rounded-xl border px-4 py-3 text-left font-bold transition-colors ${
                largeText ? "text-lg" : "text-base"
              } ${
                isSelected
                  ? "border-action bg-action/10 text-ink"
                  : "border-default bg-surface text-ink hover:bg-card"
              }`}
            >
              {choice.e ? <span aria-hidden="true" className="mr-2">{choice.e}</span> : null}
              {choice.t}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-1">
        <span className="text-xs text-muted">{t("noTimer")}</span>
        <button
          type="button"
          data-testid="game-submit-move"
          disabled={selectedIndex === null || awaitingNext}
          onClick={handleMoveSubmit}
          className="rounded-xl bg-action px-4 py-2 text-sm font-bold text-[var(--action-fg)] disabled:opacity-40"
        >
          {t("playMove")}
        </button>
      </div>
    </section>
  );
}
