import * as Speech from "expo-speech";

/**
 * Audio-first speech via expo-speech — real text-to-speech on native iOS/Android and on web.
 * A calmer rate/pitch suits younger learners. Safe to call anywhere; empty text is a no-op.
 */
export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  /** expo-speech's own name for the voice locale (BCP-47). */
  language?: string;
  /**
   * BCP-47 voice locale under the SHARED lesson-shell name. The canonical
   * `useLessonSession` contract passes `{ lang }` (a Lingua target-language
   * word must be spoken in its own voice whatever the UI locale is), and the
   * same hook drives web and native — so this alias keeps `speak` assignable
   * to it AND makes the target-language voice real on device. `lang` wins
   * when both are given.
   */
  lang?: string;
  onStart?: () => void;
  /** Fires when speech finishes, is stopped, or errors — good for clearing a "playing" state. */
  onDone?: () => void;
}

type StageRoute = (text: string, language?: string) => boolean;
let stageRoute: StageRoute | null = null;
/** Learner stage v1 registers its audio owner here while mounted; stage-owned playback then goes through it. */
export function setStageSpeakRoute(route: StageRoute | null): void {
  stageRoute = route;
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  if (!text) return;
  if (stageRoute?.(text, opts.lang ?? opts.language)) { opts.onDone?.(); return; }
  try {
    Speech.stop(); // never overlap utterances
    Speech.speak(text, {
      rate: opts.rate ?? 0.92, // design token: matches the web shell's calm rate
      pitch: opts.pitch ?? 1.05,
      language: opts.lang ?? opts.language,
      onStart: opts.onStart,
      onDone: opts.onDone,
      onStopped: opts.onDone,
      onError: opts.onDone,
    });
  } catch {
    opts.onDone?.();
  }
}

export function stopSpeaking(): void {
  try {
    Speech.stop();
  } catch {
    /* ignore */
  }
}
