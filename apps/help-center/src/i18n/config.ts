/**
 * Locale configuration for the Help Center — mirrors apps/web's locale registry
 * (the single AIVO source of truth for shipped languages, display names, and text
 * direction) so help.aivolearning.com stays in lockstep with the product locales.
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

/** BCP-47 `hreflang` value per app locale (script/region-qualified for SEO). */
export const hreflang: Record<Locale, string> = {
  en: "en", es: "es", fr: "fr", de: "de", pt: "pt-BR",
  zh: "zh-Hans", ja: "ja", ko: "ko", ar: "ar", hi: "hi",
};

/**
 * Map a logical, locale-agnostic path (e.g. "/getting-started" or "/") to the
 * public URL for a given locale. The default locale is served unprefixed
 * (canonical); every other locale is served under a "/<locale>" prefix that the
 * middleware strips on the way in.
 */
export function localePath(locale: string, path: string): string {
  const clean = path === "/" ? "" : path.replace(/\/+$/, "");
  if (locale === defaultLocale) return clean || "/";
  return `/${locale}${clean}`;
}

/** Strip a leading "/<locale>" segment from a path, returning the logical path. */
export function stripLocalePrefix(path: string): { locale: Locale | null; path: string } {
  const seg = path.split("/")[1] ?? "";
  if (isValidLocale(seg)) {
    const rest = path.slice(seg.length + 1);
    return { locale: seg, path: rest === "" ? "/" : rest };
  }
  return { locale: null, path };
}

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
