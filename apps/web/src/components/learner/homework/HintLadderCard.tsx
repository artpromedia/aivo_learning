"use client";

/**
 * W3 §5.11/§6, restyled for design handoff D10 board 4a: the homework help
 * ladder card, rendered STRICTLY from the shared contract
 * (`ladderForProblem`). Each rung's `kind` is rendered truthfully:
 *   reread      the problem's OWN text re-presented larger (+ read-aloud);
 *   prompt      the authored subject-agnostic thinking prompt (i18n);
 *   scaffold    the assignment's REAL per-problem scaffolding line (a
 *               problem without one never reaches this rung, because the
 *               shared contract drops it);
 *   review_chat the review-together move: the button opens the real chat.
 *
 * THE LADDER NEVER CONTAINS AN ANSWER. The closed kind vocabulary is the
 * guardrail: this card renders kinds, it never invents hint text, and D10
 * restyles the card without touching that vocabulary. The four kinds are the
 * same four packages/lesson-shell publishes, and the rung header plus the
 * kind label are both visible so a learner knows how far up the ladder they
 * are and what kind of help they are looking at.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Volume2 } from "lucide-react";
import type { HomeworkHintStepSpec } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "@/components/learner/lesson-shell/identity";

export interface HintLadderCardProps {
  /** The steps really available for THIS problem (shared `ladderForProblem`). */
  steps: readonly HomeworkHintStepSpec[];
  /** 1-based display step (position within `steps`). */
  step: number;
  /** The problem's own text: the reread rung re-presents it, verbatim. */
  problemText: string;
  /** The problem's real scaffolding line (present iff the scaffold rung is). */
  scaffolding?: string;
  /** Real TTS for the reread rung; null hides the control (no dead buttons). */
  onReadAloud: (() => void) | null;
  onNext: () => void;
  /** Top of the ladder: open the contextual chat to review together. */
  onReview: () => void;
  onTryNow: () => void;
}

export function HintLadderCard({
  steps,
  step,
  problemText,
  scaffolding,
  onReadAloud,
  onNext,
  onReview,
  onTryNow,
}: HintLadderCardProps) {
  const t = useTranslations("homeworkHelper.ladder");
  const total = steps.length;
  const clamped = Math.min(Math.max(step, 1), total);
  const spec = steps[clamped - 1];
  const atTop = clamped >= total;

  return (
    <section
      // The region names the rung count, so a screen reader hears how far up
      // the ladder this is before the hint itself.
      aria-label={`${t("region")}, ${t("header", { n: clamped, total })}`}
      data-testid="homework-hint-ladder"
      data-hint-step={clamped}
      data-hint-kind={spec.kind}
      className="rounded-[18px] px-4 py-4"
      style={{ background: "#FFFBEB", border: "1.5px solid #FDE68A" }}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {/* Board 4a rung header: HELP n OF total, then the rung's own name. */}
        <span
          className="rounded-pill px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.06em]"
          style={{ background: "#FDE68A", color: "#713F12" }}
          data-testid="homework-hint-rung"
        >
          {t("header", { n: clamped, total })}
        </span>
        <span className="text-[12.5px] font-extrabold" style={{ color: "#8A5A00" }} data-testid="homework-hint-kind">
          {t(`steps.${spec.key}.name`)}
        </span>
        {/* FX09: what this rung DOES, in the learner's words. */}
        <span className="text-[11.5px] font-bold" style={{ color: "#8A5A00" }} data-testid="homework-hint-does">
          {t(`does.${spec.kind}`)}
        </span>
      </div>

      <div className="mt-2.5">
        {spec.kind === "reread" && (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold" style={{ color: "#713F12" }}>
                {t(`steps.${spec.key}.lead`)}
              </p>
              {/* The rung's content IS the problem, re-presented larger. */}
              <p
                className="mt-1 font-heading font-semibold"
                style={{
                  color: "#713F12",
                  fontFamily: "var(--learner-font-family, inherit)",
                  fontSize: "calc(19px * var(--learner-font-scale, 1))",
                  lineHeight: "var(--learner-line-height, 1.45)",
                  letterSpacing: "var(--learner-letter-spacing, normal)",
                }}
              >
                {problemText}
              </p>
            </div>
            {onReadAloud && (
              <button
                type="button"
                onClick={onReadAloud}
                aria-label={t("steps.readTogether.name")}
                className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-white", FOCUS_RING)}
                style={{ border: "1.5px solid #FDE68A", color: "#8A5A00" }}
              >
                <Volume2 className="size-4" aria-hidden />
              </button>
            )}
          </div>
        )}

        {spec.kind === "prompt" && (
          <p className="text-[13.5px] font-semibold leading-[1.55]" style={{ color: "#713F12" }}>
            {t(`steps.${spec.key}.prompt`)}
          </p>
        )}

        {spec.kind === "scaffold" && (
          <div>
            <p className="text-[12.5px] font-semibold" style={{ color: "#713F12" }}>
              {/* A parallel problem, never this one: named as such (FX09). */}
              <span data-testid="homework-hint-parallel">{t("parallelLead")}</span>
            </p>
            {/* The assignment's REAL scaffolding line, never invented here. */}
            <p className="mt-1 text-[13.5px] font-bold leading-[1.55]" style={{ color: "#713F12" }}>
              {scaffolding}
            </p>
          </div>
        )}

        {spec.kind === "review_chat" && (
          <p className="text-[13.5px] font-semibold leading-[1.55]" style={{ color: "#713F12" }}>
            {t(`steps.${spec.key}.prompt`)}
          </p>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={atTop ? onReview : onNext}
          className={cn(
            "inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-[12.5px] font-extrabold",
            FOCUS_RING,
          )}
          style={{ border: "1.5px solid #FDE68A", color: "#8A5A00" }}
        >
          {atTop ? t("last") : t("next")}
        </button>
        <button
          type="button"
          onClick={onTryNow}
          className={cn(
            "inline-flex min-h-11 items-center rounded-pill px-4 text-[12.5px] font-extrabold text-white",
            FOCUS_RING,
          )}
          style={{ background: "#B45309" }}
        >
          {t("tryNow")}
        </button>
      </div>
    </section>
  );
}
