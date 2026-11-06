/**
 * Text helpers shared by the K-T2 draft checks.
 * Design: docs/i18n/kt2-translation-pipeline-design.md.
 */

/**
 * Replace every occurrence of each protected text with spaces of the same
 * length, longest first, so the rest of the string can be measured without
 * the spans (a math expression's digits are not "numbers to localize", a
 * kept English word is not "the draft's language").
 */
export function maskTexts(text: string, protectedTexts: readonly string[]): string {
  let out = text;
  const sorted = [...new Set(protectedTexts.filter((t) => t.length > 0))].sort((a, b) => b.length - a.length);
  for (const needle of sorted) {
    if (!out.includes(needle)) continue;
    out = out.split(needle).join(" ".repeat(needle.length));
  }
  return out;
}

/** Whitespace-separated tokens that contain at least one letter. */
export function letterWords(text: string): string[] {
  return text.split(/\s+/u).filter((w) => /\p{L}/u.test(w));
}

/**
 * Sentence count: runs of sentence-final punctuation in any of the ten
 * locales' scripts (. ! ? 。 ！ ？ ؟ ।). A period between two digits is a
 * decimal point, not a sentence end. Text with letters and no terminator is
 * one sentence; text with no letters is zero.
 */
export function sentenceCount(text: string): number {
  if (!/\p{L}/u.test(text)) return 0;
  const ends = text.match(/[!?。！？؟।]+|(?<!\d)\.+|\.+(?!\d)/gu) ?? [];
  // Trailing terminator runs that follow no letters (e.g. "…!!") still count once.
  return Math.max(1, ends.length);
}

/**
 * The lower bound of a grade band as a number, at least 1 (the rule
 * scripts/curriculum/k12-quality-check.mjs applies): "K" and "PRE_K" are 1,
 * "3-5" is 3, "k5" (scene band K-5) is 1, "ADULT" is 12.
 */
export function gradeLowerBound(band: string | null | undefined): number {
  if (!band) return 1;
  const b = band.trim().toLowerCase();
  if (b === "adult") return 12;
  if (/^(pre_?k|prek|k)/.test(b)) return 1;
  const m = /\d+/.exec(b);
  return m ? Math.max(1, Number(m[0])) : 1;
}

/** NFC, LF line ends, collapsed blanks, trimmed (the K-T1 canonical form, without hashing). */
export function canonical(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}
