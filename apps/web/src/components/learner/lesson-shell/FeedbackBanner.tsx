"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";

/**
 * Verdict banner: right = emerald 🎉 (+star pop) · wrong = amber 🌱 with a
 * try-again affordance · support = cyan 🤝 "Let's solve it together" ·
 * accepted = violet 💜. Polite live region (role="status").
 */
export function FeedbackBanner({ phase, text }: { phase: StepPhase; text: string | null }) {
  const t = useTranslations("learner.lesson");
  if (phase === "idle" || !text) return null;

  const styles: Record<Exclude<StepPhase, "idle">, { cls: string; emoji: string }> = {
    right: { cls: "border-emerald-200 bg-emerald-50 text-emerald-900", emoji: "🎉" },
    wrong: { cls: "border-amber-200 bg-amber-50 text-amber-900", emoji: "🌱" },
    support: { cls: "border-cyan-200 bg-cyan-50 text-cyan-900", emoji: "🤝" },
    accepted: { cls: "border-violet-200 bg-violet-50 text-violet-900", emoji: "💜" },
  };
  const { cls, emoji } = styles[phase];

  return (
    <div role="status" className={cn("flex items-start gap-3 rounded-[16px] border px-4 py-3.5 motion-safe:animate-pop-in", cls)}>
      <span className="text-[20px] leading-none" aria-hidden>
        {emoji}
      </span>
      <div className="min-w-0 flex-1">
        {phase === "support" && (
          <div className="text-[11.5px] font-extrabold uppercase tracking-wide text-cyan-700">{t("solveTogether")}</div>
        )}
        <p className="text-[14.5px] font-bold leading-relaxed">{text}</p>
        {phase === "wrong" && (
          <div className="mt-1 inline-flex items-center gap-1 text-[12px] font-extrabold text-amber-700">
            <span aria-hidden>↻</span> {t("tryAgain")}
          </div>
        )}
      </div>
      {phase === "right" && (
        <span className="text-[22px] leading-none motion-safe:animate-pop-in" aria-hidden>
          ⭐
        </span>
      )}
    </div>
  );
}
