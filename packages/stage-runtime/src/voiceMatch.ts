/**
 * voiceMatch — match a Whisper / Web-Speech transcript against an expected
 * answer. STT output is noisy: punctuation, casing, articles, numbers vs.
 * number-words, trailing "uh"s, accent diacritics. We normalize both sides
 * and check for equality or containment. Multiple acceptable answers can
 * be separated by "|".
 *
 * Extracted from apps/web/src/components/stage/voiceMatch.ts as part of the
 * §8 #2 Stage extraction (v2.1).
 *
 * K-T3: an optional `locale` (the language of the expected answer — the
 * lesson's response language, or `speechTarget.lang` for a Lingua line) adds
 * that language's number words, fillers and spelling rules
 * (voiceMatch-locales.ts, machine-drafted, needs native review). With no
 * locale or English, the original English tables and code run unchanged.
 */
import { normalizeToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import { foldNumeralDigits } from "@aivo/i18n-contract/numerals";
import { VOICE_MATCH_LOCALE_DATA, type VoiceMatchLocaleData } from "./voiceMatch-locales.js";

const NUMBER_WORDS: Record<string, string> = {
  zero: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  thirteen: "13",
  fourteen: "14",
  fifteen: "15",
  sixteen: "16",
  seventeen: "17",
  eighteen: "18",
  nineteen: "19",
  twenty: "20",
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  tenth: "10",
};

const FILLER_TOKENS = new Set([
  "a",
  "an",
  "the",
  "is",
  "it",
  "it's",
  "its",
  "that",
  "this",
  "um",
  "uh",
  "er",
  "like",
  "well",
  "so",
  "yeah",
  "okay",
  "ok",
  "i",
  "i'd",
  "id",
  "i'll",
  "ill",
  "i'm",
  "im",
  "say",
  "think",
  "guess",
  "answer",
]);

function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function tokenize(s: string): string[] {
  const cleaned = stripDiacritics(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(" ")
    .map((tok) => NUMBER_WORDS[tok] ?? tok)
    .filter((tok) => tok && !FILLER_TOKENS.has(tok));
}

// ---------------------------------------------------------------------------
// K-T3: other languages
// ---------------------------------------------------------------------------

interface CompiledProfile {
  locale: SupportedLocale;
  mode: VoiceMatchLocaleData["mode"];
  numbers: Map<string, string>;
  fillers: Set<string>;
  /** Substring mode: fillers longest first. */
  fillerList: string[];
  prefixes: string[];
  suffixes: string[];
}

/** Arabic: drop harakat, superscript alef and tatweel; unify alef/yaa/taa marbuta/hamza seats. */
function normalizeArabicLetters(s: string): string {
  return s
    .replace(/[\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
    .replace(/\u0649/g, "\u064a")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0624/g, "\u0648")
    .replace(/\u0626/g, "\u064a");
}

/** The spelling every word goes through before lookup (transcript and tables alike). */
function normalizeLocaleText(s: string, locale: SupportedLocale): string {
  let text = foldNumeralDigits(s, locale);
  text = locale === "zh" || locale === "ja" ? text.normalize("NFKC") : stripDiacritics(text);
  if (locale === "ar") text = normalizeArabicLetters(text);
  return text.toLowerCase().replace(/[’‘`´]/g, "'");
}

function stripAffixes(word: string, profile: CompiledProfile): string {
  let w = word;
  for (const prefix of profile.prefixes) {
    if (w.startsWith(prefix) && w.length > prefix.length + 1) {
      w = w.slice(prefix.length);
      break;
    }
  }
  for (const suffix of profile.suffixes) {
    if (w.endsWith(suffix) && w.length > suffix.length) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return w;
}

const compiled = new Map<SupportedLocale, CompiledProfile>();

function profileFor(locale: string | undefined): CompiledProfile | null {
  const base = normalizeToSupported(locale);
  if (!base || base === "en") return null;
  const hit = compiled.get(base);
  if (hit) return hit;
  const data = VOICE_MATCH_LOCALE_DATA[base];
  const norm = (w: string) => normalizeLocaleText(w, base);
  const byLength = (list: readonly string[]) => [...list].map(norm).sort((a, b) => b.length - a.length);
  const profile: CompiledProfile = {
    locale: base,
    mode: data.mode,
    numbers: new Map(),
    fillers: new Set(),
    fillerList: byLength(data.fillers),
    prefixes: byLength(data.prefixes ?? []),
    suffixes: byLength(data.suffixes ?? []),
  };
  for (const [word, digit] of Object.entries(data.numbers)) profile.numbers.set(stripAffixes(norm(word), profile), digit);
  for (const word of data.fillers) profile.fillers.add(stripAffixes(norm(word), profile));
  compiled.set(base, profile);
  return profile;
}

/** Token mode: words, affixes cut, number words as digits, fillers dropped. */
function tokenizeLocale(s: string, profile: CompiledProfile): string[] {
  const cleaned = normalizeLocaleText(s, profile.locale)
    .replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(" ")
    .map((tok) => stripAffixes(tok, profile))
    .map((tok) => profile.numbers.get(tok) ?? tok)
    .filter((tok) => tok && !profile.fillers.has(tok));
}

const HAN_DIGITS: Readonly<Record<string, number>> = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

/** "七" → "7", "十三" → "13", "二十" → "20", "第三" → "3"; anything else unchanged. */
function hanNumber(run: string): string {
  const body = run.startsWith("第") ? run.slice(1) : run;
  if (!body) return run;
  const tens = body.split("十");
  if (tens.length === 1) return [...body].map((c) => String(HAN_DIGITS[c] ?? c)).join("");
  if (tens.length !== 2 || [...tens[0]!].length > 1 || [...tens[1]!].length > 1) return run;
  const t = tens[0] ? HAN_DIGITS[tens[0]] : 1;
  const o = tens[1] ? HAN_DIGITS[tens[1]] : 0;
  return t === undefined || o === undefined ? run : String(t * 10 + o);
}

/** Substring mode (zh, ja): one string, punctuation and spaces removed, Han numerals as digits, fillers removed. */
function normalizeSubstring(s: string, profile: CompiledProfile): string {
  let text = normalizeLocaleText(s, profile.locale)
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "")
    .replace(/第?[零〇一二两三四五六七八九十]+/gu, hanNumber);
  for (const [word, digit] of profile.numbers) text = text.split(word).join(digit);
  for (const filler of profile.fillerList) text = text.split(filler).join("");
  return text;
}

export function normalizeAnswer(s: string, locale?: string): string {
  const profile = profileFor(locale);
  if (profile) {
    return profile.mode === "substring" ? normalizeSubstring(s, profile) : tokenizeLocale(s, profile).join(" ");
  }
  return tokenize(s).join(" ");
}

export interface MatchResult {
  matched: boolean;
  normalizedTranscript: string;
  normalizedExpected: string;
}

/** Locale paths: the same rules as English, through the locale's normaliser. */
function matchLocale(transcript: string, expected: string | undefined, profile: CompiledProfile): MatchResult {
  const substring = profile.mode === "substring";
  const normTranscript = substring ? normalizeSubstring(transcript, profile) : tokenizeLocale(transcript, profile).join(" ");
  const normExpectedAll = (v: string) => (substring ? normalizeSubstring(v, profile) : tokenizeLocale(v, profile).join(" "));
  if (!expected || !expected.trim()) {
    return { matched: normTranscript.length > 0, normalizedTranscript: normTranscript, normalizedExpected: "" };
  }
  if (!normTranscript) {
    return { matched: false, normalizedTranscript: normTranscript, normalizedExpected: normExpectedAll(expected) };
  }
  const transcriptSet = new Set(substring ? [] : tokenizeLocale(transcript, profile));
  const variants = expected
    .split("|")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
  for (const variant of variants) {
    if (substring) {
      const want = normalizeSubstring(variant, profile);
      if (want && normTranscript.includes(want)) {
        return { matched: true, normalizedTranscript: normTranscript, normalizedExpected: want };
      }
      continue;
    }
    const variantTokens = tokenizeLocale(variant, profile);
    if (variantTokens.length === 0) continue;
    if (variantTokens.every((tok) => transcriptSet.has(tok))) {
      return { matched: true, normalizedTranscript: normTranscript, normalizedExpected: variantTokens.join(" ") };
    }
  }
  return { matched: false, normalizedTranscript: normTranscript, normalizedExpected: normExpectedAll(expected) };
}

// Returns true if any of the "|"-separated expected variants matches the
// transcript. A match is direct-equal OR every token of the expected variant
// appears (in any order) in the transcript token list. `locale` (K-T3) is the
// language of the expected answer; absent or English keeps this exact code.
export function matchVoiceAnswer(transcript: string, expected: string | undefined, locale?: string): MatchResult {
  const profile = profileFor(locale);
  if (profile) return matchLocale(transcript, expected, profile);
  const normTranscript = normalizeAnswer(transcript);
  // No expected answer => "talking practice" beat: any non-empty utterance wins.
  if (!expected || !expected.trim()) {
    return {
      matched: normTranscript.length > 0,
      normalizedTranscript: normTranscript,
      normalizedExpected: "",
    };
  }

  const transcriptTokens = tokenize(transcript);
  if (transcriptTokens.length === 0) {
    return {
      matched: false,
      normalizedTranscript: normTranscript,
      normalizedExpected: normalizeAnswer(expected),
    };
  }
  const transcriptSet = new Set(transcriptTokens);

  const variants = expected
    .split("|")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);

  for (const variant of variants) {
    const variantTokens = tokenize(variant);
    if (variantTokens.length === 0) continue;
    if (variantTokens.every((tok) => transcriptSet.has(tok))) {
      return {
        matched: true,
        normalizedTranscript: normTranscript,
        normalizedExpected: variantTokens.join(" "),
      };
    }
  }

  return {
    matched: false,
    normalizedTranscript: normTranscript,
    normalizedExpected: normalizeAnswer(expected),
  };
}
