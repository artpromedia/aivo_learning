/**
 * Glossary / do-not-translate enforcement.
 *
 * `DO_NOT_TRANSLATE` holds low-ambiguity brand + domain tokens that must survive a
 * translation verbatim; it is HARD-checked (a violation rejects the key → English fallback).
 *
 * `PROPER_NOUNS` holds character/product names that are also ordinary words in English
 * ("Cloud" the mascot, tutor names). A substring gate on these would false-positive on
 * normal prose, so they are only passed to the model as a hint — never hard-checked.
 */
export const DO_NOT_TRANSLATE: string[] = [
  "AIVO Learning", "AIVO Admin", "AIVO", "IEP", "504", "SSO", "PIN",
];

export const PROPER_NOUNS: string[] = ["Cloud", "Nova", "Sage"];

/** Case-sensitive, boundary-aware containment (so "PIN" ≠ "shipping", "AIVO" matches "AIVOに"). */
function containsTerm(text: string, term: string): boolean {
  if (/^[\w ]+$/.test(term)) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<!\\w)${escaped}(?!\\w)`).test(text);
  }
  return text.includes(term);
}

/** DNT terms present in `source` but missing from `candidate`. Empty array = clean. */
export function glossaryViolations(source: string, candidate: string): string[] {
  return DO_NOT_TRANSLATE.filter((term) => containsTerm(source, term) && !containsTerm(candidate, term));
}
