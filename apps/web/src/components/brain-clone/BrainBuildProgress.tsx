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
  const total = stages.length;
  const currentIndex = activeIndex ?? Math.min(completedStageCount + (mode === "live" ? 1 : 0), total);
  const shownStep = Math.max(1, Math.min(currentIndex || completedStageCount, total));
  const currentTitle = stages[shownStep - 1]?.title ?? "";

  return (
    <div>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={shownStep}
        aria-valuetext={`Step ${shownStep} of ${total} — ${currentTitle}`}
        className="flex items-center gap-1.5"
      >
        {stages.map((s) => {
          const done = s.index <= completedStageCount;
          const isActive = activeIndex != null && s.index === activeIndex;
          return (
            <div
              key={s.id}
              title={s.title}
              className={`h-1.5 flex-1 overflow-hidden rounded-full ${
                done
                  ? "bg-emerald-400"
                  : isActive
                    ? onDark
                      ? "bg-white/40"
                      : "bg-primary/30"
                    : onDark
                      ? "bg-white/[.18]"
                      : "bg-slate-200"
              }`}
            >
              {isActive && !reducedMotion && (
                <div
                  className="h-full w-full rounded-full"
                  style={{
                    background:
                      "linear-gradient(90deg, transparent, rgba(255,255,255,.75), transparent)",
                    backgroundSize: "80px 100%",
                    backgroundRepeat: "no-repeat",
                    animation: "bc-shimmer 1.4s ease-in-out infinite",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className={`text-[11px] font-bold ${onDark ? "text-white/80" : "text-muted"}`}>
          Step {shownStep} of {total}
          {activeIndex != null && (
            <span className={onDark ? "ml-2 text-white/60" : "ml-2 text-muted-faint"}>
              {currentTitle} — in progress…
            </span>
          )}
        </span>
        {mode === "live" && (
          <span className={`text-[11px] ${onDark ? "text-white/60" : "text-muted-faint"}`}>
            Live — advances only when the build does.
          </span>
        )}
      </div>
    </div>
  );
}

export default BrainBuildProgress;
