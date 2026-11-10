"use client";

import * as React from "react";
import { Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { CONTRAST_AA_NORMAL, TUTOR_THEMES, contrastRatio } from "@aivo/brand";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, PRIMARY_CTA_STYLE, ringStyle } from "./identity";
import { WorkedModelView } from "./WorkedModelView";
import { BridgeToolView } from "./BridgeToolView";

export interface TeachPanelProps {
  step: ClientStep;
  tutor: TutorShellIdentity;
  /** chunking accommodation: page one idea at a time with small-step dots. */
  chunking: boolean;
  largeText: boolean;
  awaitingNext: boolean;
  /** Speaks a fragment (a word-of-the-day chip). Omitted → no speech affordance. */
  onSpeak?: (text: string) => void;
  /** Final CTA — submits `{acknowledged: true}`. */
  onDone: () => void;
}

/**
 * Ink for the words-of-the-day chip label. The label is 12.5px extrabold —
 * small text, so it owes WCAG AA 4.5:1 against the chip's tutor tint, and
 * most raw tutor hues do not pay it (Sage's #10B981 on #ECFDF5 is 2.4:1).
 * `@aivo/brand`'s `accentInk` is exactly that hue darkened until it is legible
 * AS TEXT, and it is contrast-tested there; the raw color is kept whenever it
 * already passes, which is also what keeps high-contrast mode (#4C1D95 on
 * white) rendering its own compliant pair untouched.
 */
function vocabInk(tutor: TutorShellIdentity): string {
  if ((contrastRatio(tutor.color, tutor.tint) ?? 0) >= CONTRAST_AA_NORMAL) return tutor.color;
  const theme = (TUTOR_THEMES as Record<string, { accentInk: string } | undefined>)[tutor.slug];
  return theme?.accentInk ?? "#1F1B16";
}

/** Teach-step card: title, words-of-the-day chips and paged/flowed chunks. */
export function TeachPanel({ step, tutor, chunking, largeText, awaitingNext, onSpeak, onDone }: TeachPanelProps) {
  const t = useTranslations("learner.lesson");
  const chunks = step.chunks ?? [];
  const [page, setPage] = React.useState(0);
  // teaching-program/v1: a worked model steps through its own reasoning
  // beats (which ARE the chunks, as text); the CTA appears once the learner
  // has reached the conclusion. Clients without this renderer page the
  // chunks instead — the same instruction.
  const demo = step.teachingModel?.mode === "demonstration" ? step.teachingModel : null;
  const [modelDone, setModelDone] = React.useState(false);
  const paged = !demo && chunking && chunks.length > 1;
  const isLast = demo ? modelDone : !paged || page >= chunks.length - 1;
  const chipInk = vocabInk(tutor);

  const bodyCls = cn("font-rounded font-semibold leading-relaxed text-ink", largeText ? "text-lg" : "text-base");

  return (
    <div className="space-y-4">
      {step.title && <h3 className="font-heading text-lg font-bold text-ink">{step.title}</h3>}

      {!!step.vocab?.length && (
        <div>
          <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("wordsOfDay")}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {/* A word you cannot hear is the wrong affordance for a word you
                are meeting for the first time — so each chip SPEAKS its whole
                entry (the term AND what it means). It is a real button only
                where speech actually exists: with no `onSpeak` the chips stay
                plain text rather than becoming controls that do nothing. */}
            {step.vocab.map((word) =>
              onSpeak ? (
                <button
                  key={word}
                  type="button"
                  onClick={() => onSpeak(word)}
                  aria-label={t("hearWord", { word })}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3.5 text-xs font-extrabold",
                    FOCUS_RING,
                  )}
                  style={{ background: tutor.tint, color: chipInk, ...ringStyle(tutor.color) }}
                >
                  <Volume2 className="size-4" aria-hidden />
                  {word}
                </button>
              ) : (
                <span
                  key={word}
                  className="rounded-pill px-3 py-1 text-xs font-extrabold"
                  style={{ background: tutor.tint, color: chipInk }}
                >
                  {word}
                </span>
              ),
            )}
          </div>
        </div>
      )}

      {demo ? (
        <WorkedModelView
          model={demo}
          tutor={tutor}
          largeText={largeText}
          onSpeak={onSpeak}
          onReachedEnd={() => setModelDone(true)}
        />
      ) : paged ? (
        <div className="rounded-lg border border-subtle bg-surface px-4 py-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-muted">{t("smallStep", { current: page + 1, total: chunks.length })}</span>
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

      {step.bridgeTool ? <BridgeToolView tool={step.bridgeTool} tutor={tutor} largeText={largeText} /> : null}

      {isLast ? (
        <button
          type="button"
          disabled={awaitingNext}
          onClick={onDone}
          className={cn(
            "min-h-[52px] w-full rounded-lg font-heading text-base font-bold text-white shadow-purple transition disabled:opacity-60 sm:w-auto sm:px-7",
            FOCUS_RING,
          )}
          style={PRIMARY_CTA_STYLE}
        >
          {t("letsTryIt")}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setPage((p) => Math.min(chunks.length - 1, p + 1))}
          className={cn(
            "min-h-[52px] w-full rounded-lg border-[2.5px] bg-white font-heading text-base font-bold transition sm:w-auto sm:px-7",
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
