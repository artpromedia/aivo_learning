import { getRequestConfig } from "next-intl/server";

/** Ten customer-facing locales; Arabic is the RTL locale. Mirrors packages/i18n-contract. */
export const locales = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
export const rtlLocales: ReadonlySet<Locale> = new Set(["ar"]);
export const dirForLocale = (l: Locale) => (rtlLocales.has(l) ? "rtl" : "ltr");
export const isValidLocale = (v: string): v is Locale => (locales as readonly string[]).includes(v);

export default getRequestConfig(async ({ locale }) => ({
  messages: (await import(`../messages/${isValidLocale(locale) ? locale : defaultLocale}.json`)).default,
}));
