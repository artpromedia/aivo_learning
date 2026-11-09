/**
 * Is the draft in the target language? (K-T2 check `language`.)
 *
 * Not in the prompt's list, but needed: a draft that echoes the English
 * back-translates to the English with similarity 1, so no other check sees
 * it. Measured on the letters outside protected spans. Not counted:
 * modifier letters (a superscript ᵗ in a formula), Greek letters (θ, π, Δ
 * are maths and science notation here: no target locale is Greek), and,
 * for zh, ja, ko, ar and hi, a Latin token of three letters or fewer that
 * the English has verbatim (unit symbols and acronyms such as cm, kg, DNA).
 * - zh, ja, ko, ar, hi: at least half of the counted letters are in the
 *   locale's script, when the English has four or more counted letters;
 * - es, fr, de, pt: at least half are Latin, and a draft identical to the
 *   English fails unless the English is on @aivo/i18n-contract's
 *   IDENTICAL_ALLOWED list or has fewer than two words outside the spans.
 * Limit: an echoed English string of only short words ("Tap the dog") in a
 * non-Latin locale is not caught here.
 */
import { IDENTICAL_ALLOWED } from "@aivo/i18n-contract";
import { canonical, letterWords, maskTexts } from "./text.js";

const SCRIPTS: Record<string, { name: string; pattern: RegExp }> = {
  zh: { name: "Han", pattern: /\p{Script=Han}/u },
  ja: { name: "Japanese (kanji or kana)", pattern: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u },
  ko: { name: "Hangul", pattern: /\p{Script=Hangul}/u },
  ar: { name: "Arabic", pattern: /\p{Script=Arabic}/u },
  hi: { name: "Devanagari", pattern: /\p{Script=Devanagari}/u },
  es: { name: "Latin", pattern: /\p{Script=Latin}/u },
  fr: { name: "Latin", pattern: /\p{Script=Latin}/u },
  de: { name: "Latin", pattern: /\p{Script=Latin}/u },
  pt: { name: "Latin", pattern: /\p{Script=Latin}/u },
};

/** Whether a target locale is written in Latin script (es, fr, de, pt), per SCRIPTS. */
export function isLatinScriptLocale(locale: string): boolean {
  return SCRIPTS[locale]?.name === "Latin";
}

const LETTER = /[\p{Lu}\p{Ll}\p{Lt}\p{Lo}]/gu;
const IDENTICAL = new Set(IDENTICAL_ALLOWED);

const GREEK = /\p{Script=Greek}/u;
const LATIN = /\p{Script=Latin}/u;

/** The letters a language verdict counts (see the module comment). */
function countedLetters(text: string, symbols: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const token of text.split(/[^\p{L}\p{M}]+/u)) {
    const letters = (token.match(LETTER) ?? []).filter((c) => !GREEK.test(c));
    if (letters.length === 0 || symbols.has(token)) continue;
    out.push(...letters);
  }
  return out;
}

export function languageProblem(english: string, draft: string, locale: string, protectedTexts: readonly string[]): string | null {
  const script = SCRIPTS[locale];
  if (!script) return `no script rule for ${locale}`;
  const latin = isLatinScriptLocale(locale);
  const maskedEnglish = maskTexts(english, protectedTexts);
  // Short Latin tokens the English has verbatim are symbols a non-Latin draft keeps.
  const symbols = new Set(latin ? [] : maskedEnglish.split(/[^\p{L}\p{M}]+/u).filter((t) => t.length > 0 && t.length <= 3 && [...t].every((c) => LATIN.test(c))));
  if (countedLetters(maskedEnglish, symbols).length < (latin ? 2 : 4)) return null;
  const letters = countedLetters(maskTexts(draft, protectedTexts), symbols);
  if (letters.length > 0) {
    const share = letters.filter((c) => script.pattern.test(c)).length / letters.length;
    if (share < 0.5) return `only ${Math.round(share * 100)}% of the letters are ${script.name}`;
  }
  if (isLatinScriptLocale(locale) && canonical(draft) === canonical(english) && !IDENTICAL.has(english.trim())) {
    if (letterWords(maskTexts(english, protectedTexts)).length >= 2) return "the draft is the English text unchanged";
  }
  return null;
}
