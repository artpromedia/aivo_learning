/**
 * Back-translation similarity (K-T2 check `back_translation`).
 *
 * The draft is translated back to English by a second call through the same
 * provider; the result is compared with the English source. The measure is
 * F1 over content-word stems (stop words removed, a light suffix stemmer,
 * accents folded, numbers kept as words). It is lexical: paraphrase lowers
 * it and synonyms are invisible, so the threshold is set to catch gross
 * meaning drift, and English with fewer than three content words is not
 * judged. Both constants are provisional (design note, open decision 5).
 */

export const BACK_TRANSLATION_THRESHOLD = 0.4;
export const BACK_TRANSLATION_MIN_CONTENT_WORDS = 3;

const STOP_WORDS = new Set(
  (
    "a an and are as at be been but by can could did do does for from had has have he her here him his how i if in into is it its " +
    "just let me more my no not of on or our out she so some than that the their them then there these they this those to too up " +
    "us was we were what when where which who why will with would you your yours it's let's i'm you're we're don't can't won't " +
    "isn't aren't am get got now very each one's own"
  ).split(/\s+/),
);

function stem(word: string): string {
  if (/^\d+$/.test(word) || word.length <= 3) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ed") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("es") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Content-word stems of an English text. */
export function contentStems(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/(?<=\d),(?=\d{3}\b)/g, "")
    .split(/[^\p{L}\p{N}']+/u)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w))
    .map(stem);
}

/** F1 of the two multisets of content stems (1 when both are empty). */
export function stemF1(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 && b.length === 0) return 1;
  const pool = new Map<string, number>();
  for (const w of b) pool.set(w, (pool.get(w) ?? 0) + 1);
  let common = 0;
  for (const w of a) {
    const n = pool.get(w) ?? 0;
    if (n > 0) {
      common += 1;
      pool.set(w, n - 1);
    }
  }
  return (2 * common) / (a.length + b.length);
}

export interface SimilarityVerdict {
  passed: boolean;
  applicable: boolean;
  score: number;
  detail: string;
}

export function judgeBackTranslation(english: string, backTranslation: string): SimilarityVerdict {
  const source = contentStems(english);
  const back = contentStems(backTranslation);
  const score = stemF1(source, back);
  if (source.length < BACK_TRANSLATION_MIN_CONTENT_WORDS) {
    return { passed: true, applicable: false, score, detail: `not applicable: under ${BACK_TRANSLATION_MIN_CONTENT_WORDS} content words` };
  }
  const passed = score >= BACK_TRANSLATION_THRESHOLD;
  return {
    passed,
    applicable: true,
    score,
    detail: passed ? `similarity ${score.toFixed(2)}` : `similarity ${score.toFixed(2)} is below ${BACK_TRANSLATION_THRESHOLD}: the meaning may have drifted`,
  };
}
