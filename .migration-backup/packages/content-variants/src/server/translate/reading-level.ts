/**
 * Reading level per language (K-T2 check `reading_level`).
 *
 * Methods (design note, section 4):
 *   en  Flesch-Kincaid grade, vowel-cluster syllables: the formula
 *       scripts/curriculum/k12-quality-check.mjs uses for the English.
 *   es  Crawford (1984): grade = -0.205·OP + 0.049·SP - 3.407, OP and SP
 *       sentences and syllables per 100 words. Built for grades 1-6.
 *   de  1st Wiener Sachtextformel: 0.1935·MS + 0.1672·SL + 0.1297·IW
 *       - 0.0327·ES - 0.875 (MS % words of 3+ syllables, SL words per
 *       sentence, IW % words over 6 letters, ES % one-syllable words).
 *   fr  Kandel-Moles reading ease 207 - 1.015·ASL - 73.6·ASW, mapped to a
 *       grade on Flesch's scale.
 *   pt  Flesch adapted by Martins et al. (1996), 248.835 - 1.015·ASL
 *       - 84.6·ASW, mapped on their grade bands.
 *   zh  sentence length in characters.
 *   ja  sentence length in characters and the share of kanji.
 *   ko  words per sentence and Hangul syllables per word.
 *   ar  words per sentence and letters per word.
 *   hi  words per sentence and aksharas per word.
 *
 * Limits: syllables are vowel-cluster heuristics (French silent e, Spanish
 * hiatus and German compounds are approximate). The zh, ja, ko, ar and hi
 * estimates measure sentence structure only, not vocabulary: zh and ja need
 * character-frequency lists by grade, Arabic is written without short
 * vowels so syllables cannot be counted, and Devanagari conjuncts make
 * akshara counts approximate. Every tolerance is provisional until a
 * calibration run on reviewed translations.
 */
import { gradeLowerBound, letterWords, sentenceCount } from "./text.js";

export type ReadingConfidence = "approximate" | "rough" | "structure_only";

export interface ReadingEstimate {
  locale: string;
  method: string;
  /** School grade, where the language has a grade formula here. */
  grade: number | null;
  confidence: ReadingConfidence;
  sentences: number;
  /** Words, or characters for zh and ja. */
  units: number;
  /** `units` per sentence. */
  sentenceLength: number;
  /** ja only: kanji / (kanji + kana). */
  kanjiShare?: number;
  /** ko, ar, hi: Hangul syllables, letters or aksharas per word. */
  wordLength?: number;
}

/** English fields shorter than this get no reading-level verdict. */
export const READING_LEVEL_MIN_WORDS = 8;
/** Grades a draft may exceed `max(English grade, grade band + 2)` by. */
export const READING_GRADE_TOLERANCE = 2;
/**
 * ja: the kanji share (kanji / (kanji + kana)) allowed by the unit's lowest
 * grade. Japanese children learn kanji grade by grade (80 in grade 1, about
 * 1,000 by grade 6), so early-grade text is mostly kana.
 */
export const JA_KANJI_SHARE: ReadonlyArray<{ upToGrade: number; share: number }> = [
  { upToGrade: 2, share: 0.3 },
  { upToGrade: 4, share: 0.4 },
  { upToGrade: 6, share: 0.5 },
  { upToGrade: Number.POSITIVE_INFINITY, share: 0.6 },
];

export function jaKanjiLimit(grade: number): number {
  return (JA_KANJI_SHARE.find((tier) => grade <= tier.upToGrade) ?? JA_KANJI_SHARE[JA_KANJI_SHARE.length - 1]).share;
}

const VOWELS: Record<string, RegExp> = {
  en: /[aeiouy]+/g,
  es: /[aeiouáéíóúüy]+/g,
  pt: /[aeiouáéíóúâêôãõàüy]+/g,
  fr: /[aeiouyàâäéèêëîïôöùûüÿœæ]+/g,
  de: /[aeiouyäöü]+/g,
};

function syllables(word: string, lang: string): number {
  const letters = lang === "en" ? word.toLowerCase().replace(/[^a-z]/g, "") : word.toLowerCase().replace(/[^\p{L}]/gu, "");
  let count = (letters.match(VOWELS[lang]) ?? []).length;
  // French: a final e or es is usually silent.
  if (lang === "fr" && count > 1 && /[^aeiouy]es?$/.test(letters)) count -= 1;
  return Math.max(1, count);
}

function lettersOnly(word: string): string {
  return word.replace(/[^\p{L}]/gu, "");
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/** Piecewise-linear map through (ease, grade) anchors, ease descending. */
function easeToGrade(ease: number, anchors: ReadonlyArray<readonly [number, number]>): number {
  if (ease >= anchors[0][0]) return anchors[0][1];
  for (let i = 1; i < anchors.length; i++) {
    const [e1, g1] = anchors[i - 1];
    const [e2, g2] = anchors[i];
    if (ease >= e2) return g1 + ((e1 - ease) / (e1 - e2)) * (g2 - g1);
  }
  return anchors[anchors.length - 1][1];
}

/** Flesch's reading-ease table (90+ grade 5 … under 30 college graduate). */
const FLESCH_SCALE = [[120, 2], [100, 4], [90, 5], [80, 6], [70, 7], [60, 9], [50, 11], [30, 14], [0, 17]] as const;
/** Martins et al.: 75-100 grades 1-4, 50-75 grades 5-8, 25-50 high school, 0-25 college. */
const MARTINS_SCALE = [[100, 1], [75, 4], [50, 8], [25, 11], [0, 15]] as const;

function wordStats(text: string, lang: string) {
  const words = letterWords(text).map(lettersOnly).filter(Boolean);
  const sentences = Math.max(1, sentenceCount(text));
  const counts = words.map((w) => syllables(w, lang));
  const totalSyllables = counts.reduce((a, b) => a + b, 0);
  return { words, sentences, counts, totalSyllables };
}

function base(locale: string, method: string, confidence: ReadingConfidence, sentences: number, units: number): ReadingEstimate {
  return { locale, method, grade: null, confidence, sentences, units, sentenceLength: sentences > 0 ? units / sentences : units };
}

/** The reading-level estimate of `text` in `locale`. */
export function estimateReadingLevel(text: string, locale: string): ReadingEstimate {
  switch (locale) {
    case "en":
    case "es":
    case "de":
    case "fr":
    case "pt": {
      const { words, sentences, counts, totalSyllables } = wordStats(text, locale);
      const n = Math.max(1, words.length);
      const asl = n / sentences;
      const asw = totalSyllables / n;
      const out = base(locale, "", "approximate", sentences, words.length);
      if (locale === "en") {
        out.method = "flesch_kincaid";
        out.grade = 0.39 * asl + 11.8 * asw - 15.59;
      } else if (locale === "es") {
        out.method = "crawford";
        out.grade = -0.205 * ((100 * sentences) / n) + 0.049 * ((100 * totalSyllables) / n) - 3.407;
      } else if (locale === "de") {
        out.method = "wiener_sachtextformel_1";
        const pct = (k: number) => (100 * k) / n;
        const ms = pct(counts.filter((c) => c >= 3).length);
        const iw = pct(words.filter((w) => w.length > 6).length);
        const es = pct(counts.filter((c) => c === 1).length);
        out.grade = 0.1935 * ms + 0.1672 * asl + 0.1297 * iw - 0.0327 * es - 0.875;
      } else if (locale === "fr") {
        out.method = "kandel_moles";
        out.confidence = "rough";
        out.grade = easeToGrade(207 - 1.015 * asl - 73.6 * asw, FLESCH_SCALE);
      } else {
        out.method = "flesch_martins";
        out.confidence = "rough";
        out.grade = easeToGrade(248.835 - 1.015 * asl - 84.6 * asw, MARTINS_SCALE);
      }
      out.grade = clamp(out.grade ?? 0, 0, 20);
      return out;
    }
    case "zh":
    case "ja": {
      const chars = [...text].filter((c) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{L}]/u.test(c));
      const sentences = Math.max(1, sentenceCount(text));
      const out = base(locale, "sentence_length_chars", "structure_only", sentences, chars.length);
      if (locale === "ja") {
        out.method = "sentence_length_chars_kanji_share";
        const kanji = chars.filter((c) => /\p{Script=Han}/u.test(c)).length;
        const kana = chars.filter((c) => /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(c)).length;
        out.kanjiShare = kanji + kana > 0 ? kanji / (kanji + kana) : 0;
      }
      return out;
    }
    case "ko":
    case "ar":
    case "hi": {
      const words = letterWords(text);
      const sentences = Math.max(1, sentenceCount(text));
      const method = locale === "ko" ? "words_per_sentence_syllables_per_word" : locale === "ar" ? "words_per_sentence_letters_per_word" : "words_per_sentence_aksharas_per_word";
      const out = base(locale, method, "structure_only", sentences, words.length);
      const perWord = (w: string) =>
        locale === "ko"
          ? (w.match(/[\uAC00-\uD7A3]/gu) ?? []).length
          : locale === "ar"
            ? (w.match(/\p{L}/gu) ?? []).length
            : // An akshara: an independent vowel, or a consonant not followed by a virama.
              (w.match(/[\u0904-\u0914]|[\u0915-\u0939\u0958-\u095F](?!\u094D)/gu) ?? []).length;
      out.wordLength = words.length > 0 ? words.map(perWord).reduce((a, b) => a + b, 0) / words.length : 0;
      return out;
    }
    default:
      return base(locale, "none", "structure_only", sentenceCount(text), letterWords(text).length);
  }
}

export interface ReadingLevelVerdict {
  passed: boolean;
  applicable: boolean;
  detail: string;
  english: ReadingEstimate | null;
  draft: ReadingEstimate | null;
}

/**
 * The rule: a draft fails when its grade (where the language has one)
 * exceeds max(English grade, grade band + 2) + tolerance; when it merges an
 * English text of two or more sentences into fewer; or, in ja, when its
 * kanji share is above the limit for the unit's grade.
 */
export function judgeReadingLevel(english: string, draft: string, locale: string, gradeBand: string | null): ReadingLevelVerdict {
  if (letterWords(english).length < READING_LEVEL_MIN_WORDS) {
    return { passed: true, applicable: false, detail: `not applicable: under ${READING_LEVEL_MIN_WORDS} English words`, english: null, draft: null };
  }
  const e = estimateReadingLevel(english, "en");
  const t = estimateReadingLevel(draft, locale);
  const problems: string[] = [];
  const englishSentences = sentenceCount(english);
  const draftSentences = sentenceCount(draft);
  if (englishSentences >= 2 && draftSentences < englishSentences) {
    problems.push(`${englishSentences} English sentences became ${draftSentences}`);
  }
  const band = gradeLowerBound(gradeBand);
  if (t.grade !== null && e.grade !== null) {
    const allowed = Math.max(e.grade, band + 2) + READING_GRADE_TOLERANCE;
    if (t.grade > allowed) problems.push(`${t.method} grade ${t.grade.toFixed(1)} is above ${allowed.toFixed(1)} (English ${e.grade.toFixed(1)}, grade ${band}+2, +${READING_GRADE_TOLERANCE})`);
  }
  if (locale === "ja" && t.kanjiShare !== undefined) {
    const limit = jaKanjiLimit(band);
    if (t.kanjiShare > limit) problems.push(`kanji share ${t.kanjiShare.toFixed(2)} is above ${limit} for grade ${band}`);
  }
  const summary = t.grade !== null ? `${t.method} ${t.grade.toFixed(1)} vs English ${e.grade?.toFixed(1)}` : `${t.method} (${t.confidence}): ${t.sentenceLength.toFixed(1)} per sentence`;
  return {
    passed: problems.length === 0,
    applicable: true,
    detail: problems.length === 0 ? summary : problems.join("; "),
    english: e,
    draft: t,
  };
}
