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

export const DEFAULT_LOCALE = "en";

/** BCP-47 base locale → human-readable language name. Matches ai-svc. */
export const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  es: "Spanish",
  fr: "French",
  de: "German",
  pt: "Portuguese",
  zh: "Chinese (Simplified)",
  ja: "Japanese",
  ko: "Korean",
  ar: "Arabic",
  hi: "Hindi",
};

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
