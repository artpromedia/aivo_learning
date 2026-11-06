/**
 * Tutor voice selection (K-T3) — pure, so it is tested without a browser or a
 * real speech engine.
 *
 *  - The voice language follows the LESSON's instruction language (the
 *    language the words being read are written in), not a fixed en-US and not
 *    the UI chrome.
 *  - Each tutor keeps its own pitch and rate in every language.
 *  - Availability is reported per locale and device as the certification
 *    record's own `LanguageServiceState`.
 */
import type { LanguageServiceState } from "@aivo/content-pack";
import { TTS_BCP47 } from "@aivo/i18n-contract";

export interface TutorVoicePrefs {
  pitch: number;
  rate: number;
  /** The tutor's default voice language (used when no language is known). */
  lang: string;
}

export const TUTOR_VOICE_PREFS: Readonly<Record<string, TutorVoicePrefs>> = {
  nova: { pitch: 1.1, rate: 0.95, lang: "en-US" },
  sage: { pitch: 0.95, rate: 0.9, lang: "en-US" },
  spark: { pitch: 1.15, rate: 1.0, lang: "en-US" },
  chrono: { pitch: 0.9, rate: 0.85, lang: "en-US" },
  pixel: { pitch: 1.2, rate: 1.05, lang: "en-US" },
  echo: { pitch: 1.0, rate: 0.8, lang: "en-US" },
  harmony: { pitch: 1.05, rate: 0.9, lang: "en-US" },
  atlas: { pitch: 0.95, rate: 0.9, lang: "en-US" },
  cadence: { pitch: 1.1, rate: 0.95, lang: "en-US" },
  vigor: { pitch: 1.0, rate: 1.0, lang: "en-US" },
  lingua: { pitch: 1.0, rate: 0.85, lang: "en-US" },
  forge: { pitch: 0.9, rate: 0.95, lang: "en-US" },
  compass: { pitch: 0.95, rate: 0.85, lang: "en-US" },
  muse: { pitch: 1.1, rate: 0.9, lang: "en-US" },
};

/** A tutor's prefs; unknown tutors speak with Nova's voice. */
export function tutorVoicePrefs(tutorKey: string): TutorVoicePrefs {
  return TUTOR_VOICE_PREFS[tutorKey] || TUTOR_VOICE_PREFS.nova!;
}

/**
 * Map a base locale (or full BCP-47 tag) to the BCP-47 voice locale used by
 * the browser SpeechSynthesis API, through the canonical registry
 * (`TTS_BCP47`). A tag with a region ("es-MX") is honoured as-is.
 */
export function resolveVoiceLang(locale: string | undefined | null, fallback: string): string {
  if (!locale) return fallback;
  const trimmed = locale.trim();
  if (!trimmed) return fallback;
  if (trimmed.includes("-")) return trimmed;
  const base = trimmed.toLowerCase();
  return (TTS_BCP47 as Record<string, string>)[base] || fallback;
}

/**
 * The voice language for a lesson: its instruction language first, then the
 * legacy `locale` argument of `useTTS`, then the tutor's default. With an
 * English lesson this is en-US, exactly as before.
 */
export function voiceLangFor(args: {
  instructionLanguage?: string | null;
  locale?: string | null;
  tutorDefault: string;
}): string {
  const fromLegacy = resolveVoiceLang(args.locale ?? undefined, args.tutorDefault);
  return resolveVoiceLang(args.instructionLanguage ?? undefined, fromLegacy);
}

/** The fields of a SpeechSynthesisVoice this module reads. */
export interface VoiceLike {
  lang: string;
  name: string;
  localService?: boolean;
}

/**
 * The voice `speak` uses for a language: an exact-tag "Natural" voice, then
 * an exact-tag voice, then the same language in another region, then any
 * voice whose tag starts with the base language. Unchanged from useTTS.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang: string): V | undefined {
  const langTag = lang.toLowerCase();
  const baseLang = langTag.split("-")[0];
  let exactNatural: V | undefined;
  let exact: V | undefined;
  let baseRegion: V | undefined;
  let base: V | undefined;
  for (const v of voices) {
    const vLang = v.lang.toLowerCase();
    if (vLang === langTag) {
      if (v.name.toLowerCase().includes("natural")) {
        exactNatural ??= v;
        break;
      }
      exact ??= v;
    } else if (vLang.startsWith(baseLang + "-")) {
      baseRegion ??= v;
    } else if (vLang.startsWith(baseLang)) {
      base ??= v;
    }
  }
  return exactNatural || exact || baseRegion || base;
}

/** True when a voice speaks the given language (any region). */
function speaksLanguage(voice: VoiceLike, lang: string): boolean {
  const want = lang.toLowerCase().split("-")[0]!;
  const have = voice.lang.toLowerCase().replace(/_/g, "-");
  return have === want || have.startsWith(`${want}-`);
}

/**
 * Voice availability for a language on this device, as the certification
 * record's `LanguageServiceState`:
 *
 *   AVAILABLE_OFFLINE  a voice for the language runs on the device
 *                      (`localService: true`) — it also works with no network
 *   AVAILABLE_LOCAL    the device offers a voice for the language, but only a
 *                      network voice (`localService: false`)
 *   UNAVAILABLE        no voice for the language; a voice in another language
 *                      is never counted
 *
 * (Open decision 1 in docs/i18n/kt3-language-services-design.md: if the owner
 * reads LOCAL/OFFLINE the other way round, swap the two returns below.)
 */
export function ttsAvailability(voices: readonly VoiceLike[] | null | undefined, lang: string): LanguageServiceState {
  const matching = (voices ?? []).filter((v) => speaksLanguage(v, lang));
  if (matching.some((v) => v.localService === true)) return "AVAILABLE_OFFLINE";
  if (matching.length > 0) return "AVAILABLE_LOCAL";
  return "UNAVAILABLE";
}
