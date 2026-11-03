"use client";

import { Volume2 } from "lucide-react";

/**
 * Round read-aloud button (Aivo redesign W1 §7.1.2), extracted from
 * LearnerHomeV2 so the Today plan surface reuses the same control instead of
 * duplicating it. Honest by construction: when speech synthesis is
 * unavailable it does nothing louder than silence and never fakes audio state.
 */
export function ReadAloudButton({
  label,
  text,
  size = 48,
}: {
  label: string;
  text: string;
  size?: number;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        try {
          window.speechSynthesis?.speak(new SpeechSynthesisUtterance(text));
        } catch {
          // Speech synthesis unavailable — silent, never fabricated audio.
        }
      }}
      className="grid shrink-0 place-items-center rounded-full bg-white"
      style={{
        width: size,
        height: size,
        border: "1.5px solid var(--learner-warm-control-border)",
        fontSize: size >= 64 ? 26 : 19,
      }}
    >
      <Volume2 aria-hidden className="size-5 text-ink" />
    </button>
  );
}
