import * as Speech from "expo-speech";

/**
 * Audio-first speech via expo-speech — real text-to-speech on native iOS/Android and on web.
 * A calmer rate/pitch suits younger learners. Safe to call anywhere; empty text is a no-op.
 */
export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  language?: string;
  onStart?: () => void;
  /** Fires when speech finishes, is stopped, or errors — good for clearing a "playing" state. */
  onDone?: () => void;
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  if (!text) return;
  try {
    Speech.stop(); // never overlap utterances
    Speech.speak(text, {
      rate: opts.rate ?? 0.92, // design token: matches the web shell's calm rate
      pitch: opts.pitch ?? 1.05,
      language: opts.language,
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
