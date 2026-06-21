import { getRequestConfig } from "next-intl/server";
import type { AbstractIntlMessages } from "next-intl";
import { cookies, headers } from "next/headers";
import { defaultLocale, isValidLocale, LOCALE_COOKIE, type Locale } from "./config";

/**
 * Resolve the active locale, in priority order:
 *   1. `x-aivo-locale` request header — set by the middleware when a "/<locale>" URL is rewritten,
 *      so locale-prefixed pages always render in the URL's language regardless of cookie state.
 *   2. explicit `aivo_locale` cookie (the user's switcher choice / sticky preference).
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

type Dict = Record<string, unknown>;
/** Deep-merge a locale's messages over English so untranslated keys fall back gracefully. */
function deepMerge(base: Dict, over: Dict): Dict {
  const out: Dict = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b)
      ? deepMerge(b as Dict, v as Dict)
      : v;
  }
  return out;
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  const en = (await import("../../messages/en.json")).default as Dict;
  let messages: Dict = en;
  if (locale !== defaultLocale) {
    try {
      const localized = (await import(`../../messages/${locale}.json`)).default as Dict;
      messages = deepMerge(en, localized);
    } catch {
      // No catalog yet for this locale → English fallback (every key still resolves).
    }
  }
  return { locale, messages: messages as AbstractIntlMessages };
});
