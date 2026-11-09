/**
 * Tutor response-language resolution + directive.
 *
 * Ports ai-svc `prompt_builder.py` (normalize/resolve locale + the language
 * directive) into the IN-APP brain so the Brain Clone honours the learner's
 * chosen language on the LIVE Stage path (apps/web orchestrator) — not only on
 * the ai-svc tutor endpoints, which this app does not drive.
 *
 * Precedence (effectiveLocale): an explicit caller locale (a UI override) wins,
 * but ONLY when it resolves to a supported language — a non-empty typo must
 * fall through to the stored language profile, then any family/tenant cascade
 * default, then English. The stored value may be a free-text NAME ("German",
 * "Spanish") rather than a BCP-47 code, so resolution accepts both. A resolver
 * that swallowed unknown input as English would silently revert a learner
 * enrolled in another language — the exact bug class this guards against.
 */

import { LOCALE_ENGLISH_NAMES, DEFAULT_LOCALE as CONTRACT_DEFAULT_LOCALE } from "@aivo/i18n-contract";

export const DEFAULT_LOCALE = CONTRACT_DEFAULT_LOCALE;

/** BCP-47 base locale → human-readable language name. Sourced from the canonical
 *  locale registry (`@aivo/i18n-contract`) so the in-app brain, ai-svc, and every
 *  other surface agree on language names (incl. "Chinese (Simplified)"). */
export const LANGUAGE_NAMES: Record<string, string> = { ...LOCALE_ENGLISH_NAMES };

/** English name (lowercased) → base code. Reverse of LANGUAGE_NAMES plus a few
 * common aliases so a stored preference like "Mandarin" or "Deutsch" resolves. */
const LANGUAGE_NAME_TO_LOCALE: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(LANGUAGE_NAMES).map(([code, name]) => [name.toLowerCase(), code]),
  ),
  chinese: "zh",
  mandarin: "zh",
  "simplified chinese": "zh",
  "brazilian portuguese": "pt",
  "portuguese (brazil)": "pt",
  castilian: "es",
  deutsch: "de",
};

/**
 * The brain-svc /context `language_profile` shape. camelCase as stored in
 * `@aivo/db` `language_profiles`; snake_case is tolerated because brain-svc
 * /context returns that form. All fields are optional free text (name or code).
 */
export interface LanguageProfile {
  preferredInstructionLanguage?: string | null;
  primaryLanguage?: string | null;
  dominantLanguage?: string | null;
  preferred_instruction_language?: string | null;
  primary_language?: string | null;
  dominant_language?: string | null;
}

/** Normalise "es-MX" / "ES" / " fr_CA " → base code; DEFAULT_LOCALE otherwise. */
export function normalizeLocale(locale?: string | null): string {
  if (!locale) return DEFAULT_LOCALE;
  const base = String(locale).trim().toLowerCase().replace(/_/g, "-").split("-")[0];
  return base in LANGUAGE_NAMES ? base : DEFAULT_LOCALE;
}

/** Resolve a code ("es-MX") OR an English name ("Spanish") to a base code, or
 * null when empty/unrecognised — so callers can fall through to the next source. */
export function resolveLocaleOpt(value?: string | null): string | null {
  if (!value) return null;
  const raw = String(value).trim().toLowerCase();
  if (raw in LANGUAGE_NAME_TO_LOCALE) return LANGUAGE_NAME_TO_LOCALE[raw];
  const base = raw.replace(/_/g, "-").split("-")[0];
  return base in LANGUAGE_NAMES ? base : null;
}

/** Like resolveLocaleOpt but falls back to DEFAULT_LOCALE. */
export function resolveLocale(value?: string | null): string {
  return resolveLocaleOpt(value) ?? DEFAULT_LOCALE;
}

/** Pull the learner's instruction language out of a language profile:
 * preferred-instruction → primary → (Lingua) dominant. Null when none resolves. */
export function localeFromLanguageProfile(profile?: LanguageProfile | null): string | null {
  if (!profile) return null;
  const candidates = [
    profile.preferredInstructionLanguage ?? profile.preferred_instruction_language,
    profile.primaryLanguage ?? profile.primary_language,
    profile.dominantLanguage ?? profile.dominant_language,
  ];
  for (const c of candidates) {
    const resolved = resolveLocaleOpt(c);
    if (resolved) return resolved;
  }
  return null;
}

export interface EffectiveLocaleInput {
  /** Explicit UI override (caller-supplied). Wins only when it resolves. */
  explicit?: string | null;
  /** The learner's stored language profile (Brain Clone / family-svc). */
  languageProfile?: LanguageProfile | null;
  /** Lower-priority cascade defaults, highest-first — e.g. [familyDefault, tenantDefault]. */
  defaults?: (string | null | undefined)[];
}

/** The locale the tutor should actually respond in, applying full precedence. */
export function effectiveLocale({ explicit, languageProfile, defaults = [] }: EffectiveLocaleInput): string {
  const fromExplicit = resolveLocaleOpt(explicit);
  if (fromExplicit) return fromExplicit;
  const fromProfile = localeFromLanguageProfile(languageProfile);
  if (fromProfile) return fromProfile;
  for (const d of defaults) {
    const resolved = resolveLocaleOpt(d);
    if (resolved) return resolved;
  }
  return DEFAULT_LOCALE;
}

/**
 * System-prompt block that pins the tutor's response language. Always rendered
 * (even for English) so the model can't drift back to its default when a
 * learner switches mid-session. Mirrors ai-svc `_build_language_directive`.
 */
export function buildLanguageDirective(locale: string): string {
  const code = normalizeLocale(locale);
  const language = LANGUAGE_NAMES[code] ?? LANGUAGE_NAMES[DEFAULT_LOCALE];
  const lines = [
    "\n## Response Language",
    `The learner has selected ${language} as their interface language.`,
    `Respond entirely in ${language}, including all explanations, examples, encouragement, hints, and feedback.`,
    `Use natural, age-appropriate phrasing for that language. Do not switch to another language unless the learner writes in one, in which case you may briefly acknowledge in their language and then continue teaching in ${language}.`,
  ];
  if (code !== DEFAULT_LOCALE) {
    // Reinforce that subject vocabulary stays teachable — gloss technical English
    // terms rather than silently keeping them in English.
    lines.push(
      `Translate or gloss subject-specific vocabulary so the learner sees both the ${language} term and, when useful, a short parenthetical English note (format example: 'fracción (fraction)').`,
    );
  }
  return lines.join("\n");
}

// Common English function words — used to spot English text leaking into a
// non-English response (the silent-revert bug class). Whole-word, lowercased.
const ENGLISH_MARKERS =
  /\b(the|you|your|you're|and|is|are|to|let's|let|keep|going|great|try|next|break|time|work|today|we'll|ready|watch|smaller|step|this|that|here|nice|good|effort)\b/gi;

// Per-locale cue markers (diacritics + frequent function words) that strongly
// indicate the text IS in that language. Presence of any cue means we do NOT
// flag a mismatch — conservative, to avoid false positives on short utterances.
const LOCALE_CUES: Record<string, RegExp> = {
  de: /[äöüß]|\b(und|du|das|nicht|ist|wir|wie|dein|deine|machst|weiter|noch|einmal|schau|bereit|großartig|nächste|aufgabe|gemeinsam|pause)\b/i,
  es: /[ñ¿¡áéíóú]|\b(el|la|los|las|que|y|está|tú|tu|vamos|sigue|gran|trabajo|intenta|juntos|pausa)\b/i,
  fr: /[àâçéèêëîïôùû]|\b(le|les|la|tu|et|est|nous|vas|continue|essaie|prochaine|ensemble|bravo|pause)\b/i,
  pt: /[ãõáéíóúâêç]|\b(o|os|as|que|está|você|vamos|continua|ótimo|trabalho|tente|juntos|pausa)\b/i,
  zh: /[一-鿿]/,
  ja: /[぀-ヿ一-鿿]/,
  ko: /[가-힯]/,
  ar: /[؀-ۿ]/,
  hi: /[ऀ-ॿ]/,
};

/**
 * Heuristic check that `text` is NOT in `expectedLocale` — the safety net for the
 * silent-revert bug class (a model drifting back to English on a non-English turn).
 * Conservative by design: only true when the text shows clear English markers AND
 * zero cues for the expected language. Never flags when English is expected (English
 * is the base) or for very short text.
 */
export function isLanguageMismatch(text: string, expectedLocale: string): boolean {
  const code = normalizeLocale(expectedLocale);
  if (code === DEFAULT_LOCALE) return false; // we don't police English (the base)
  const t = (text ?? "").trim();
  if (t.length < 8) return false; // too short to judge reliably
  const cue = LOCALE_CUES[code];
  if (cue && cue.test(t)) return false; // has expected-language cues → accept
  const englishHits = (t.match(ENGLISH_MARKERS) ?? []).length;
  return englishHits >= 2; // looks English, with no cue for the expected language
}
