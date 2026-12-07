"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { applyWordPrediction, predictWords } from "@/lib/a11y/wordPrediction";
import { useLearnerAccessTarget } from "./LearnerAccessInputProvider";

export interface WordPredictionBarProps {
  value: string;
  onChange: (nextValue: string) => void;
  /** Optional prompt/choice text to prioritize relevant words. */
  contextText?: string | null;
  disabled?: boolean;
  idPrefix?: string;
  className?: string;
}

function PredictionChip({
  id,
  word,
  disabled,
  onPick,
}: {
  id: string;
  word: string;
  disabled?: boolean;
  onPick: () => void;
}) {
  const access = useLearnerAccessTarget(id, word, onPick, !disabled);
  return (
    <button
      ref={access.ref}
      type="button"
      disabled={disabled}
      data-testid={`word-prediction-${word.toLowerCase()}`}
      data-aac-highlighted={access.isHighlighted ? "true" : undefined}
      onClick={onPick}
      className={cn(
        "min-h-[44px] rounded-md border border-default bg-card px-3 py-1.5 text-sm font-bold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 disabled:opacity-50",
        access.isHighlighted && "ring-2 ring-action ring-offset-2",
      )}
    >
      {word}
    </button>
  );
}

/**
 * Accessible word-prediction bar for typed learner answers (AT7 / AG5).
 * Every suggestion is a large, switch-scannable and dwell-selectable chip.
 */
export function WordPredictionBar({
  value,
  onChange,
  contextText,
  disabled = false,
  idPrefix = "wp",
  className,
}: WordPredictionBarProps) {
  const locale = useLocale();
  const t = useTranslations("learner.lesson");
  const suggestions = React.useMemo(
    () => predictWords(value, { contextText, locale, limit: 5 }),
    [value, contextText, locale],
  );

  if (suggestions.length === 0) return null;

  return (
    <div
      role="region"
      aria-label={t("wordPrediction.label")}
      data-testid="word-prediction-bar"
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      <span className="text-xs font-semibold text-ink-soft">
        {t("wordPrediction.label")}
      </span>
      {suggestions.map((word) => (
        <PredictionChip
          key={word}
          id={`${idPrefix}-${word.toLowerCase()}`}
          word={word}
          disabled={disabled}
          onPick={() => onChange(applyWordPrediction(value, word))}
        />
      ))}
    </div>
  );
}
