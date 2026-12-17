"use client";

import * as React from "react";
import { Volume2 } from "lucide-react";
import { useLocale } from "next-intl";
import { sharedWebStageAudio, speakThroughStageOwner } from "@/components/learner/stage/webMediaPort";

/**
 * Round read-aloud button (Aivo redesign W1 §7.1.2), extracted from
 * LearnerHomeV2 so the Today plan surface reuses the same control instead of
 * duplicating it. Playback goes through the single learner audio owner, so it
 * never overlaps lesson audio; the playing/unavailable state is the engine's
 * real one, never faked.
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
  const locale = useLocale();
  const audio = sharedWebStageAudio().audio;
  const state = React.useSyncExternalStore(audio.subscribe, audio.getSnapshot, audio.getSnapshot);
  const mine = state.text === text.trim().slice(0, 600);
  const playing = mine && (state.status === "starting" || state.status === "waiting" || state.status === "playing");
  const unavailable = mine && state.status === "unavailable";
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={playing}
      data-status={mine ? state.status : "idle"}
      onClick={() => { if (playing) audio.stop(); else speakThroughStageOwner(text, locale); }}
      className="grid shrink-0 place-items-center rounded-full bg-white"
      style={{
        width: size,
        height: size,
        minWidth: size >= 64 ? "var(--stage-geometry-target, 64px)" : size,
        minHeight: size >= 64 ? "var(--stage-geometry-target, 64px)" : size,
        border: "1.5px solid var(--stage-color-border, var(--learner-warm-control-border))",
        fontSize: size >= 64 ? 26 : 19,
        opacity: unavailable ? 0.6 : 1,
      }}
    >
      <Volume2 aria-hidden className="size-5 text-ink" />
    </button>
  );
}
