"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { LessonStage, TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

export interface CoachDockProps {
  tutor: TutorShellIdentity;
  mode: "lesson" | "homework";
  stage: LessonStage;
  /** Show-me rung text from the server ladder, once revealed. */
  showMeText: string | null;
  encouragement: string | null;
  /** Ladder progress for the current step. */
  hintsTotal: number;
  hintsShown: number;
  hasAnotherWay: boolean;
  anotherWayShown: boolean;
  /** Whether the step has a determinable answer the ladder can show. */
  canShowMe: boolean;
  /** Advance the server "I'm stuck" ladder one rung. */
  onLadder: () => void;
}

type RungState = "done" | "current" | "locked";

/**
 * Cloud Coach presence (design handoff): the coach character, an
 * `aria-live` speech bubble, and the explicit three-rung "I'm stuck"
 * ladder — a hint → a strategy → show me — with progressive unlock. All
 * rungs drive the SAME server ladder (`nextStuckSupport`); the chips are
 * a truthful view of where that ladder stands, never a parallel one.
 */
export function CoachDock({
  tutor,
  mode,
  stage,
  showMeText,
  encouragement,
  hintsTotal,
  hintsShown,
  hasAnotherWay,
  anotherWayShown,
  canShowMe,
  onLadder,
}: CoachDockProps) {
  const t = useTranslations("learner.lesson");

  const hintDone = hintsTotal === 0 || hintsShown >= hintsTotal;
  const strategyDone = !hasAnotherWay || anotherWayShown;
  const rungs: Array<{ key: string; label: string; state: RungState }> = [];
  if (hintsTotal > 0) {
    rungs.push({
      key: "hint",
      label: t("ladderHint"),
      state: hintDone ? "done" : "current",
    });
  }
  if (hasAnotherWay) {
    rungs.push({
      key: "strategy",
      label: t("ladderStrategy"),
      state: strategyDone ? "done" : hintDone ? "current" : "locked",
    });
  }
  if (canShowMe) {
    rungs.push({
      key: "showMe",
      label: t("ladderShowMe"),
      state: showMeText ? "done" : hintDone && strategyDone ? "current" : "locked",
    });
  }

  const bubble =
    showMeText ??
    encouragement ??
    (mode === "homework" ? t("homeworkCoach") : t(`coach.${stage}`));

  return (
    <div className="mt-5 flex items-end gap-3">
      <div className="flex shrink-0 flex-col items-center gap-0.5">
        <img
          src="/assets/cloud-coach.png"
          alt=""
          aria-hidden
          className="h-14 w-auto motion-safe:animate-floaty"
        />
        <span className="font-heading text-[11.5px] font-semibold text-ink">
          {tutor.name} <span aria-hidden>{tutor.emoji}</span>
        </span>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div
          aria-live="polite"
          className="max-w-prose rounded-[4px_16px_16px_16px] border bg-white px-4 py-2.5 text-[13.5px] font-bold leading-relaxed text-ink shadow-card"
          style={{ borderColor: tutor.border }}
        >
          {bubble}
        </div>
        {rungs.length > 0 && (
          <div role="group" aria-label={t("imStuck")} className="flex flex-wrap items-center gap-1.5">
            {rungs.map((rung) => {
              const enabled = rung.state === "current";
              return (
                <button
                  key={rung.key}
                  type="button"
                  disabled={!enabled}
                  onClick={onLadder}
                  aria-label={
                    rung.state === "done"
                      ? t("a11y.ladderUsed", { rung: rung.label })
                      : rung.state === "locked"
                        ? t("a11y.ladderLocked", { rung: rung.label })
                        : rung.label
                  }
                  className={cn(
                    "inline-flex min-h-[44px] items-center gap-1 rounded-pill px-3.5 text-[12.5px] font-extrabold transition",
                    FOCUS_RING,
                    rung.state === "done" && "bg-surface text-muted",
                    rung.state === "current" && "shadow-card",
                    rung.state === "locked" && "cursor-not-allowed bg-surface text-muted-faint opacity-60",
                  )}
                  style={
                    rung.state === "current"
                      ? { background: tutor.tint, color: tutor.color, ...ringStyle(tutor.color) }
                      : ringStyle(tutor.color)
                  }
                >
                  {rung.state === "done" && <span aria-hidden>✓</span>}
                  {rung.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
