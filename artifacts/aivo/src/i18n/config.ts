/**
 * Web locale configuration — now a thin adapter over the canonical, platform-wide registry
 * in `@aivo/i18n-contract`. The list of languages, their native names, writing direction,
 * RTL set, og:locale, and hreflang values are declared ONCE in the contract and consumed
 * here so the web app, help-center, mobile, the translation tooling, and the backend
 * services can never drift. Only the web-routing helpers (`localePath`, `stripLocalePrefix`)
 * remain app-specific.
 */
import {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  LOCALE_COOKIE as CONTRACT_LOCALE_COOKIE,
  LOCALE_NATIVE_NAMES,
  OG_LOCALE,
  HREFLANG,
  RTL_SCRIPT_LOCALES,
  isSupportedLocale,
  isRTL as contractIsRTL,
  dirForLocale as contractDirForLocale,
  type SupportedLocale,
  type Direction as ContractDirection,
} from "@aivo/i18n-contract";

export const locales = SUPPORTED_LOCALES;
export type Locale = SupportedLocale;
export const defaultLocale: Locale = DEFAULT_LOCALE;

export const LOCALE_COOKIE = CONTRACT_LOCALE_COOKIE;

/** Endonyms (each language named in its own language). */
export const localeNames: Record<Locale, string> = LOCALE_NATIVE_NAMES;

export function isValidLocale(value: string): value is Locale {
  return isSupportedLocale(value);
}

/** OpenGraph `og:locale` value per app locale (language_TERRITORY). */
export const ogLocale: Record<Locale, string> = OG_LOCALE;

/** BCP-47 `hreflang` value per app locale (script/region-qualified where it matters for SEO). */
export const hreflang: Record<Locale, string> = HREFLANG;

/**
 * Map a logical, locale-agnostic path (e.g. "/how-it-works" or "/") to the public URL
 * for a given locale. The default locale is served unprefixed (canonical); every other
 * locale is served under a "/<locale>" prefix that the middleware strips on the way in.
 */
export function localePath(locale: string, path: string): string {
  const clean = path === "/" ? "" : path.replace(/\/+$/, "");
  if (locale === defaultLocale) return clean || "/";
  return `/${locale}${clean}`;
}

/** Strip a leading "/<locale>" segment from a path, returning the logical (unprefixed) path. */
export function stripLocalePrefix(path: string): { locale: Locale | null; path: string } {
  const seg = path.split("/")[1] ?? "";
  if (isValidLocale(seg)) {
    const rest = path.slice(seg.length + 1);
    return { locale: seg, path: rest === "" ? "/" : rest };
  }
  return { locale: null, path };
}

/** Right-to-left scripts. `ar` ships today; the rest are recognized for future locales. */
export const RTL_LOCALES: ReadonlySet<string> = RTL_SCRIPT_LOCALES;

export function isRTL(locale: string): boolean {
  return contractIsRTL(locale);
}

export type Direction = ContractDirection;
export function dirForLocale(locale: string): Direction {
  return contractDirForLocale(locale);
}
