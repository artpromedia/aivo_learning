"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

export interface HintPanelProps {
  hints: string[];
  anotherWay: string | null;
  encouragement: string | null;
  /** The show-me rung's worked support (never a bare answer) — teal 🧭. */
  showMe?: string | null;
}

/** Revealed scaffolds: amber 💡 hints, cyan 🔄 another-way, violet cheer. */
export function HintPanel({ hints, anotherWay, encouragement, showMe }: HintPanelProps) {
  const t = useTranslations("learner.lesson");
  if (hints.length === 0 && !anotherWay && !encouragement && !showMe) return null;
  return (
    <div className="space-y-2.5" aria-live="polite">
      {hints.map((hint, i) => (
        <div key={`${i}-${hint}`} className="flex items-start gap-2.5 rounded-[14px] border border-amber-200 bg-amber-50 px-3.5 py-3">
          <span className="text-[18px] leading-none" aria-hidden>
            💡
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-amber-700">
              {t("hint")} {i + 1}
            </div>
            <p className="text-[13.5px] font-semibold leading-relaxed text-amber-900">{hint}</p>
          </div>
        </div>
      ))}
      {anotherWay && (
        <div className="flex items-start gap-2.5 rounded-[14px] border border-cyan-200 bg-cyan-50 px-3.5 py-3">
          <span className="text-[18px] leading-none" aria-hidden>
            🔄
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-cyan-700">{t("anotherWay")}</div>
            <p className="text-[13.5px] font-semibold leading-relaxed text-cyan-900">{anotherWay}</p>
          </div>
        </div>
      )}
      {showMe && (
        <div className="flex items-start gap-2.5 rounded-[14px] border border-teal-200 bg-teal-50 px-3.5 py-3">
          <span className="text-[18px] leading-none" aria-hidden>
            🧭
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-teal-700">{t("showMe")}</div>
            <p className="text-[13.5px] font-semibold leading-relaxed text-teal-900">{showMe}</p>
          </div>
        </div>
      )}
      {encouragement && (
        <div className="flex items-start gap-2.5 rounded-[14px] border border-violet-200 bg-violet-50 px-3.5 py-3">
          <span className="text-[18px] leading-none" aria-hidden>
            💜
          </span>
          <p className="text-[13.5px] font-semibold leading-relaxed text-violet-900">{encouragement}</p>
        </div>
      )}
    </div>
  );
}
