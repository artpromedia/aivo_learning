"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Volume2 } from "lucide-react";
import { isolateMathRuns, type TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { FOCUS_RING, tutorInk } from "./identity";

export interface TutorPromptBubbleProps {
  tutor: TutorShellIdentity;
  /** Already-resolved prompt (simplifiedCopy applied by the caller). */
  text: string;
  /** Localized stage name for the kicker ("Practice · with Nova"). */
  stageLabel?: string;
  largeText: boolean;
  /** readAloudAuto flag → "Auto read-aloud on" badge. */
  autoRead: boolean;
  /** Absent when the task forbids read-aloud (a reading construct): no control is shown. */
  onReadAloud?: () => void;
  /**
   * Word index the read-aloud sweep is on (320 ms/word, SPECS §3), or -1
   * when idle. Highlight only — the text itself never moves.
   */
  readingWord?: number;
}

/**
 * W2 §4.4 prompt card (Aivo redesign): white card with a 5px tutor-accent
 * top strip, "{Stage} · with {Tutor}" kicker, the prompt as the step's h2,
 * and the 44px read-aloud control. Identity art lives in the shell header —
 * the card carries the accent, not the avatar.
 */
export function TutorPromptBubble({
  tutor,
  text,
  stageLabel,
  largeText,
  autoRead,
  onReadAloud,
  readingWord = -1,
}: TutorPromptBubbleProps) {
  const t = useTranslations("learner.lesson");
  const shownText = React.useMemo(() => isolateMathRuns(text), [text]);
  const words = React.useMemo(() => shownText.split(/\s+/).filter(Boolean), [shownText]);
  return (
    <div
      className="relative overflow-hidden rounded-lg bg-white px-5 py-[18px] shadow-[0_8px_22px_rgba(60,40,110,0.06)]"
      style={{ border: "1px solid var(--learner-warm-card-border)" }}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-[5px] opacity-85" style={{ background: tutor.color }} />
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {stageLabel && (
            <div
              className="mb-1 text-xs font-extrabold uppercase tracking-[0.06em]"
              style={{ color: tutorInk(tutor) }}
            >
              {t("promptKicker", { stage: stageLabel, tutor: tutor.name })}
            </div>
          )}
          <h2 className={cn("font-heading font-semibold leading-snug text-ink", largeText ? "text-xl" : "text-lg")}>
            {readingWord >= 0 ? (
              <>
                {/* Screen readers get the whole sentence; the sweep is visual only. */}
                <span className="sr-only">{shownText}</span>
                <span aria-hidden>
                  {words.map((word, i) => (
                    <span
                      key={`${i}-${word}`}
                      className="rounded-sm px-[2px] transition-colors duration-150"
                      style={i === readingWord ? { background: "#DDD6FE" } : undefined}
                    >
                      {word}{" "}
                    </span>
                  ))}
                </span>
              </>
            ) : (
              shownText
            )}
          </h2>
        </div>
        {onReadAloud ? (
        <button
          type="button"
          onClick={onReadAloud}
          aria-label={t("a11y.readQuestionAloud")}
          className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-white", FOCUS_RING)}
          style={{
            border: "1.5px solid var(--learner-warm-control-border)",
            color: "var(--learner-warm-ink-soft)",
          }}
        >
          <Volume2 className="size-4" aria-hidden />
        </button>
        ) : null}
      </div>
      {autoRead && (
        <span
          className="mt-2 inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-extrabold"
          style={{ background: tutor.tint, color: tutorInk(tutor) }}
        >
          <Volume2 className="size-4" aria-hidden /> {t("autoReadOn")}
        </span>
      )}
    </div>
  );
}
