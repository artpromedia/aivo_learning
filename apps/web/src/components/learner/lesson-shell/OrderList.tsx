"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";
import type { AnswerReveal, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { FOCUS_RING, ringStyle } from "./identity";

export interface OrderListProps {
  step: ClientStep;
  phase: StepPhase;
  awaitingNext: boolean;
  /**
   * The server's solve-together reveal (`AnswerResponse.reveal`), read only
   * in the `support` phase. `step.answer` is never on the wire (A06), so
   * `reveal.order` is the ONLY source for the right-order list.
   */
  reveal?: AnswerReveal | null;
  tutor: TutorShellIdentity;
  largeText: boolean;
  onSubmit: (order: number[]) => void;
  /** Fired when a pick is ADDED (0-based position in the sequence). */
  onPick?: (position: number) => void;
}

/**
 * Tap-to-place sequencing — NO drag anywhere (specs/04 §2). Tapping items
 * builds the sequence with numbered badges; a full sequence submits even if
 * wrong (the server decides). Wrong verdicts gently auto-reset after 1.4s.
 */
export function OrderList({ step, phase, awaitingNext, reveal, tutor, largeText, onSubmit, onPick }: OrderListProps) {
  const t = useTranslations("learner.lesson");
  const items = step.items ?? [];
  const [picks, setPicks] = React.useState<number[]>([]);
  const submittedRef = React.useRef(false);

  // Full sequence → submit once (server-decided verdict, right or wrong).
  React.useEffect(() => {
    if (items.length > 0 && picks.length === items.length && !submittedRef.current && !awaitingNext) {
      submittedRef.current = true;
      onSubmit(picks);
    }
  }, [awaitingNext, items.length, onSubmit, picks]);

  // Gentle auto-reset 1.4s after a wrong verdict so the learner can retry.
  React.useEffect(() => {
    if (phase !== "wrong") return;
    const timer = setTimeout(() => {
      setPicks([]);
      submittedRef.current = false;
    }, 1400);
    return () => clearTimeout(timer);
  }, [phase]);

  const reset = () => {
    setPicks([]);
    submittedRef.current = false;
  };

  const toggle = (index: number) => {
    if (awaitingNext) return;
    setPicks((prev) => {
      if (prev.includes(index)) return prev.filter((p) => p !== index);
      onPick?.(prev.length);
      return [...prev, index];
    });
  };

  const support = phase === "support";
  const revealOrder = support && reveal?.order?.length ? reveal.order : null;

  return (
    <div className="space-y-3">
      <p className="text-[12.5px] font-extrabold text-muted">{t("tapToPlace")}</p>
      <div role="group" aria-label={t("tapToPlace")} className="grid grid-cols-1 gap-2.5">
        {items.map((item, index) => {
          const pos = picks.indexOf(index);
          const placed = pos >= 0;
          return (
            <button
              key={`${index}-${item.t}`}
              type="button"
              disabled={awaitingNext}
              aria-pressed={placed}
              onClick={() => toggle(index)}
              className={cn(
                "flex items-center gap-3 rounded-[16px] border-[2.5px] px-4 py-3 text-left font-heading font-semibold text-ink transition disabled:cursor-not-allowed",
                largeText ? "min-h-[64px] text-[17px]" : "min-h-[56px] text-[15.5px]",
                FOCUS_RING,
                placed ? "bg-white" : "border-[#EFEAFA] bg-white hover:border-primary-light",
              )}
              style={{ ...ringStyle(tutor.color), ...(placed ? { borderColor: tutor.color } : undefined) }}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-extrabold",
                  !placed && "border-2 border-slate-200 bg-slate-50 text-transparent",
                )}
                style={placed ? { background: tutor.color, color: "#fff" } : undefined}
                aria-hidden
              >
                {placed ? pos + 1 : ""}
              </span>
              {placed && <span className="sr-only">{pos + 1}.</span>}
              {item.e && (
                <span className="text-[20px]" aria-hidden>
                  {item.e}
                </span>
              )}
              <span className="flex-1">{item.t}</span>
            </button>
          );
        })}
      </div>

      {!awaitingNext && picks.length > 0 && (
        <button
          type="button"
          onClick={reset}
          className={cn(
            "inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-subtle bg-white px-4 py-2 text-[12.5px] font-extrabold text-muted hover:bg-surface focus-visible:ring-primary",
            FOCUS_RING,
          )}
        >
          <RotateCcw className="size-3.5" aria-hidden /> {t("resetOrder")}
        </button>
      )}

      {revealOrder && (
        <div className="rounded-[14px] border border-cyan-200 bg-cyan-50 px-3.5 py-3">
          <div className="text-[11.5px] font-extrabold uppercase tracking-wide text-cyan-700">{t("orderReveal")}</div>
          <ol className="mt-1.5 space-y-1">
            {revealOrder.map((itemIndex, pos) => (
              <li key={`${pos}-${itemIndex}`} className="text-[13.5px] font-bold text-cyan-900">
                {pos + 1}. {items[itemIndex]?.e ? <span aria-hidden>{items[itemIndex]?.e} </span> : null}
                {items[itemIndex]?.t}
              </li>
            ))}
          </ol>
        </div>
      )}

      {(phase === "right" || support) && step.runLine && (
        <div className="rounded-[12px] bg-slate-900 px-4 py-3 font-mono text-[13px] leading-relaxed text-emerald-300 motion-safe:animate-pop-in">
          {step.runLine}
        </div>
      )}
    </div>
  );
}
