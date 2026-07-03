"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

export interface MasteryMeterProps {
  /** 0–100 running estimate. */
  pct: number;
  /** Points gained this session (masteryEst − masteryStart). */
  delta: number;
  /** Caller-resolved label: mastery / masteryFeeling (Harmony) / masteryHomework. */
  label: string;
  color: string;
  /** confidenceGoal accommodation: de-emphasize the number, target steadiness. */
  confidenceGoal?: boolean;
}

export function MasteryMeter({ pct, delta, label, color, confidenceGoal }: MasteryMeterProps) {
  const t = useTranslations("learner.lesson");
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <section className={cn("rounded-[18px] border border-subtle bg-white p-4 shadow-card", confidenceGoal && "opacity-80")}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[12.5px] font-extrabold text-muted">{label}</div>
        {delta > 0 && !confidenceGoal && (
          <span className="whitespace-nowrap rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
            {t("masteryUpToday", { points: Math.round(delta) })}
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-label={label}
        aria-valuetext={`${value}%`}
        className="mt-2.5 h-3 overflow-hidden rounded-pill bg-slate-100"
      >
        <div
          className="h-full rounded-pill motion-safe:transition-[width] motion-safe:duration-slow motion-safe:ease-out"
          style={{ width: `${value}%`, background: color }}
        />
      </div>
      <div className="mt-1.5 text-[11.5px] font-bold text-muted-faint" aria-hidden>
        {value}%
      </div>
      {confidenceGoal && <p className="mt-1 text-[11.5px] font-bold leading-snug text-muted">{t("masteryConfidence")}</p>}
    </section>
  );
}
