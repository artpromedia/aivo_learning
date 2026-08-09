"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { LESSON_STAGES, type TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";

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

  const dot = (state: "done" | "current" | "upcoming") =>
    state === "done" ? (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-500" aria-hidden>
        <Check className="size-3.5 text-white" strokeWidth={3.5} />
      </span>
    ) : state === "current" ? (
      <span
        className="size-6 shrink-0 rounded-full border-[3px] border-white shadow-sm motion-safe:animate-pulse-soft"
        style={{ background: tutor.color }}
        aria-hidden
      />
    ) : (
      <span className="size-6 shrink-0 rounded-full border-2 border-slate-200 bg-slate-100" aria-hidden />
    );

  if (variant === "chips") {
    return (
      <ol aria-label={t("a11y.roadmap")} className="flex gap-2 overflow-x-auto py-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map(({ stage, label, state, aria }, i) => (
          <li key={stage} aria-label={aria} aria-current={state === "current" ? "step" : undefined} className="shrink-0">
            <span
              className={cn(
                "inline-flex min-h-[36px] items-center gap-1.5 rounded-pill border px-3 py-1.5 text-[12px] font-extrabold",
                state === "done" && "border-emerald-200 bg-emerald-50 text-emerald-700",
                state === "upcoming" && "border-subtle bg-white text-muted-faint",
              )}
              style={state === "current" ? { background: tutor.tint, borderColor: tutor.border, color: tutor.color } : undefined}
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

  return (
    <ol aria-label={t("a11y.roadmap")} className="space-y-1.5 rounded-[18px] border border-subtle bg-white p-3 shadow-card">
      {items.map(({ stage, label, plan, state, aria }) => (
        <li
          key={stage}
          aria-label={aria}
          aria-current={state === "current" ? "step" : undefined}
          className={cn(
            "flex items-center gap-2.5 rounded-[14px] border border-transparent px-2.5 py-2",
            state === "done" && "text-emerald-700",
            state === "upcoming" && "text-muted-faint",
          )}
          style={state === "current" ? { background: tutor.tint, borderColor: tutor.border, color: tutor.color } : undefined}
        >
          {dot(state)}
          <span className="min-w-0" aria-hidden>
            <span className="block text-[13px] font-extrabold">{label}</span>
            <span className={cn("block text-[11.5px] font-semibold leading-snug", state === "current" ? "opacity-80" : "text-muted-faint")}>
              {plan}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
