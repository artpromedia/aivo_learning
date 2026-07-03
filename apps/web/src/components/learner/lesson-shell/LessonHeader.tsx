"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, Shield } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

export interface LessonHeaderProps {
  tutor: TutorShellIdentity;
  lessonTitle: string | null;
  /** Roadmap stage index 0–5. */
  stageIndex: number;
  /** Minutes left on the weekly pool, only when the caller wants the chip shown. */
  minutesLeft: number | null;
  onExit: () => void;
  exiting?: boolean;
}

/** Sticky shell header: back · tutor chip · title · stage pill · Safe Space. */
export function LessonHeader({ tutor, lessonTitle, stageIndex, minutesLeft, onExit, exiting }: LessonHeaderProps) {
  const t = useTranslations("learner.lesson");
  return (
    <header className="sticky top-0 z-30 border-b border-subtle bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-4 py-2.5 lg:px-6">
        <button
          type="button"
          onClick={onExit}
          disabled={exiting}
          aria-label={t("a11y.exitLesson")}
          className={cn("grid size-11 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/5 disabled:opacity-60", FOCUS_RING)}
          style={ringStyle(tutor.color)}
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <span
          className="grid size-11 shrink-0 place-items-center rounded-[14px] text-[22px]"
          style={{ background: tutor.tint, border: `1px solid ${tutor.border}` }}
          aria-hidden
        >
          {tutor.emoji}
        </span>
        <div className="min-w-0">
          <div className="truncate text-sm font-extrabold" style={{ color: tutor.color }}>
            {tutor.name}
            {tutor.subject ? ` · ${tutor.subject}` : ""}
          </div>
          {lessonTitle && (
            /* Lesson title hides on phone (specs/04 §3). */
            <div className="hidden truncate text-[12.5px] text-muted-faint sm:block">{lessonTitle}</div>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {minutesLeft != null && (
            <span role="status" className="whitespace-nowrap rounded-pill bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">
              {t("minutesLeftWeek", { minutes: minutesLeft })}
            </span>
          )}
          <span
            className="hidden whitespace-nowrap rounded-pill px-3 py-1 text-[11.5px] font-extrabold md:inline-block"
            style={{ background: tutor.tint, color: tutor.color }}
          >
            {t("stageOf", { current: stageIndex + 1, total: 6 })}
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-pill bg-emerald-50 px-3 py-1 text-[11.5px] font-extrabold text-emerald-700">
            <Shield className="size-3" aria-hidden /> {t("safeSpace")}
          </span>
        </div>
      </div>
    </header>
  );
}
