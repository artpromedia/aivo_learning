/**
 * Locale configuration — the single source of truth for which languages the app ships,
 * their display names, and text direction. Mirrored by the request config, the language
 * switcher, and the (future) middleware.
 */
export const locales = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const LOCALE_COOKIE = "aivo_locale";

/** Endonyms (each language named in its own language). */
export const localeNames: Record<Locale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  pt: "Português",
  zh: "中文",
  ja: "日本語",
  ko: "한국어",
  ar: "العربية",
  hi: "हिन्दी",
};

export function isValidLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

/** OpenGraph `og:locale` value per app locale (language_TERRITORY). */
export const ogLocale: Record<Locale, string> = {
  en: "en_US", es: "es_ES", fr: "fr_FR", de: "de_DE", pt: "pt_BR",
  zh: "zh_CN", ja: "ja_JP", ko: "ko_KR", ar: "ar_AR", hi: "hi_IN",
};

/** Right-to-left scripts. `ar` ships today; the rest are recognized for future locales. */
export const RTL_LOCALES: ReadonlySet<string> = new Set(["ar", "he", "fa", "ur", "ps", "sd", "yi"]);

export function isRTL(locale: string): boolean {
  const primary = locale.split("-")[0]?.toLowerCase() ?? locale.toLowerCase();
  return RTL_LOCALES.has(primary);
}

export type Direction = "rtl" | "ltr";
export function dirForLocale(locale: string): Direction {
  return isRTL(locale) ? "rtl" : "ltr";
}
