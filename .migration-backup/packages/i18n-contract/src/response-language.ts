/**
 * Deterministic response-language check for model output (K-T3).
 *
 * A lightweight, explainable test of "is this reply in the language we asked
 * for?". It never calls a model or a service and gives the same verdict for
 * the same text every time. It is a tripwire, not a classifier:
 *
 *   1. Code, math, URLs, e-mail addresses and digits are removed.
 *   2. Letters are counted per script (Latin, Arabic, Devanagari, Han, Kana,
 *      Hangul). A reply whose letters are mostly in another script than the
 *      expected language's is a `mismatch`.
 *   3. Japanese needs Kana; Chinese is Han with no Kana.
 *   4. Latin-script languages (en, es, fr, de, pt) are told apart by small
 *      lists of distinctive function words.
 *
 * Limits (documented in docs/i18n/kt3-language-services-design.md):
 *  - Short replies (fewer than `minLetters` letters, or fewer than four
 *    Latin words) are `inconclusive`.
 *  - Spanish and Portuguese, which share most function words, often read as
 *    a close call (`inconclusive`) in one-sentence replies.
 *  - Proper names, glossary terms and quoted target-language text (Lingua)
 *    count as letters; a Lingua reply that is half Spanish examples can read
 *    `mismatch` or `inconclusive` by design.
 *  - It says nothing about quality, safety, reading level or correctness.
 *
 * The function-word lists are machine-drafted data that needs native review.
 */
import { normalizeToSupported, type SupportedLocale } from "./index.js";

export const RESPONSE_LANGUAGE_CHECK_VERSION = "response-language-check/v1" as const;

export type LanguageScript = "latin" | "arabic" | "devanagari" | "han" | "kana" | "hangul";

export interface ResponseLanguageCheck {
  version: typeof RESPONSE_LANGUAGE_CHECK_VERSION;
  /** The language that was asked for (null when it was not a supported locale). */
  expected: SupportedLocale | null;
  verdict: "consistent" | "mismatch" | "inconclusive";
  reason:
    | "expected_language_unknown"
    | "too_short"
    | "script_matches"
    | "script_differs"
    | "function_words_match"
    | "function_words_differ"
    | "close_call"
    | "no_function_words";
  /** The best guess at the reply's language, when the evidence names one. */
  detected: SupportedLocale | null;
  /** Letters counted after stripping code, math, URLs and digits. */
  letters: number;
  /** Share (0-1) of the letters in each script that occurs. */
  scripts: Partial<Record<LanguageScript, number>>;
}

const SCRIPT_PATTERNS: ReadonlyArray<[LanguageScript, RegExp]> = [
  ["latin", /\p{Script=Latin}/u],
  ["arabic", /\p{Script=Arabic}/u],
  ["devanagari", /\p{Script=Devanagari}/u],
  ["han", /\p{Script=Han}/u],
  ["kana", /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
  ["hangul", /\p{Script=Hangul}/u],
];

/** The script a supported language is written in. */
const LANGUAGE_SCRIPT: Readonly<Record<SupportedLocale, LanguageScript>> = Object.freeze({
  en: "latin",
  es: "latin",
  fr: "latin",
  de: "latin",
  pt: "latin",
  zh: "han",
  ja: "kana",
  ko: "hangul",
  ar: "arabic",
  hi: "devanagari",
});

type LatinLanguage = "en" | "es" | "fr" | "de" | "pt";

/**
 * Distinctive function words per Latin-script language. A word that is
 * common in two of these languages ("de", "que", "a", "tu", "es", "du",
 * "da", "do", "as", "no", "on", "was", "mais", "para") is deliberately left
 * out of every list. Machine-drafted; review with native speakers.
 */
const FUNCTION_WORDS: Readonly<Record<LatinLanguage, ReadonlySet<string>>> = Object.freeze({
  en: new Set(["the", "and", "is", "are", "you", "your", "this", "that", "with", "what", "let's", "can", "have", "will", "not", "it", "of", "to", "we", "how", "it's", "here", "great", "try", "number"]),
  es: new Set(["el", "los", "las", "y", "está", "son", "una", "por", "con", "pero", "muy", "qué", "cómo", "puedes", "hay", "también", "lo", "del", "al", "esto", "tienes", "número", "ahora", "vez"]),
  fr: new Set(["le", "les", "et", "est", "sont", "une", "des", "pour", "avec", "très", "vous", "nous", "c'est", "oui", "ce", "qui", "pas", "ne", "au", "aux", "peux", "il", "elle", "ça", "nombre"]),
  de: new Set(["der", "die", "das", "und", "ist", "sind", "ein", "eine", "nicht", "mit", "für", "auf", "wir", "sehr", "gut", "wie", "ich", "zu", "den", "dem", "auch", "noch", "kannst", "zahl", "jetzt"]),
  pt: new Set(["o", "os", "e", "é", "são", "um", "uma", "com", "mas", "muito", "você", "nós", "não", "isso", "isto", "dos", "na", "nas", "também", "está", "pode", "agora", "número", "vez", "ao"]),
});
const LATIN_LANGUAGES: readonly LatinLanguage[] = ["en", "es", "fr", "de", "pt"];

/** Remove what is not language: code, math, URLs, addresses and digits. */
function stripNonLanguage(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/\$\$[\s\S]*?\$\$|\$[^$\n]*\$/g, " ")
    .replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, " ")
    .replace(/\bhttps?:\/\/\S+/gi, " ")
    .replace(/\S+@\S+\.\S+/g, " ")
    .replace(/\p{N}+/gu, " ");
}

function scriptCounts(text: string): { total: number; counts: Partial<Record<LanguageScript, number>> } {
  const counts: Partial<Record<LanguageScript, number>> = {};
  let total = 0;
  for (const char of text) {
    for (const [script, pattern] of SCRIPT_PATTERNS) {
      if (pattern.test(char)) {
        counts[script] = (counts[script] ?? 0) + 1;
        total += 1;
        break;
      }
    }
  }
  return { total, counts };
}

function latinWords(text: string): string[] {
  return (text.toLowerCase().replace(/’/g, "'").match(/[\p{Script=Latin}']+/gu) ?? []).map((w) =>
    w.replace(/^'+|'+$/g, ""),
  ).filter(Boolean);
}

function latinGuess(words: string[]): { best: LatinLanguage | null; scores: Record<LatinLanguage, number> } {
  const scores = { en: 0, es: 0, fr: 0, de: 0, pt: 0 } as Record<LatinLanguage, number>;
  for (const word of words) for (const lang of LATIN_LANGUAGES) if (FUNCTION_WORDS[lang].has(word)) scores[lang] += 1;
  let best: LatinLanguage | null = null;
  for (const lang of LATIN_LANGUAGES) if (scores[lang] > 0 && (best === null || scores[lang] > scores[best])) best = lang;
  return { best, scores };
}

const SCRIPT_LANGUAGE: Partial<Record<LanguageScript, SupportedLocale>> = {
  arabic: "ar",
  devanagari: "hi",
  hangul: "ko",
  kana: "ja",
  han: "zh",
};

/**
 * Check that `text` is written in `expected`. Pure and deterministic.
 * `minLetters` (default 12) is the shortest reply that gets a verdict.
 */
export function checkResponseLanguage(
  text: string,
  expected: string | null | undefined,
  options: { minLetters?: number } = {},
): ResponseLanguageCheck {
  const want = normalizeToSupported(expected);
  const cleaned = stripNonLanguage(String(text ?? ""));
  const { total, counts } = scriptCounts(cleaned);
  const scripts: Partial<Record<LanguageScript, number>> = {};
  for (const [script, n] of Object.entries(counts) as Array<[LanguageScript, number]>) {
    scripts[script] = total ? Math.round((n / total) * 1000) / 1000 : 0;
  }
  const out = (
    verdict: ResponseLanguageCheck["verdict"],
    reason: ResponseLanguageCheck["reason"],
    detected: SupportedLocale | null,
  ): ResponseLanguageCheck => ({
    version: RESPONSE_LANGUAGE_CHECK_VERSION,
    expected: want,
    verdict,
    reason,
    detected,
    letters: total,
    scripts,
  });

  if (!want) return out("inconclusive", "expected_language_unknown", null);
  if (total < (options.minLetters ?? 12)) return out("inconclusive", "too_short", null);

  // Dominant script. Han and Kana are read together for Japanese.
  const share = (s: LanguageScript) => (counts[s] ?? 0) / total;
  const cjk = share("han") + share("kana");
  const dominant = (Object.entries(counts) as Array<[LanguageScript, number]>).sort((a, b) => b[1] - a[1])[0]![0];
  const scriptGuess = (): SupportedLocale | null => {
    if (dominant === "latin") return latinGuess(latinWords(cleaned)).best;
    if (dominant === "han" || dominant === "kana") return share("kana") > 0 ? "ja" : "zh";
    return SCRIPT_LANGUAGE[dominant] ?? null;
  };

  const script = LANGUAGE_SCRIPT[want];
  if (want === "ja") {
    if (cjk < 0.5) return out("mismatch", "script_differs", scriptGuess());
    return share("kana") > 0 ? out("consistent", "script_matches", "ja") : out("mismatch", "script_differs", "zh");
  }
  if (want === "zh") {
    if (cjk < 0.5) return out("mismatch", "script_differs", scriptGuess());
    return share("kana") === 0 ? out("consistent", "script_matches", "zh") : out("mismatch", "script_differs", "ja");
  }
  if (script !== "latin") {
    return share(script) >= 0.5 ? out("consistent", "script_matches", want) : out("mismatch", "script_differs", scriptGuess());
  }

  // Latin-script languages: the script must dominate, then function words decide.
  if (share("latin") < 0.5) return out("mismatch", "script_differs", scriptGuess());
  const words = latinWords(cleaned);
  if (words.length < 4) return out("inconclusive", "too_short", null);
  const { best, scores } = latinGuess(words);
  if (best === null) return out("inconclusive", "no_function_words", null);
  const mine = scores[want as LatinLanguage];
  if (best === want || mine === scores[best]) {
    // A tie between two languages is a close call, not a pass.
    const tied = LATIN_LANGUAGES.some((l) => l !== want && scores[l] === mine && mine > 0);
    return tied ? out("inconclusive", "close_call", null) : out("consistent", "function_words_match", want);
  }
  if (mine > 0 && mine >= scores[best] * 0.6) return out("inconclusive", "close_call", best);
  return out("mismatch", "function_words_differ", best);
}
