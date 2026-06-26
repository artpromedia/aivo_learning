/**
 * Shared locale-aware formatting contracts.
 *
 * The brief is explicit: never hand-format dates/numbers/currency/lists. Store canonical
 * values (ISO dates, minor-unit integers, USD amounts) and format at the edge through `Intl`,
 * keyed off the locale's BCP-47 tags in the registry. These helpers are the single approved
 * way to do that, so a `$39.99` renders as `39,99 $` in fr and `US$ 39,99` in pt-BR while the
 * stored value stays `3999` USD.
 *
 * Zero-dependency: `Intl` is built into Node ≥ 22 and React Native (Hermes Intl). Formatter
 * construction is memoized because `new Intl.*Format` is comparatively expensive.
 */
import {
  LOCALES,
  coerceToSupported,
  type SupportedLocale,
} from "./index.js";

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat | Intl.ListFormat | Intl.PluralRules>();

function memo<T>(key: string, make: () => T): T {
  const hit = cache.get(key);
  if (hit) return hit as T;
  const made = make();
  cache.set(key, made as never);
  return made;
}

function def(locale: SupportedLocale | string) {
  return LOCALES[coerceToSupported(locale)];
}

/* ------------------------------- numbers ------------------------------ */

export function formatNumber(
  value: number,
  locale: SupportedLocale | string,
  options?: Intl.NumberFormatOptions,
): string {
  const tag = def(locale).numberLocale;
  return memo(`n:${tag}:${JSON.stringify(options ?? {})}`, () =>
    new Intl.NumberFormat(tag, options),
  ).format(value);
}

export function formatPercent(
  /** A ratio: 0.42 → "42%". */
  ratio: number,
  locale: SupportedLocale | string,
  options?: Intl.NumberFormatOptions,
): string {
  return formatNumber(ratio, locale, { style: "percent", maximumFractionDigits: 0, ...options });
}

/**
 * Format a money amount. `amountMinor` is in the currency's minor unit (cents) to avoid float
 * drift — `3999` USD → "$39.99" (en) / "39,99 $" (fr). Currency stays canonical (USD); only
 * presentation localizes, exactly as the brief requires.
 */
export function formatCurrency(
  amountMinor: number,
  currency: string,
  locale: SupportedLocale | string,
  options?: Intl.NumberFormatOptions,
): string {
  const tag = def(locale).numberLocale;
  const major = amountMinor / 100;
  return memo(`c:${tag}:${currency}:${JSON.stringify(options ?? {})}`, () =>
    new Intl.NumberFormat(tag, { style: "currency", currency, ...options }),
  ).format(major);
}

export function formatUnit(
  value: number,
  unit: string,
  locale: SupportedLocale | string,
  options?: Intl.NumberFormatOptions,
): string {
  return formatNumber(value, locale, { style: "unit", unit, unitDisplay: "long", ...options });
}

/** Force Western (Latin) digits even for locales whose default is another numbering system —
 *  use for codes, PINs, phone numbers, and IDs that must read identically across locales. */
export function withLatinDigits(locale: SupportedLocale | string): string {
  const tag = def(locale).numberLocale;
  return tag.includes("-u-nu-") ? tag : `${tag}-u-nu-latn`;
}

/* -------------------------------- dates ------------------------------- */

export function formatDate(
  value: Date | number | string,
  locale: SupportedLocale | string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
  const tag = def(locale).dateLocale;
  const date = value instanceof Date ? value : new Date(value);
  return memo(`d:${tag}:${JSON.stringify(options)}`, () =>
    new Intl.DateTimeFormat(tag, options),
  ).format(date);
}

export function formatTime(
  value: Date | number | string,
  locale: SupportedLocale | string,
  options: Intl.DateTimeFormatOptions = { timeStyle: "short" },
): string {
  return formatDate(value, locale, options);
}

/** Locale-aware relative time, e.g. `formatRelativeTime(-3, "day", "es")` → "hace 3 días". */
export function formatRelativeTime(
  value: number,
  unit: Intl.RelativeTimeFormatUnit,
  locale: SupportedLocale | string,
  options: Intl.RelativeTimeFormatOptions = { numeric: "auto" },
): string {
  const tag = def(locale).dateLocale;
  return memo(`r:${tag}:${JSON.stringify(options)}`, () =>
    new Intl.RelativeTimeFormat(tag, options),
  ).format(value, unit);
}

/* -------------------------------- lists ------------------------------- */

export function formatList(
  items: string[],
  locale: SupportedLocale | string,
  options: Intl.ListFormatOptions = { style: "long", type: "conjunction" },
): string {
  const tag = def(locale).dateLocale;
  return memo(`l:${tag}:${JSON.stringify(options)}`, () =>
    new Intl.ListFormat(tag, options),
  ).format(items);
}

/* ------------------------------- plurals ------------------------------ */

/** The CLDR plural category for `count` in `locale` — drives ICU `{count, plural, …}` selection. */
export function pluralCategory(
  count: number,
  locale: SupportedLocale | string,
  options?: Intl.PluralRulesOptions,
): Intl.LDMLPluralRule {
  const tag = def(locale).pluralRulesLocale;
  return memo(`p:${tag}:${JSON.stringify(options ?? {})}`, () =>
    new Intl.PluralRules(tag, options),
  ).select(count);
}

/** The set of plural categories a locale uses (e.g. ar → zero/one/two/few/many/other). */
export function pluralCategories(locale: SupportedLocale | string): Intl.LDMLPluralRule[] {
  const tag = def(locale).pluralRulesLocale;
  return new Intl.PluralRules(tag).resolvedOptions().pluralCategories as Intl.LDMLPluralRule[];
}

/* ------------------------------ bundle -------------------------------- */

/** A bound set of formatters for one locale — convenient for components. */
export function makeFormatters(locale: SupportedLocale | string) {
  return {
    number: (v: number, o?: Intl.NumberFormatOptions) => formatNumber(v, locale, o),
    percent: (v: number, o?: Intl.NumberFormatOptions) => formatPercent(v, locale, o),
    currency: (minor: number, ccy: string, o?: Intl.NumberFormatOptions) =>
      formatCurrency(minor, ccy, locale, o),
    unit: (v: number, u: string, o?: Intl.NumberFormatOptions) => formatUnit(v, u, locale, o),
    date: (v: Date | number | string, o?: Intl.DateTimeFormatOptions) => formatDate(v, locale, o),
    time: (v: Date | number | string, o?: Intl.DateTimeFormatOptions) => formatTime(v, locale, o),
    relativeTime: (
      v: number,
      u: Intl.RelativeTimeFormatUnit,
      o?: Intl.RelativeTimeFormatOptions,
    ) => formatRelativeTime(v, u, locale, o),
    list: (items: string[], o?: Intl.ListFormatOptions) => formatList(items, locale, o),
    pluralCategory: (n: number, o?: Intl.PluralRulesOptions) => pluralCategory(n, locale, o),
  };
}

/** Test/HMR helper — clear the memoized formatter cache. */
export function __clearFormatterCache(): void {
  cache.clear();
}
