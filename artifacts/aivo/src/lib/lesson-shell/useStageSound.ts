"use client";

/**
 * Lesson-shell sound cues — the Learner Stage WebAudio synth
 * (`@aivo/stage-engine`, SPECS §4) behind a persistent mute toggle.
 * Every cue is optional by contract: a muted run is fully playable, and
 * the engine no-ops wherever WebAudio is unavailable.
 */
import * as React from "react";
import { StageAudio, type StageAudioOptions } from "@aivo/stage-engine";
import type { StageSoundCue } from "@aivo/brand";

const STORAGE_KEY = "aivo.lesson.soundMuted";

export interface StageSoundControls {
  muted: boolean;
  toggle: () => void;
  cue: (name: StageSoundCue) => void;
  /** Rising per-item count tone (1-based order). */
  count: (n: number) => void;
  /** Single authored tone (order-step `tones`). */
  note: (freq: number) => void;
}

export function useStageSound(options?: Pick<StageAudioOptions, "createContext">): StageSoundControls {
  const audioRef = React.useRef<StageAudio | null>(null);
  if (!audioRef.current) {
    audioRef.current = new StageAudio({ muted: false, createContext: options?.createContext });
  }
  const [muted, setMuted] = React.useState(false);

  // Restore the saved preference after mount (SSR-safe).
  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "1") setMuted(true);
    } catch {
      // Private mode etc. — default to sound on.
    }
  }, []);

  React.useEffect(() => {
    audioRef.current?.setMuted(muted);
    try {
      window.localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    } catch {
      // Preference simply won't persist.
    }
  }, [muted]);

  const toggle = React.useCallback(() => setMuted((m) => !m), []);
  const cue = React.useCallback((name: StageSoundCue) => audioRef.current?.cue(name), []);
  const count = React.useCallback((n: number) => audioRef.current?.count(n), []);
  const note = React.useCallback((freq: number) => audioRef.current?.note(freq), []);

  return { muted, toggle, cue, count, note };
}
