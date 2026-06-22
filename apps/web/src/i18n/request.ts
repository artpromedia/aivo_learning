import { getRequestConfig } from "next-intl/server";
import type { AbstractIntlMessages } from "next-intl";
import { cookies } from "next/headers";

/**
 * next-intl request config with locale negotiation.
 *
 * English is the source of truth. A locale is negotiated from the `aivo_locale`
 * cookie (set when a family chooses their language). Each non-English catalog is
 * DEEP-MERGED over English, so a partial translation gracefully falls back to the
 * source string instead of throwing a missing-message error — new locales can ship
 * incrementally (translate the high-traffic surfaces first).
 */
export const locales = ["en", "de", "es", "fr", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
export type AppLocale = (typeof locales)[number];
export const defaultLocale: AppLocale = "en";

export const LOCALE_COOKIE = "aivo_locale";

/** Validate a raw cookie/header value against supported locales (base code). */
export function negotiateLocale(raw: string | undefined | null): AppLocale {
  const base = (raw ?? "").trim().toLowerCase().replace(/_/g, "-").split("-")[0];
  return (locales as readonly string[]).includes(base) ? (base as AppLocale) : defaultLocale;
}

/** Right-to-left scripts. Arabic ships today; the rest are future-proofing. */
const RTL_BASE = new Set(["ar", "he", "fa", "ur"]);

/** Writing direction for a locale — "rtl" for Arabic/Hebrew/Persian/Urdu, else "ltr".
 * Drives <html dir> so RTL languages lay out and mirror correctly. */
export function localeDirection(locale: string | undefined | null): "rtl" | "ltr" {
  const base = (locale ?? "").trim().toLowerCase().replace(/_/g, "-").split("-")[0];
  return RTL_BASE.has(base) ? "rtl" : "ltr";
}

type Messages = Record<string, unknown>;

/** Deep-merge `over` onto `base`; skips empty/nullish overrides so untranslated
 * keys keep the English source. Objects merge recursively; scalars/arrays replace. */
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

/** Load a locale's messages, merged over English for graceful fallback. */
export async function loadMessages(locale: AppLocale): Promise<Messages> {
  const en = (await import("../../messages/en.json")).default as Messages;
  if (locale === defaultLocale) return en;
  const translated = (await import(`../../messages/${locale}.json`)).default as Messages;
  return deepMerge(en, translated);
}

export default getRequestConfig(async () => {
  const store = await cookies();
  const locale = negotiateLocale(store.get(LOCALE_COOKIE)?.value);
  return { locale, messages: (await loadMessages(locale)) as AbstractIntlMessages };
});
