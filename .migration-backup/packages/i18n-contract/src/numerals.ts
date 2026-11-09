/**
 * Locale numerals for typed answers (K-T3).
 *
 * ONE pure normaliser every answer-comparison site shares: the server's scene
 * grader, the lesson-shell client parse, task-support equations, the banked
 * domain scorers, stage-surface scoring and scratch-pad typed text.
 *
 * Rules:
 *  - The EXPECTED ANSWER's locale decides how separators are read. "1,234"
 *    is 1234 in `en` and 1.234 in `de`; the learner's UI or response language
 *    never re-reads a separator.
 *  - Digits are never ambiguous, so every digit script the platform reads is
 *    folded in any non-English context: Arabic-Indic, Eastern Arabic-Indic,
 *    Devanagari, Bengali and full-width — the set lesson-shell
 *    `normalizeDigits` folds for every locale since FE-T1 — plus the
 *    full-width ASCII forms a ja/zh IME types.
 *  - A separator the answer locale does not use, or a lone grouping mark that
 *    does not form a group ("1.5" in `de`), is AMBIGUOUS — never silently read
 *    as a different number. Callers treat ambiguous as "please check", never
 *    as wrong.
 *  - English is the canonical form. Callers keep their existing English code
 *    path and use this module only behind a non-English language input
 *    ({@link isNonEnglishNumeralContext}), so English grading is unchanged.
 *
 * The conventions below are written out (CLDR-based) rather than read from
 * `Intl`: ICU output differs by runtime (the `fr` group is U+202F in Node 22,
 * `ar` digits depend on the numbering system), and a grader must be
 * deterministic. Machine-drafted data: review with native speakers (L-4).
 *
 * Zero-dependency (React Native and Node safe).
 */
import { normalizeToSupported, type SupportedLocale } from "./index.js";

/** Native digit scripts (CLDR numbering-system ids) folded to ASCII 0-9. */
export type NumeralDigitScript = "arab" | "arabext" | "deva" | "beng" | "fullwide";

const DIGIT_ZERO: Readonly<Record<NumeralDigitScript, number>> = Object.freeze({
  arab: 0x0660, // Arabic-Indic ٠-٩
  arabext: 0x06f0, // Eastern Arabic-Indic ۰-۹
  deva: 0x0966, // Devanagari ०-९
  beng: 0x09e6, // Bengali ০-৯
  fullwide: 0xff10, // full-width ０-９
});

/**
 * Every digit script folded in a non-English context — the same set as
 * lesson-shell `normalizeDigits` (FE-T1), so a digit main accepts in any
 * locale is never refused here.
 */
export const NUMERAL_DIGIT_SCRIPTS: readonly NumeralDigitScript[] = Object.freeze([
  "arab",
  "arabext",
  "deva",
  "beng",
  "fullwide",
]);

export interface NumeralConvention {
  locale: SupportedLocale;
  /** Accepted decimal separators (first = the locale's usual one). */
  decimal: readonly string[];
  /** Accepted grouping separators. " " stands for every space variant. */
  grouping: readonly string[];
  /** Also accept Indian grouping (1,23,45,678) alongside groups of three. */
  indianGrouping: boolean;
  /** The locale's own native digit scripts (spoken-answer matching uses these). */
  digits: readonly NumeralDigitScript[];
}

/** One row per supported locale. A decimal mark is never also a grouping mark. */
export const NUMERAL_CONVENTIONS: Readonly<Record<SupportedLocale, NumeralConvention>> = Object.freeze({
  en: { locale: "en", decimal: ["."], grouping: [","], indianGrouping: false, digits: [] },
  es: { locale: "es", decimal: [","], grouping: [".", " "], indianGrouping: false, digits: [] },
  fr: { locale: "fr", decimal: [","], grouping: [" "], indianGrouping: false, digits: [] },
  de: { locale: "de", decimal: [","], grouping: [".", " "], indianGrouping: false, digits: [] },
  pt: { locale: "pt", decimal: [","], grouping: [".", " "], indianGrouping: false, digits: [] },
  zh: { locale: "zh", decimal: ["."], grouping: [","], indianGrouping: false, digits: ["fullwide"] },
  ja: { locale: "ja", decimal: ["."], grouping: [","], indianGrouping: false, digits: ["fullwide"] },
  ko: { locale: "ko", decimal: ["."], grouping: [","], indianGrouping: false, digits: [] },
  ar: { locale: "ar", decimal: ["٫", "."], grouping: ["٬", ","], indianGrouping: false, digits: ["arab", "arabext"] },
  hi: { locale: "hi", decimal: ["."], grouping: [","], indianGrouping: true, digits: ["deva"] },
});

/** Every character any convention uses as a separator (after folding). */
const KNOWN_SEPARATORS = new Set([",", ".", " ", "٫", "٬", "'", "’"]);

/** Where the answer key and the learner's answer come from. */
export interface NumeralLocaleContext {
  /** The locale the expected answer is written in (the served content language). */
  answerLocale?: string | null;
  /**
   * The learner's response language. It never re-reads a separator; it only
   * lets an Arabic speaker's own marks (٫ ٬), which are unambiguous, be read
   * in any item.
   */
  inputLocale?: string | null;
}

/** The convention for a locale tag; unknown or empty tags read as English. */
export function numeralConventionFor(locale: string | null | undefined): NumeralConvention {
  return NUMERAL_CONVENTIONS[normalizeToSupported(locale) ?? "en"];
}

/**
 * True when the context names a supported locale other than English. This is
 * the switch every comparison site uses: false keeps today's English code path.
 */
export function isNonEnglishNumeralContext(context: NumeralLocaleContext | null | undefined): boolean {
  if (!context) return false;
  return [context.answerLocale, context.inputLocale].some((tag) => {
    const locale = normalizeToSupported(tag);
    return locale !== null && locale !== "en";
  });
}

/** The union of the native digit scripts the given locales use (their own scripts only). */
export function numeralDigitScriptsFor(...locales: Array<string | null | undefined>): NumeralDigitScript[] {
  const out = new Set<NumeralDigitScript>();
  for (const tag of locales) for (const script of numeralConventionFor(tag).digits) out.add(script);
  return [...out];
}

/** Fold the given native digit scripts to ASCII; every other character is kept. */
export function foldDigitScripts(input: string, scripts: Iterable<NumeralDigitScript>): string {
  const zeros = [...new Set(scripts)].map((script) => DIGIT_ZERO[script]);
  if (zeros.length === 0) return input;
  return Array.from(input, (char) => {
    const code = char.codePointAt(0)!;
    for (const zero of zeros) if (code >= zero && code <= zero + 9) return String(code - zero);
    return char;
  }).join("");
}

/** Fold the native digits of the given locales (their own scripts only) to ASCII. */
export function foldNumeralDigits(input: string, ...locales: Array<string | null | undefined>): string {
  return foldDigitScripts(input, numeralDigitScriptsFor(...locales));
}

/**
 * Fold the characters a learner's keyboard or IME produces to the ASCII forms
 * the parser reads: every digit script in {@link NUMERAL_DIGIT_SCRIPTS}, the
 * full-width ASCII forms a ja/zh IME types (．，＋＝？（）…, U+FF01–FF5E),
 * every space variant, minus-sign variants, and bidi marks that ride along in
 * RTL input. Separators are kept; only the answer locale may interpret them.
 * Callers use it only behind a non-English language input.
 */
export function foldNumeralInput(input: string): string {
  return foldDigitScripts(input, NUMERAL_DIGIT_SCRIPTS)
    .replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ")
    .replace(/[\u200e\u200f\u061c]/g, "")
    .replace(/[\u2212\ufe63\uff0d]/g, "-")
    .replace(/[\u00a0\u202f\u2009\u2007]/g, " ");
}

export type LocaleNumeralResult =
  | { status: "valid"; value: number; canonical: string; locale: SupportedLocale }
  | { status: "empty"; locale: SupportedLocale }
  | { status: "invalid"; reason: "malformed" | "non_finite"; locale: SupportedLocale }
  | { status: "ambiguous"; reason: "separator_not_in_locale" | "grouping_or_decimal"; locale: SupportedLocale };

/**
 * Read a typed number in the expected answer's locale. Returns the value and
 * its canonical ASCII spelling ("-1234.5"), or why it could not be read.
 */
export function parseLocaleNumeral(input: string, context: NumeralLocaleContext = {}): LocaleNumeralResult {
  const convention = numeralConventionFor(context.answerLocale);
  const locale = convention.locale;
  const text = foldNumeralInput(String(input ?? "")).trim();
  if (!text) return { status: "empty", locale };

  // The Arabic decimal and grouping marks are unambiguous wherever they
  // appear, so an Arabic-speaking learner's marks are read in any item.
  const inputArabic = normalizeToSupported(context.inputLocale) === "ar";
  const decimals = new Set(convention.decimal);
  const groupings = new Set(convention.grouping);
  if (inputArabic) {
    decimals.add("٫");
    groupings.add("٬");
  }

  let body = text;
  let sign = "";
  if (body[0] === "-" || body[0] === "+") {
    sign = body[0] === "-" ? "-" : "";
    body = body.slice(1);
  }
  if (!/^[0-9]/.test(body) || [...body].some((c) => !/[0-9]/.test(c) && !KNOWN_SEPARATORS.has(c))) {
    return { status: "invalid", reason: "malformed", locale };
  }
  if ([...body].some((c) => KNOWN_SEPARATORS.has(c) && !decimals.has(c) && !groupings.has(c))) {
    return { status: "ambiguous", reason: "separator_not_in_locale", locale };
  }

  const decimalAt = [...body].flatMap((c, i) => (decimals.has(c) ? [i] : []));
  if (decimalAt.length > 1) return { status: "invalid", reason: "malformed", locale };
  const chars = [...body];
  const integerPart = decimalAt.length ? chars.slice(0, decimalAt[0]).join("") : body;
  const fraction = decimalAt.length ? chars.slice(decimalAt[0] + 1).join("") : "";
  if (decimalAt.length && !/^[0-9]+$/.test(fraction)) return { status: "invalid", reason: "malformed", locale };
  if (!/^[0-9]/.test(integerPart) || !/[0-9]$/.test(integerPart)) return { status: "invalid", reason: "malformed", locale };

  let digits = integerPart;
  const groupChars = new Set([...integerPart].filter((c) => groupings.has(c)));
  if (groupChars.size > 1) return { status: "invalid", reason: "malformed", locale };
  if (groupChars.size === 1) {
    const [mark] = groupChars;
    const groups = integerPart.split(mark!);
    const thousands =
      groups[0]!.length >= 1 && groups[0]!.length <= 3 && groups.slice(1).every((g) => g.length === 3);
    const indian =
      convention.indianGrouping &&
      groups.length >= 3 &&
      groups[0]!.length >= 1 &&
      groups[0]!.length <= 2 &&
      groups.slice(1, -1).every((g) => g.length === 2) &&
      groups[groups.length - 1]!.length === 3;
    if (!(thousands || indian) || groups.some((g) => !/^[0-9]+$/.test(g))) {
      // "1.5" in de or "12,34" in en: one mark that is not a group could be a
      // decimal in another convention. Never guess.
      return decimalAt.length === 0 && groups.length === 2 && groups.every((g) => /^[0-9]+$/.test(g))
        ? { status: "ambiguous", reason: "grouping_or_decimal", locale }
        : { status: "invalid", reason: "malformed", locale };
    }
    digits = groups.join("");
  }

  const canonical = `${sign}${digits}${fraction ? `.${fraction}` : ""}`;
  const value = Number(canonical);
  if (!Number.isFinite(value)) return { status: "invalid", reason: "non_finite", locale };
  return { status: "valid", value: Object.is(value, -0) ? 0 : value, canonical, locale };
}

/** A key spelled in canonical ASCII: optional sign, digits, optional "." fraction. */
const CANONICAL_NUMERAL = /^[+-]?[0-9]+(?:\.[0-9]+)?$/;

/**
 * Compare a typed answer with the expected one. The learner's answer is read in
 * the expected answer's locale. The key is locale-free when it is a number, and
 * a key string is read as canonical ASCII first — K-T1 never translates math, so
 * a localized item keeps "3.5" — and only then in the answer locale (a key a
 * reviewer wrote as "3,5"). Null when either side is not a readable number: the
 * caller then keeps its own comparison.
 */
export function localeNumeralsEqual(
  given: string | number,
  expected: string | number,
  context: NumeralLocaleContext,
  tolerance = 0,
): boolean | null {
  const readGiven = (v: string | number): number | null => {
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    const parsed = parseLocaleNumeral(v, context);
    return parsed.status === "valid" ? parsed.value : null;
  };
  const readKey = (v: string | number): number | null => {
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    const key = v.trim();
    if (CANONICAL_NUMERAL.test(key)) return Number(key);
    const parsed = parseLocaleNumeral(key, { answerLocale: context.answerLocale });
    return parsed.status === "valid" ? parsed.value : null;
  };
  const a = readGiven(given);
  const b = readKey(expected);
  if (a === null || b === null) return null;
  return Math.abs(a - b) <= Math.max(0, tolerance);
}
