"use client";

/**
 * TaskSizeChip (#4) and ConfidenceChip (#5).
 *
 * Two chips that exist to keep two promises the journey makes everywhere:
 *   • effort is a SIZE, never minutes and never a countdown;
 *   • confidence is WORDS, never a bare percentage.
 * Both refuse to render when the underlying value is unknown, rather than
 * guessing a reassuring one.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ConfidenceWord, TaskSize } from "@/lib/journey/status-grammar";
import { cn } from "@/lib/cn";

export function TaskSizeChip({ size, className }: { size: TaskSize | null; className?: string }) {
  const t = useTranslations("parent.journey.effort");
  if (!size) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md bg-journey-effort-bg px-2 py-0.5 text-xs font-extrabold text-journey-effort-fg",
        className,
      )}
      data-task-size={size}
    >
      {t(size)}
    </span>
  );
}

export function ConfidenceChip({ word, className }: { word: ConfidenceWord | null; className?: string }) {
  const t = useTranslations("parent.journey.confidence");
  if (!word) return null;
  const tone =
    word === "high"
      ? "bg-journey-status-complete-bg text-journey-status-complete-fg border-journey-status-complete-border"
      : word === "check_wording"
        ? "bg-journey-status-decision-bg text-journey-status-decision-fg border-journey-status-decision-border"
        : "bg-journey-status-waiting-bg text-journey-status-waiting-fg border-journey-status-waiting-border";
  return (
    <span
      className={cn("inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-extrabold", tone, className)}
      data-confidence={word}
    >
      {t(word)}
    </span>
  );
}
