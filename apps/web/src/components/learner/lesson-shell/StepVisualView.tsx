"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { StepVisual, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { FOCUS_RING, ringStyle } from "./identity";

export interface StepVisualViewProps {
  visual: StepVisual;
  tutor: TutorShellIdentity;
  /** Sentence clue words underline only after a hint / right / support. */
  revealClues: boolean;
  largeText: boolean;
  /** Speaks a fragment (vocab chip, passage sentence). Omitted → no speech affordance. */
  onSpeak?: (text: string) => void;
  /** Seeds the passage's dyslexia control from the learner's saved profile. */
  dyslexiaDefault?: boolean;
}

/**
 * The step's visual block: segmented bars (optionally switchable to the same
 * quantities on a number line), a decodable sentence, a reading passage or an
 * emoji scene. Every visual carries a text equivalent (specs/04 §2) — bars
 * announce "Bar A: 1 of 2 parts shaded", passages read as flowing prose,
 * scenes use their caption.
 */
export function StepVisualView({
  visual,
  tutor,
  revealClues,
  largeText,
  onSpeak,
  dyslexiaDefault,
}: StepVisualViewProps) {
  const t = useTranslations("learner.lesson");

  if (visual.type === "bars") {
    return (
      <BarsVisual visual={visual} tutor={tutor} largeText={largeText} />
    );
  }

  if (visual.type === "passage") {
    return (
      <PassageVisual
        visual={visual}
        largeText={largeText}
        onSpeak={onSpeak}
        dyslexiaDefault={dyslexiaDefault}
      />
    );
  }

  if (visual.type === "sentence") {
    const hot = new Set(visual.hot ?? []);
    const clue = new Set(visual.clue ?? []);
    return (
      <p
        className={cn(
          "flex flex-wrap gap-x-2 gap-y-1.5 rounded-lg border border-subtle bg-surface px-4 py-4 font-heading font-semibold leading-relaxed text-ink",
          largeText ? "text-2xl" : "text-xl",
        )}
      >
        {visual.words.map((word, i) => (
          <span
            key={`${i}-${word}`}
            className={cn(
              hot.has(i) && "rounded-md bg-amber-100 px-1.5 text-amber-900",
              revealClues && clue.has(i) && "text-teal-700 underline decoration-teal-500 decoration-[3px] underline-offset-4",
            )}
          >
            {word}
          </span>
        ))}
      </p>
    );
  }

  return (
    <figure className="flex flex-col items-center gap-3  border border-subtle bg-surface px-4 py-5">
      <div
        className="grid size-[108px] place-items-center rounded-full text-6xl"
        style={{ background: tutor.tint, border: `2px solid ${tutor.border}` }}
        aria-hidden
      >
        {visual.emoji}
      </div>
      <figcaption className={cn("text-center font-bold text-muted", largeText ? "text-base" : "text-sm")}>{visual.caption}</figcaption>
    </figure>
  );
}

type BarsVisual = Extract<StepVisual, { type: "bars" }>;
type PassageVisual = Extract<StepVisual, { type: "passage" }>;

/**
 * Fraction/quantity bars (design W2 §5.1). When the step authors a number
 * line for the same quantities, the learner can switch representation in
 * place — the shell's "show me differently" promise kept literally, with the
 * SAME numbers, rather than a message claiming a switch that never lands.
 */
function BarsVisual({ visual, tutor, largeText }: { visual: BarsVisual; tutor: TutorShellIdentity; largeText: boolean }) {
  const t = useTranslations("learner.lesson");
  const [asLine, setAsLine] = React.useState(false);
  const line = visual.numberline;

  return (
    <div className="space-y-3 rounded-lg border border-subtle bg-surface px-4 py-4">
      {asLine && line ? (
        <div
          role="img"
          aria-label={t("visual.numberLineAria", {
            from: line.fromLabel,
            to: line.toLabel,
            points: line.points.map((p) => p.label).join(", "),
          })}
        >
          <div className="flex items-center gap-2" aria-hidden>
            <span className="text-xs font-extrabold text-muted">{line.fromLabel}</span>
            <div className="relative min-w-0 flex-1 py-4">
              <div
                className="h-[10px] rounded-pill"
                style={{ background: `linear-gradient(90deg, ${tutor.tint}, ${tutor.border})` }}
              />
              {line.points.map((point) => (
                <span
                  key={point.label}
                  className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
                  style={{ left: `${point.at * 100}%` }}
                >
                  <span
                    className="block h-6 w-[14px] rounded-sm"
                    style={{ background: point.color ?? tutor.color }}
                  />
                  <span
                    className="absolute top-full mt-0.5 whitespace-nowrap text-xs font-extrabold"
                    style={{ color: point.color ?? tutor.color }}
                  >
                    {point.label}
                  </span>
                </span>
              ))}
            </div>
            <span className="text-xs font-extrabold text-muted">{line.toLabel}</span>
          </div>
        </div>
      ) : (
        visual.bars.map((bar) => {
          const color = bar.color ?? tutor.color;
          return (
            <div key={bar.label} role="img" aria-label={t("a11y.visualBars", { label: bar.label, fill: bar.fill, den: bar.den })}>
              <div
                className={cn("mb-1 font-extrabold", largeText ? "text-sm" : "text-xs")}
                style={{ color }}
                aria-hidden
              >
                {bar.label}
              </div>
              <div className="flex h-11 gap-[3px]" aria-hidden>
                {Array.from({ length: bar.den }).map((_, i) => (
                  <span
                    key={i}
                    className="min-w-0 flex-1 rounded-sm border-[1.5px]"
                    style={
                      i < bar.fill
                        ? { background: color, borderColor: color }
                        : { background: "var(--card)", borderColor: `${color}55` }
                    }
                  />
                ))}
              </div>
            </div>
          );
        })
      )}

      {line && (
        <button
          type="button"
          onClick={() => setAsLine((on) => !on)}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-pill border border-subtle bg-white px-4 text-sm font-extrabold hover:bg-surface",
            FOCUS_RING,
          )}
          style={{ color: tutor.color, ...ringStyle(tutor.color) }}
        >
          <LearnerUiIcon name="repeat" className="size-4" />
          {asLine ? t("visual.showBars") : t("visual.showNumberLine")}
        </button>
      )}
    </div>
  );
}

/**
 * Reading passage (design W2 §5.2): continuous prose with the narrator-follow
 * highlight, a dyslexia-friendly reading mode and glossed words.
 *
 * Two honesty constraints shape this:
 *  - the highlight marks the sentences the lesson AUTHORED as narrated, so it
 *    never implies live word-by-word tracking of audio the shell isn't playing;
 *  - the dyslexia control starts from the learner's SAVED profile (the
 *    canonical accessibility record) and is labelled as a here-and-now reading
 *    change, so it never looks like it silently rewrote their settings.
 */
function PassageVisual({
  visual,
  largeText,
  onSpeak,
  dyslexiaDefault,
}: {
  visual: PassageVisual;
  largeText: boolean;
  onSpeak?: (text: string) => void;
  dyslexiaDefault?: boolean;
}) {
  const t = useTranslations("learner.lesson");
  const [highlight, setHighlight] = React.useState(true);
  const [dyslexia, setDyslexia] = React.useState(!!dyslexiaDefault);
  React.useEffect(() => {
    if (dyslexiaDefault) setDyslexia(true);
  }, [dyslexiaDefault]);
  const [openTerm, setOpenTerm] = React.useState<string | null>(null);
  const narrated = new Set(visual.narrated ?? []);
  const fullText = visual.sentences.join(" ");

  const bodyStyle: React.CSSProperties = dyslexia
    ? {
        fontFamily: 'var(--learner-font-family, var(--font-atkinson-hyperlegible), "Atkinson Hyperlegible", system-ui, sans-serif)',
        fontSize: 17,
        lineHeight: "var(--learner-line-height, 2)",
        letterSpacing: "var(--learner-letter-spacing, 0.03em)",
        wordSpacing: "0.16em",
      }
    : {
        fontFamily: "var(--learner-font-family, inherit)",
        fontSize: largeText ? 17 : 15.5,
        lineHeight: "var(--learner-line-height, 1.7)",
        letterSpacing: "var(--learner-letter-spacing, normal)",
      };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <TogglePill on={highlight} onClick={() => setHighlight((v) => !v)} label={t("visual.highlightWords")} glyph="Aa" />
        <TogglePill on={dyslexia} onClick={() => setDyslexia((v) => !v)} label={t("visual.dyslexiaFriendly")} />
        {onSpeak && (
          <button
            type="button"
            onClick={() => onSpeak(fullText)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-subtle bg-white px-4 text-sm font-extrabold text-teal-700 hover:bg-surface",
              FOCUS_RING,
            )}
          >
            <LearnerUiIcon name="play" className="size-4" />
            {t("visual.readAlong")}
          </button>
        )}
      </div>

      <p
        aria-label={t("visual.passageAria")}
        className="rounded-lg border border-subtle bg-surface px-4 py-3.5 font-semibold text-ink"
        style={bodyStyle}
      >
        {visual.sentences.map((sentence, i) => (
          <span
            key={i}
            className={cn(highlight && narrated.has(i) && "rounded-sm px-0.5 py-px")}
            style={highlight && narrated.has(i) ? { background: "#FDE68A" } : undefined}
          >
            {sentence}
            {i < visual.sentences.length - 1 ? " " : ""}
          </span>
        ))}
      </p>

      {!!visual.terms?.length && (
        <div className="flex flex-wrap items-center gap-1.5">
          {visual.terms.map((term) => (
            <button
              key={term.term}
              type="button"
              aria-expanded={openTerm === term.term}
              onClick={() => {
                setOpenTerm((cur) => (cur === term.term ? null : term.term));
                onSpeak?.(`${term.term}. ${term.gloss}`);
              }}
              className={cn(
                "inline-flex min-h-11 items-center gap-1 rounded-pill border px-3.5 text-xs font-extrabold text-teal-700",
                FOCUS_RING,
              )}
              style={{ borderColor: "#A7F3D0", background: "#ECFDF5" }}
            >
              <LearnerUiIcon name="sparkles" className="size-4" />
              {term.term}
            </button>
          ))}
        </div>
      )}
      {openTerm && (
        <p role="status" className="text-sm font-bold text-muted">
          {visual.terms?.find((term) => term.term === openTerm)?.gloss}
        </p>
      )}
    </div>
  );
}

/** Shared reading-control pill (design W2 §5.2 green toggle). */
function TogglePill({ on, onClick, label, glyph }: { on: boolean; onClick: () => void; label: string; glyph?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-pill border px-4 text-sm font-extrabold", FOCUS_RING)}
      style={
        on
          ? { borderColor: "#10B981", background: "#ECFDF5", color: "#047857" }
          : { borderColor: "var(--learner-warm-control-border)", background: "var(--card)", color: "#5E5750" }
      }
    >
      {glyph && <span aria-hidden>{glyph}</span>}
      {label}
    </button>
  );
}
