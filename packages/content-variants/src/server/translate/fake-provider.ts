/**
 * The deterministic fake provider: used by tests and by the default
 * `--dry-run`. No network, no environment, no model.
 *
 * It pseudo-localizes, reversibly. Outside a field's `keep` spans:
 * - es, fr, de, pt: vowels gain an acute accent (a → á);
 * - zh, ko: each pair of letters becomes one Han or Hangul character;
 * - ja: each letter becomes a half-width katakana;
 * - ar, hi: each letter becomes an Arabic or Devanagari letter;
 * - numbers are re-written with the locale's Intl format (Arabic-Indic
 *   digits for ar).
 * `backTranslate` inverts the mapping, so an untouched draft round-trips to
 * the English (lowercased outside es, fr, de and pt). Tests inject faults
 * to drive each check to fail.
 */
import type { SupportedLocale } from "@aivo/i18n-contract";
import { ZERO_USAGE, type ProviderResult, type TranslationProvider } from "./provider.js";
import type { BackTranslateRequest, DraftRequest } from "./request.js";
import { isLatinScriptLocale } from "./language.js";
import { englishNumbers, formatNumber, numberTokens } from "./numbers.js";

export const FAKE_PROVIDER_ID = "fake";
export const FAKE_MODEL_ID = "aivo-fake-pseudolocale-1";

const ACCENT: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú", A: "Á", E: "É", I: "Í", O: "Ó", U: "Ú" };
const UNACCENT = Object.fromEntries(Object.entries(ACCENT).map(([k, v]) => [v, k]));
const LETTERS: Partial<Record<SupportedLocale, string[]>> = {
  ar: [..."ابتثجحخدذرزسشصضطظعغفقكلمنه"],
  hi: [..."कखगघङचछजझञटठडढणतथदधनपफबभमय"],
  ja: Array.from({ length: 26 }, (_, i) => String.fromCodePoint(0xff71 + i)),
};
const BIGRAM_BASE: Partial<Record<SupportedLocale, number>> = { zh: 0x4e00, ko: 0xac00 };

/** Split `text` into kept spans and free text (longest kept text first at each position). */
function segments(text: string, keep: readonly string[]): Array<{ kept: boolean; text: string }> {
  const sorted = [...new Set(keep.filter((k) => k.length > 0))].sort((a, b) => b.length - a.length);
  const out: Array<{ kept: boolean; text: string }> = [];
  let free = "";
  for (let at = 0; at < text.length; ) {
    const hit = sorted.find((k) => text.startsWith(k, at));
    if (hit) {
      if (free) out.push({ kept: false, text: free });
      free = "";
      out.push({ kept: true, text: hit });
      at += hit.length;
    } else {
      free += text[at];
      at += 1;
    }
  }
  if (free) out.push({ kept: false, text: free });
  return out;
}

function mapLetters(text: string, locale: SupportedLocale): string {
  if (isLatinScriptLocale(locale)) return text.replace(/[aeiouAEIOU]/g, (c) => ACCENT[c]);
  const letters = LETTERS[locale];
  if (letters) return text.replace(/[A-Za-z]/g, (c) => letters[c.toLowerCase().charCodeAt(0) - 97]);
  const base = BIGRAM_BASE[locale];
  if (base === undefined) return text;
  return text.replace(/[A-Za-z]+/g, (word) => {
    const lower = word.toLowerCase();
    let out = "";
    for (let i = 0; i < lower.length; i += 2) {
      const a = lower.charCodeAt(i) - 97;
      const b = i + 1 < lower.length ? lower.charCodeAt(i + 1) - 97 : 26;
      out += String.fromCodePoint(base + a * 27 + b);
    }
    return out;
  });
}

function unmapLetters(text: string, locale: SupportedLocale): string {
  if (isLatinScriptLocale(locale)) return text.replace(/[áéíóúÁÉÍÓÚ]/g, (c) => UNACCENT[c]);
  const letters = LETTERS[locale];
  if (letters) {
    const index = new Map(letters.map((l, i) => [l, String.fromCharCode(97 + i)]));
    return [...text].map((c) => index.get(c) ?? c).join("");
  }
  const base = BIGRAM_BASE[locale];
  if (base === undefined) return text;
  return [...text]
    .map((c) => {
      const idx = c.codePointAt(0)! - base;
      if (idx < 0 || idx >= 26 * 27) return c;
      const a = String.fromCharCode(97 + Math.floor(idx / 27));
      const b = idx % 27 === 26 ? "" : String.fromCharCode(97 + (idx % 27));
      return a + b;
    })
    .join("");
}

/** English numbers → the locale's format, in free text. */
function localizeNumbers(text: string, locale: SupportedLocale): string {
  let out = "";
  let last = 0;
  for (const token of englishNumbers(text)) {
    out += text.slice(last, token.start);
    out += formatNumber(token.value, token.decimals, locale, {
      numbering: locale === "ar" ? "arab" : "latn",
      grouping: token.separated ? "auto" : false,
    });
    last = token.start + token.raw.length;
  }
  return out + text.slice(last);
}

/** The locale's numbers → English format. */
function englishizeNumbers(text: string, locale: SupportedLocale): string {
  let out = "";
  let last = 0;
  for (const token of numberTokens(text, locale)) {
    if (!token.separated && [...token.systems].every((s) => s === "latn")) continue;
    out += text.slice(last, token.start);
    out += formatNumber(token.value, token.decimals, "en", { grouping: token.separated ? "auto" : false });
    last = token.start + token.raw.length;
  }
  return out + text.slice(last);
}

/** The fake's draft of one English string. */
export function fakeDraft(text: string, locale: SupportedLocale, keep: readonly string[]): string {
  return segments(text, keep)
    .map((s) => (s.kept ? s.text : mapLetters(localizeNumbers(s.text, locale), locale)))
    .join("");
}

/** The fake's back-translation of one draft. */
export function fakeBackTranslation(draft: string, locale: SupportedLocale): string {
  return unmapLetters(englishizeNumbers(draft, locale), locale);
}

export interface FakeFaults {
  /** Replace a draft (return a string), drop it (return null) or keep it (undefined). */
  draft?: (ctx: { locale: SupportedLocale; path: string; english: string; draft: string }) => string | null | undefined;
  /** Replace a back-translation (return a string), drop it (null) or keep it (undefined). */
  backTranslate?: (ctx: { locale: SupportedLocale; path: string; draft: string; back: string }) => string | null | undefined;
}

function result(texts: Record<string, string>): ProviderResult {
  return { texts, provider: FAKE_PROVIDER_ID, model: FAKE_MODEL_ID, route: "fake", receiptId: null, usage: { ...ZERO_USAGE } };
}

export function createFakeProvider(options: { faults?: FakeFaults } = {}): TranslationProvider & { calls: { draft: number; backTranslate: number } } {
  const calls = { draft: 0, backTranslate: 0 };
  return {
    id: FAKE_PROVIDER_ID,
    live: false,
    calls,
    async draft(request: DraftRequest) {
      calls.draft += 1;
      const texts: Record<string, string> = {};
      for (const field of request.fields) {
        const draft = fakeDraft(field.text, request.locale, field.keep);
        const replaced = options.faults?.draft?.({ locale: request.locale, path: field.path, english: field.text, draft });
        if (replaced === null) continue;
        texts[field.path] = replaced ?? draft;
      }
      return result(texts);
    },
    async backTranslate(request: BackTranslateRequest) {
      calls.backTranslate += 1;
      const texts: Record<string, string> = {};
      for (const field of request.fields) {
        const back = fakeBackTranslation(field.text, request.locale);
        const replaced = options.faults?.backTranslate?.({ locale: request.locale, path: field.path, draft: field.text, back });
        if (replaced === null) continue;
        texts[field.path] = replaced ?? back;
      }
      return result(texts);
    },
  };
}
