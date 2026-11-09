"use client";

/**
 * BrainBuildProgress — the 7-segment explanatory stepper (doc 06 §7, board H1).
 *
 * Truth rules (CI-enforced):
 *   • NEVER a numeric percentage — segments are equal-width flex items, progress text is only
 *     "Step N of 7" (guarded by `storyboardTruthProblems` + the DOM-scan test).
 *   • The active live segment renders a shimmer + the text "in progress…" (indeterminate — exact
 *     progress is unknown); reduced motion swaps the shimmer for a static chip.
 *   • `role="progressbar"` with `aria-valuetext="Step N of 7 — {stage title}"` (doc 08).
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import styles from "./BrainExperience.module.css";
import type { StoryboardStage, WatchMode } from "@/lib/brain-clone";

export interface BrainBuildProgressProps {
  stages: StoryboardStage[];
  completedStageCount: number;
  /** 1-based index of the active (indeterminate) stage; undefined when none is active. */
  activeIndex?: number;
  mode: WatchMode;
  reducedMotion?: boolean;
  /** True when rendered on the dark hero panel (adjusts contrast tokens). */
  onDark?: boolean;
}

export function BrainBuildProgress({
  stages,
  completedStageCount,
  activeIndex,
  mode,
  reducedMotion = false,
  onDark = true,
}: BrainBuildProgressProps) {
  const t = useTranslations("parent.learnerProfile.brain.story");
  const total = stages.length;
  const currentIndex = activeIndex ?? Math.min(completedStageCount + (mode === "live" ? 1 : 0), total);
  const shownStep = Math.max(1, Math.min(currentIndex || completedStageCount, total));
  const currentTitle = stages[shownStep - 1]?.title ?? "";

  return (
    <div>
      <div
        role="progressbar"
        aria-label={t("warm.step", { step: shownStep, total })}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={shownStep}
        aria-valuetext={`${t("warm.step", { step: shownStep, total })} — ${currentTitle}`}
        className="flex items-center gap-1.5"
      >
        {stages.map((s) => {
          const done = s.index <= completedStageCount;
          const isActive = activeIndex != null && s.index === activeIndex;
          return (
            <div
              key={s.id}
              title={s.title}
              className={`h-1.5 flex-1 overflow-hidden rounded-sm ${
                done
                  ? "bg-action"
                  : isActive
                    ? onDark
                      ? "bg-white/40"
                      : "bg-action/30"
                    : onDark
                      ? "bg-white/[.18]"
                      : "bg-surface-hover"
              }`}
            >
              {isActive && !reducedMotion && (
                <div
                  className={`${styles.indeterminate} h-full w-full rounded-sm`}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs font-bold ${onDark ? "text-white/80" : "text-muted"}`}>
          {t("warm.step", { step: shownStep, total })}
          {activeIndex != null && (
            <span className={onDark ? "ml-2 text-white/60" : "ml-2 text-muted"}>
              {currentTitle} — {t("warm.inProgress")}
            </span>
          )}
        </span>
        {mode === "live" && (
          <span className={`text-xs ${onDark ? "text-white/60" : "text-muted"}`}>
            {t("warm.liveNote")}
          </span>
        )}
      </div>
    </div>
  );
}

export default BrainBuildProgress;
