"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { LESSON_STAGES, type TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { tutorInk } from "./identity";

export interface LessonRoadmapProps {
  currentIndex: number;
  tutor: TutorShellIdentity;
  variant: "rail" | "chips";
}

/**
 * The six-stage lesson roadmap. Done = ✓ emerald, current = tutor tint +
 * pulse (motion-safe only), upcoming = slate. Never color-only: done stages
 * carry a ✓ glyph and every item has a state-bearing aria-label. The rail
 * variant also carries each stage's plan line (design `stagePlan`, canonical
 * copy in `ALL_TUTORS_STAGE_PLAN` from `@aivo/content-pack/lessons`).
 */
export function LessonRoadmap({ currentIndex, tutor, variant }: LessonRoadmapProps) {
  const t = useTranslations("learner.lesson");

  const items = LESSON_STAGES.map((stage, i) => {
    const label = t(`stages.${stage}`);
    const plan = t(`stagePlan.${stage}`);
    const state: "done" | "current" | "upcoming" = i < currentIndex ? "done" : i === currentIndex ? "current" : "upcoming";
    const aria =
      state === "done"
        ? t("a11y.stageDone", { stage: label })
        : state === "current"
          ? t("a11y.stageCurrent", { stage: label })
          : t("a11y.stageUpcoming", { stage: label });
    return { stage, label, plan, state, aria };
  });

  // W2 §4.3: done = ✓ on soft emerald · current = numbered violet circle ·
  // upcoming = numbered warm idle circle.
  const dot = (state: "done" | "current" | "upcoming", index: number) =>
    state === "done" ? (
      <span
        className="grid size-6 shrink-0 place-items-center rounded-full"
        style={{ background: "var(--session-saved-bg, #D1FAE5)", color: "var(--session-saved-fg, #047857)" }}
        aria-hidden
      >
        <Check className="size-3.5" strokeWidth={3.5} />
      </span>
    ) : state === "current" ? (
      <span
        className="grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white"
        style={{ background: "var(--aivo-primary, #7C3AED)" }}
        aria-hidden
      >
        {index + 1}
      </span>
    ) : (
      <span
        className="grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-extrabold"
        style={{ background: "var(--learner-warm-card-border, #EFE8DF)", color: "var(--learner-warm-ink-soft, #6B6459)" }}
        aria-hidden
      >
        {index + 1}
      </span>
    );

  if (variant === "chips") {
    return (
      <ol
        data-testid="lesson-roadmap"
        aria-label={t("a11y.roadmap")}
        className="flex gap-2 overflow-x-auto py-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map(({ stage, label, state, aria }, i) => (
          <li key={stage} aria-label={aria} aria-current={state === "current" ? "step" : undefined} className="shrink-0">
            <span
              className={cn(
                "inline-flex min-h-[36px] items-center gap-1.5 rounded-pill border px-3 py-1.5 text-[12px] font-extrabold",
                state === "done" && "border-emerald-200 bg-emerald-50 text-emerald-700",
                // Upcoming stays visually quiet through weight + the plain
                // pill, but its ink is AA-legible: muted-faint at 12px bold
                // is 3.5:1 — a stage a learner cannot read is not "coming
                // up", it's missing.
                state === "upcoming" && "border-subtle bg-white text-muted",
              )}
              style={state === "current" ? { background: tutor.tint, borderColor: tutor.border, color: tutorInk(tutor) } : undefined}
              aria-hidden
            >
              {state === "done" && <Check className="size-3.5" strokeWidth={3.5} />}
              {state === "current" && (
                <span className="size-2 rounded-full motion-safe:animate-pulse-soft" style={{ background: tutor.color }} />
              )}
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>
    );
  }

  // W2 §4.3 side rail: "My lesson" header, name-only rows, stage footer.
  const currentNumber = Math.min(currentIndex + 1, items.length);
  return (
    <nav data-testid="lesson-roadmap" aria-label={t("a11y.roadmap")} className="rounded-[18px] border border-subtle bg-[#FCFAF7] p-3 shadow-card">
      <div
        className="mb-2 px-1 text-[10.5px] font-extrabold uppercase tracking-[0.06em]"
        style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}
      >
        {t("myLesson")}
      </div>
      <ol className="space-y-1">
        {items.map(({ stage, label, state, aria }, i) => (
          <li
            key={stage}
            aria-label={aria}
            aria-current={state === "current" ? "step" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-[12px] px-2 py-1.5",
              state === "done" && "text-emerald-700",
              state === "upcoming" && "text-muted",
            )}
            style={
              state === "current"
                ? { background: "var(--brand-wash, #F3EEFE)", color: "var(--brand-800, #5B21B6)" }
                : undefined
            }
          >
            {dot(state, i)}
            <span className={cn("min-w-0 truncate text-[12.5px]", state === "current" ? "font-extrabold" : "font-bold")} aria-hidden>
              {label}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-2 px-1 text-[11px] font-bold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
        {t("stageOf", { current: currentNumber, total: items.length })}
      </div>
    </nav>
  );
}
