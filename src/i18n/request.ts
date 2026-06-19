import { getRequestConfig } from "next-intl/server";

/**
 * next-intl request config (single-locale for Phase 1).
 * English is the source of truth; the structure is ready for more locales —
 * add messages/<locale>.json and a locale negotiator with no component changes.
 */
export const locales = ["en"] as const;
export const defaultLocale = "en";
export type AppLocale = (typeof locales)[number];

export default getRequestConfig(async () => {
  const locale = defaultLocale;
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
