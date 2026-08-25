"use client";

/**
 * W2 §3 Pre-Symbolic cause-and-effect screen (Aivo redesign): for the
 * pre_symbolic support profile the entire lesson shell is replaced by ONE
 * giant cause-effect tile — tap → the tutor responds with the word spoken
 * aloud (real speech output) and the interaction lands in the durable
 * session event log. Help and Break are the only other controls.
 *
 * Motion budget is ZERO at this profile (learnerHomeDensity level 5 /
 * implementation prompt hard rule) — the prototype's pulse animation is
 * intentionally not rendered. No roadmap, no session pill, no CTA, no
 * support tray.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { TutorAvatar } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { openHelp } from "@/lib/help";
import { FOCUS_RING } from "./identity";

/** Per-tutor cause-effect emoji + word (W2 §3 PRE map — approved copy). */
export const PRESYM_TILES: Record<string, { emoji: string; word: string }> = {
  nova: { emoji: "🔵", word: "More!" },
  sage: { emoji: "📖", word: "Story" },
  spark: { emoji: "💧", word: "Splash" },
  chrono: { emoji: "🕰️", word: "Tick" },
  pixel: { emoji: "🤖", word: "Beep" },
  echo: { emoji: "🎵", word: "Sound" },
  harmony: { emoji: "💜", word: "Warm" },
  atlas: { emoji: "🌍", word: "World" },
  cadence: { emoji: "🥁", word: "Boom" },
  vigor: { emoji: "🏃", word: "Go" },
  lingua: { emoji: "👋", word: "Hola" },
  forge: { emoji: "⚙️", word: "Turn" },
  compass: { emoji: "⭐", word: "Next" },
  muse: { emoji: "🎨", word: "Color" },
};

export interface PreSymbolicLessonProps {
  tutor: TutorShellIdentity;
  /** Speaks through the shell's real speech seam (never fakes audio). */
  speak: (text: string) => void;
  /** Durable session event sink — every tap is a real logged interaction. */
  onTileEvent: (payload: Record<string, string | number | boolean>) => void;
  onBreak: () => void;
}

export function PreSymbolicLesson({ tutor, speak, onTileEvent, onBreak }: PreSymbolicLessonProps) {
  const t = useTranslations("learner.lesson.presym");
  const tile = PRESYM_TILES[tutor.slug] ?? { emoji: tutor.emoji, word: tutor.name };
  const [taps, setTaps] = React.useState(0);

  const onTile = () => {
    speak(tile.word);
    setTaps((n) => n + 1);
    onTileEvent({ presym: true, word: tile.word, taps: taps + 1 });
  };

  return (
    <main
      id="main"
      className="flex min-h-[85vh] flex-col gap-[18px] p-6"
      style={{ background: "var(--learner-warm-page, #FAF7F4)" }}
    >
      <div className="flex items-center gap-4">
        <TutorAvatar name={tutor.name} src={`/images/tutors/${tutor.slug}.png`} tintColor={tutor.tint} size={72} />
        <h1 className="flex-1 font-heading text-[26px] font-semibold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
          {tutor.name}
        </h1>
        <button
          type="button"
          aria-label={t("hearIt")}
          onClick={() => speak(tile.word)}
          className={cn("grid size-16 shrink-0 place-items-center rounded-full bg-white text-[26px]", FOCUS_RING)}
          style={{ border: "2px solid var(--learner-warm-control-border, #E4DCD2)" }}
        >
          <span aria-hidden>🔊</span>
        </button>
      </div>

      <button
        type="button"
        aria-label={t("tapFor", { word: tile.word })}
        onClick={onTile}
        className={cn(
          "flex min-h-[200px] flex-1 flex-col items-center justify-center gap-3 rounded-[32px] text-white transition-transform active:scale-[0.98]",
          FOCUS_RING,
        )}
        style={{
          border: `4px solid ${tutor.color}`,
          background: "linear-gradient(150deg, var(--aivo-primary, #7C3AED), var(--brand-700, #6D28D9))",
          boxShadow: "0 14px 34px rgba(91,33,182,0.35)",
        }}
      >
        <span aria-hidden className="text-[110px] leading-none">{tile.emoji}</span>
        <span className="font-heading text-[34px] font-semibold">{tile.word}</span>
      </button>

      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => openHelp()}
          className={cn(
            "flex min-h-[92px] flex-1 flex-col items-center justify-center gap-1 rounded-[24px] text-lg font-extrabold",
            FOCUS_RING,
          )}
          style={{ border: "2.5px solid #F4D9A6", background: "#FFF7E6", color: "#8A5A00" }}
        >
          <span aria-hidden className="text-[30px]">🖐️</span> {t("help")}
        </button>
        <button
          type="button"
          onClick={onBreak}
          className={cn(
            "flex min-h-[92px] flex-1 flex-col items-center justify-center gap-1 rounded-[24px] text-lg font-extrabold",
            FOCUS_RING,
          )}
          style={{
            border: "2.5px solid var(--learner-warm-calm-border, #BFE3E8)",
            background: "var(--learner-warm-calm-bg, #EBF7F8)",
            color: "var(--learner-warm-calm-fg, #0E7490)",
          }}
        >
          <span aria-hidden className="text-[30px]">🫧</span> {t("break")}
        </button>
      </div>
    </main>
  );
}
