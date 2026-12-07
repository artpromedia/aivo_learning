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

const BCP47_BY_LOCALE: Record<string, string> = {
  ar: "ar-SA",
  de: "de-DE",
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  hi: "hi-IN",
  ja: "ja-JP",
  ko: "ko-KR",
  pt: "pt-BR",
  zh: "zh-CN",
};

type StageRoute = (text: string, language?: string) => boolean;
let stageRoute: StageRoute | null = null;
let defaultSpeechLocale: string | undefined;
export const DEFAULT_SPEECH_RATE = 0.92;
let defaultSpeechRate: number = DEFAULT_SPEECH_RATE;
let cachedVoices: ReadonlyArray<{ language: string }> | null = null;
type VoiceMissingListener = (lang: string | null) => void;
const voiceMissingListeners = new Set<VoiceMissingListener>();

export function clampSpeechRate(rate: number | null | undefined): number {
  if (typeof rate !== "number" || !Number.isFinite(rate)) return DEFAULT_SPEECH_RATE;
  return Math.min(2.0, Math.max(0.5, Math.round(rate * 100) / 100));
}

/** Sync the learner's saved `readAloudRate` from their accessibility profile (PX2 / AG15). */
export function setSpeechRate(rate: number | null | undefined): void {
  defaultSpeechRate = clampSpeechRate(rate);
}

/** Current module-level default read-aloud rate. */
export function getSpeechRate(): number {
  return defaultSpeechRate;
}

/** Normalize a short locale code (e.g. "ar") to a BCP-47 tag (e.g. "ar-SA"). */
export function toSpeechLanguageTag(locale?: string | null): string | undefined {
  if (!locale) return undefined;
  const trimmed = locale.trim();
  if (!trimmed) return undefined;
  return BCP47_BY_LOCALE[trimmed.toLowerCase()] ?? trimmed;
}

function baseLang(tag: string): string {
  return tag.toLowerCase().split(/[-_]/)[0] ?? "";
}

function hasMatchingVoice(voices: ReadonlyArray<{ language: string }>, lang: string): boolean {
  if (voices.length === 0) return true;
  const want = baseLang(lang);
  return voices.some((v) => baseLang(v.language) === want);
}

function notifyMissingVoice(lang: string | null): void {
  for (const listener of voiceMissingListeners) {
    try {
      listener(lang);
    } catch {
      /* ignore listener errors */
    }
  }
}

/** Subscribe to missing-voice events so LearnerAppLayout can surface VoiceUnavailableNotice. */
export function subscribeMissingVoice(listener: VoiceMissingListener): () => void {
  voiceMissingListeners.add(listener);
  return () => {
    voiceMissingListeners.delete(listener);
  };
}

/** Refresh the cached device voice list if expo-speech exposes getAvailableVoicesAsync. */
export async function refreshAvailableVoices(): Promise<ReadonlyArray<{ language: string }> | null> {
  if (typeof Speech.getAvailableVoicesAsync !== "function") {
    cachedVoices = null;
    return null;
  }
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    cachedVoices = Array.isArray(voices) ? voices : null;
    return cachedVoices;
  } catch {
    cachedVoices = null;
    return null;
  }
}

/** Called by LocaleProvider whenever the active app locale changes. */
export function setSpeechLocale(locale: string | null | undefined): void {
  defaultSpeechLocale = toSpeechLanguageTag(locale);
  notifyMissingVoice(null);
  void refreshAvailableVoices();
}

/** Current module-level default speech locale (BCP-47). */
export function getSpeechLocale(): string | undefined {
  return defaultSpeechLocale;
}

/** Reset cached voices (used by unit tests). */
export function resetSpeechStateForTest(): void {
  defaultSpeechLocale = undefined;
  defaultSpeechRate = DEFAULT_SPEECH_RATE;
  cachedVoices = null;
  stageRoute = null;
  notifyMissingVoice(null);
}

/** Learner stage v1 registers its audio owner here while mounted; stage-owned playback then goes through it. */
export function setStageSpeakRoute(route: StageRoute | null): void {
  stageRoute = route;
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  if (!text) return;
  const language = toSpeechLanguageTag(opts.lang ?? opts.language) ?? defaultSpeechLocale;
  if (stageRoute?.(text, language)) { opts.onDone?.(); return; }
  if (language && cachedVoices && cachedVoices.length > 0 && !hasMatchingVoice(cachedVoices, language)) {
    notifyMissingVoice(language);
    opts.onDone?.();
    return;
  }
  try {
    Speech.stop(); // never overlap utterances
    Speech.speak(text, {
      rate: clampSpeechRate(opts.rate ?? defaultSpeechRate), // saved learner rate or calm 0.92 default (PX2 / AG15)
      pitch: opts.pitch ?? 1.05,
      language,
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
