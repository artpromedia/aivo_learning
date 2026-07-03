"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

export interface TeachPanelProps {
  step: Step;
  tutor: TutorShellIdentity;
  /** chunking accommodation: page one idea at a time with small-step dots. */
  chunking: boolean;
  largeText: boolean;
  awaitingNext: boolean;
  /** Final CTA — submits `{acknowledged: true}`. */
  onDone: () => void;
}

/** Teach-step card: title, words-of-the-day chips and paged/flowed chunks. */
export function TeachPanel({ step, tutor, chunking, largeText, awaitingNext, onDone }: TeachPanelProps) {
  const t = useTranslations("learner.lesson");
  const chunks = step.chunks ?? [];
  const [page, setPage] = React.useState(0);
  const paged = chunking && chunks.length > 1;
  const isLast = !paged || page >= chunks.length - 1;

  const bodyCls = cn("font-rounded font-semibold leading-relaxed text-ink", largeText ? "text-[17px]" : "text-[15px]");

  return (
    <div className="space-y-4">
      {step.title && <h3 className="font-heading text-[17px] font-bold text-ink">{step.title}</h3>}

      {!!step.vocab?.length && (
        <div>
          <div className="text-[11.5px] font-extrabold uppercase tracking-wide text-muted">{t("wordsOfDay")}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {step.vocab.map((word) => (
              <span
                key={word}
                className="rounded-pill px-3 py-1 text-[12.5px] font-extrabold"
                style={{ background: tutor.tint, color: tutor.color }}
              >
                {word}
              </span>
            ))}
          </div>
        </div>
      )}

      {paged ? (
        <div className="rounded-[16px] border border-subtle bg-surface px-4 py-4">
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] font-extrabold text-muted">{t("smallStep", { current: page + 1, total: chunks.length })}</span>
            <span className="flex gap-1" aria-hidden>
              {chunks.map((_, i) => (
                <span
                  key={i}
                  className={cn("size-2 rounded-full", i > page && "bg-slate-200")}
                  style={i <= page ? { background: tutor.color } : undefined}
                />
              ))}
            </span>
          </div>
          <p className={cn("mt-2.5", bodyCls)}>{chunks[page]}</p>
        </div>
      ) : (
        chunks.length > 0 && (
          <div className="space-y-2.5">
            {chunks.map((chunk, i) => (
              <p key={i} className={bodyCls}>
                {chunk}
              </p>
            ))}
          </div>
        )
      )}

      {isLast ? (
        <button
          type="button"
          disabled={awaitingNext}
          onClick={onDone}
          className={cn(
            "min-h-[52px] w-full rounded-[16px] font-heading text-[16px] font-bold text-white shadow-purple transition disabled:opacity-60 sm:w-auto sm:px-7",
            FOCUS_RING,
          )}
          style={{ background: tutor.color, ...ringStyle(tutor.color) }}
        >
          {t("letsTryIt")}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setPage((p) => Math.min(chunks.length - 1, p + 1))}
          className={cn(
            "min-h-[52px] w-full rounded-[16px] border-[2.5px] bg-white font-heading text-[16px] font-bold transition sm:w-auto sm:px-7",
            FOCUS_RING,
          )}
          style={{ borderColor: tutor.border, color: tutor.color, ...ringStyle(tutor.color) }}
        >
          {t("gotItNext")}
        </button>
      )}
    </div>
  );
}
