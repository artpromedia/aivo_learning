"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Volume2 } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

export interface TutorPromptBubbleProps {
  tutor: TutorShellIdentity;
  /** Already-resolved prompt (simplifiedCopy applied by the caller). */
  text: string;
  largeText: boolean;
  /** readAloudAuto flag → "Auto read-aloud on" badge. */
  autoRead: boolean;
  onReadAloud: () => void;
  /**
   * Word index the read-aloud sweep is on (320 ms/word, SPECS §3), or -1
   * when idle. Highlight only — the text itself never moves.
   */
  readingWord?: number;
}

/** The tutor's speech bubble — the step's heading for screen readers. */
export function TutorPromptBubble({ tutor, text, largeText, autoRead, onReadAloud, readingWord = -1 }: TutorPromptBubbleProps) {
  const t = useTranslations("learner.lesson");
  const words = React.useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  return (
    <div className="flex gap-3">
      <span
        className="grid size-[46px] shrink-0 place-items-center self-start rounded-full text-[22px]"
        style={{ background: tutor.tint, border: `1px solid ${tutor.border}` }}
        aria-hidden
      >
        {tutor.emoji}
      </span>
      <div
        className="min-w-0 flex-1 rounded-[4px_20px_20px_20px] border bg-white px-5 py-[18px] shadow-[0_8px_22px_rgba(60,40,110,0.06)]"
        style={{ background: tutor.tint, borderColor: tutor.border }}
      >
        <h2 className={cn("font-heading font-semibold leading-snug text-ink", largeText ? "text-[19px]" : "text-[17px]")}>
          {readingWord >= 0 ? (
            <>
              {/* Screen readers get the whole sentence; the sweep is visual only. */}
              <span className="sr-only">{text}</span>
              <span aria-hidden>
                {words.map((word, i) => (
                  <span
                    key={`${i}-${word}`}
                    className="rounded-[6px] px-[2px] transition-colors duration-150"
                    style={i === readingWord ? { background: "#DDD6FE" } : undefined}
                  >
                    {word}{" "}
                  </span>
                ))}
              </span>
            </>
          ) : (
            text
          )}
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReadAloud}
            className={cn(
              "inline-flex min-h-[36px] items-center gap-1.5 rounded-pill bg-white/85 px-3.5 py-1.5 text-[12.5px] font-bold",
              FOCUS_RING,
            )}
            style={{ color: tutor.color, ...ringStyle(tutor.color) }}
          >
            <Volume2 className="size-3.5" aria-hidden /> {t("readAloud")}
          </button>
          {autoRead && (
            <span className="inline-flex items-center gap-1 rounded-pill bg-white/70 px-2.5 py-1 text-[11px] font-extrabold" style={{ color: tutor.color }}>
              <span aria-hidden>🔊</span> {t("autoReadOn")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
