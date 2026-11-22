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

export interface UseStageSoundOptions extends Pick<StageAudioOptions, "createContext"> {
  /** When true (e.g. reducedAudio || lowStimulation), start muted by default
   *  unless the learner has explicitly toggled sound on. */
  defaultMuted?: boolean;
}

export function useStageSound(options?: UseStageSoundOptions): StageSoundControls {
  const defaultMuted = Boolean(options?.defaultMuted);
  const audioRef = React.useRef<StageAudio | null>(null);
  if (!audioRef.current) {
    audioRef.current = new StageAudio({ muted: defaultMuted, createContext: options?.createContext });
  }
  const userToggledRef = React.useRef(false);
  const [muted, setMuted] = React.useState(defaultMuted);

  // Restore any explicit saved preference after mount (SSR-safe), and apply
  // defaultMuted when required supports arrive asynchronously unless the user
  // has explicitly unmuted.
  React.useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      saved = null;
    }
    if (saved === "1") {
      setMuted(true);
      return;
    }
    if (saved === "0" || userToggledRef.current) {
      return;
    }
    if (defaultMuted) {
      setMuted(true);
    }
  }, [defaultMuted]);

  React.useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  const toggle = React.useCallback(() => {
    userToggledRef.current = true;
    setMuted((m) => {
      const next = !m;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Preference simply won't persist.
      }
      return next;
    });
  }, []);
  const cue = React.useCallback((name: StageSoundCue) => audioRef.current?.cue(name), []);
  const count = React.useCallback((n: number) => audioRef.current?.count(n), []);
  const note = React.useCallback((freq: number) => audioRef.current?.note(freq), []);

  return { muted, toggle, cue, count, note };
}
