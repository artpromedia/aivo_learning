/**
 * Shared client default read-aloud rate store (PX2 / AG15).
 *
 * Kept in its own module so `useLearnerRenderSettings` can sync the learner's
 * saved `readAloudRate` without importing `@/lib/useSpeech` (which many
 * LessonShellClient tests mock with only `useSpeech` / `useSpeechRecognition`).
 */

export const DEFAULT_SPEECH_RATE = 0.92;
const MIN_SPEECH_RATE = 0.5;
const MAX_SPEECH_RATE = 2.0;

let defaultSpeechRate = DEFAULT_SPEECH_RATE;

export function clampSpeechRate(rate: number | undefined | null): number {
  if (typeof rate !== "number" || !Number.isFinite(rate)) return DEFAULT_SPEECH_RATE;
  return Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, rate));
}

/** Sync the learner's saved `readAloudRate` from their accessibility profile (PX2 / AG15). */
export function setDefaultSpeechRate(rate: number | undefined | null): void {
  defaultSpeechRate = clampSpeechRate(rate);
}

export function getDefaultSpeechRate(): number {
  return defaultSpeechRate;
}
