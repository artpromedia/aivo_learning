import { getRequestConfig } from "next-intl/server";
import type { AbstractIntlMessages } from "next-intl";
import { cookies, headers } from "next/headers";
import { defaultLocale, isValidLocale, LOCALE_COOKIE, dirForLocale, type Locale } from "./config";

// Re-export the locale API that server code and tests import from this module.
export { locales, defaultLocale, LOCALE_COOKIE } from "./config";
export type AppLocale = Locale;

/** Writing direction for a locale ("rtl" for Arabic/Hebrew/Persian/Urdu, else "ltr").
 *  Null-safe wrapper over config's dirForLocale so callers can pass an unknown value. */
export function localeDirection(locale: string | undefined | null): "rtl" | "ltr" {
  return dirForLocale((locale ?? "").trim().toLowerCase());
}

/** Validate a raw cookie/header value against supported locales (base code, case-insensitive). */
export function negotiateLocale(raw: string | undefined | null): Locale {
  const base = (raw ?? "").trim().toLowerCase().replaceAll("_", "-").split("-")[0] ?? "";
  return isValidLocale(base) ? base : defaultLocale;
}

/**
 * Resolve the active locale, in priority order:
 *   1. x-aivo-locale request header (set by the middleware when a "/<locale>" URL is rewritten,
 *      so locale-prefixed marketing pages always render in the URL's language).
 *   2. aivo_locale cookie (the switcher choice / family-stored preference).
 *   3. Accept-Language negotiation.
 *   4. default locale.
 */
async function resolveLocale(): Promise<Locale> {
  const h = await headers();
  const fromUrl = h.get("x-aivo-locale");
  if (fromUrl && isValidLocale(fromUrl)) return fromUrl;

  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (cookie && isValidLocale(cookie)) return cookie;

  const accept = h.get("accept-language") ?? "";
  for (const part of accept.split(",")) {
    const code = part.split(";")[0]?.trim().split("-")[0]?.toLowerCase() ?? "";
    if (isValidLocale(code)) return code;
  }
  return defaultLocale;
}

type Messages = Record<string, unknown>;

/** Deep-merge `over` onto `base`; skips empty/nullish overrides so untranslated keys
 *  keep the English source. Objects merge recursively; scalars/arrays replace. */
export function deepMerge(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    if (v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b)) {
      out[k] = deepMerge(b as Messages, v as Messages);
    } else if (v !== undefined && v !== null && v !== "") {
      out[k] = v;
    }
  }
  return out;
}

/** Load a locale's messages, deep-merged over English so a partial translation
 *  gracefully falls back to the source string instead of throwing. */
export async function loadMessages(locale: Locale): Promise<Messages> {
  const en = (await import("../../messages/en.json")).default as Messages;
  if (locale === defaultLocale) return en;
  try {
    const translated = (await import(`../../messages/${locale}.json`)).default as Messages;
    return deepMerge(en, translated);
  } catch {
    // No catalog yet for this locale -> English fallback (every key still resolves).
    return en;
  }
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  return { locale, messages: (await loadMessages(locale)) as AbstractIntlMessages };
});
