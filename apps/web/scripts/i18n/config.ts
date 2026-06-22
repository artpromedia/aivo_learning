import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Locale + model configuration for the machine-translation pass.
 *
 * English is the source of truth (apps/web/messages/en.json). These locales mirror
 * `src/i18n/request.ts` — kept in lock-step by `config.test.ts`, which fails CI if the
 * two ever drift.
 */
export const SOURCE_LOCALE = "en" as const;
export const TARGET_LOCALES = ["de", "es", "fr", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
export type TargetLocale = (typeof TARGET_LOCALES)[number];
export const ALL_LOCALES = [SOURCE_LOCALE, ...TARGET_LOCALES] as const;

/** Native name of each language — used in the translation prompt. */
export const LOCALE_ENDONYMS: Record<string, string> = {
  en: "English", de: "Deutsch", es: "Español", fr: "Français", pt: "Português",
  zh: "中文", ja: "日本語", ko: "한국어", ar: "العربية", hi: "हिन्दी",
};

/** English name of each target language — the model grounds better with both. */
export const LOCALE_ENGLISH_NAMES: Record<string, string> = {
  de: "German", es: "Spanish", fr: "French", pt: "Portuguese", zh: "Simplified Chinese",
  ja: "Japanese", ko: "Korean", ar: "Arabic", hi: "Hindi",
};

/**
 * Tone-critical, human-facing surfaces. These are read by children (learner.*) or are
 * the public-facing brand voice (marketing.*), so they get the strongest model. Everything
 * else (admin, integrations, …) uses the cheaper default — quality still gated by review.
 */
export const TONE_CRITICAL_NAMESPACES = new Set([
  "learner", "marketing", "mobile", "onboarding", "auth", "common", "homeworkHelper",
]);

export const MODEL_TONE_CRITICAL = "claude-opus-4-8";
export const MODEL_DEFAULT = "claude-sonnet-4-6";

/** Pick the model for a namespace, honouring an explicit `--model` override. */
export function modelForNamespace(namespace: string, override?: string): string {
  if (override) return override;
  return TONE_CRITICAL_NAMESPACES.has(namespace) ? MODEL_TONE_CRITICAL : MODEL_DEFAULT;
}

/** apps/web/messages — resolved relative to this file, independent of cwd. */
export const MESSAGES_DIR = fileURLToPath(new URL("../../messages/", import.meta.url));

export function catalogPath(locale: string): string {
  return path.join(MESSAGES_DIR, `${locale}.json`);
}
