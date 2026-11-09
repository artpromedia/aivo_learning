/**
 * Never-translate markers: spans of the English a variant must keep
 * verbatim. Detection is deterministic so K-T2's checks and this package's
 * validator always agree. Explicit markers (data/source-markers) add what
 * the rules cannot see; see markers.ts.
 *
 * Kinds and rules:
 *   math             fractions and expressions of numbers, single-letter
 *                    variables and operators (+ − - × ÷ * / = < > ≤ ≥ ≠ ^)
 *                    with at least one operator; tokens with sub/superscript
 *                    digits (H₂O, x²); a comparison sign standing alone.
 *   variable         x y z n m k standing alone, in math-like units.
 *   code             backtick spans everywhere; snake_case and camelCase
 *                    identifiers everywhere; name(…) calls and a.bc member
 *                    access in coding units.
 *   glossary         do-not-translate terms, tutor names and brand
 *                    characters from docs/i18n/translation-glossary.json,
 *                    case-sensitive, whole words.
 *   target_language  in literacy and world-language units: text inside
 *                    double quotes, or single quotes that open after a
 *                    non-letter and close before one (so "don't" is not a
 *                    quote), Spanish ¡…! and ¿…? spans, and the head of a
 *                    "term — gloss" vocabulary entry.
 *   placeholder      {name} and <tag>.
 * Bare numbers are not protected: K-T2 checks them with locale formatting.
 */
import type { ProtectedKind, ProtectedSpan } from "../types.js";

export interface ProtectContext {
  /** Glossary do-not-translate terms (see `glossaryTermsFrom`). */
  glossaryTerms: readonly string[];
  /** Math, science, engineering or coding unit: enables the `variable` rule. */
  mathLike: boolean;
  /** Coding unit: enables call and member-access code rules. */
  codeLike: boolean;
  /** Literacy or world-language unit: the language quoted spans are in, else null. */
  targetLanguage: string | null;
  /** World-language unit: enables ¡…! and ¿…? spans. */
  worldLanguage: boolean;
  /** The string is a `vocab[]` entry ("term — gloss"). */
  vocabEntry: boolean;
}

const BOUND_BEFORE = String.raw`(?<![\p{L}\p{N}_])`;
const BOUND_AFTER = String.raw`(?![\p{L}\p{N}_])`;
const OPERAND = String.raw`(?:\d+(?:[.,]\d+)*[a-z]?|[A-Za-z]|\([^()\n]{1,40}\))`;
const OPERATOR = String.raw`[+\-−×÷*/=<>≤≥≠^]`;

const MATH_EXPRESSION = new RegExp(
  `${BOUND_BEFORE}${OPERAND}(?:[ \\t]*${OPERATOR}[ \\t]*${OPERAND})+${BOUND_AFTER}`,
  "gu",
);
const SCRIPT_DIGITS = /[^\s,;:!?()]*[₀-₉⁰-⁹¹²³](?:[^\s,;:!?().]|\.(?=\S))*/gu;
const LONE_COMPARISON = /(?<=^|[\s(])[<>=≤≥≠](?=$|[\s,.;:!?)])/gu;
const VARIABLE = /(?<![\p{L}\p{N}_'’])[xyznmk](?![\p{L}\p{N}_'’])/gu;
const BACKTICK = /`[^`\n]+`/gu;
const SNAKE_CASE = new RegExp(`${BOUND_BEFORE}[a-z][a-z0-9]*(?:_[a-z0-9]+)+${BOUND_AFTER}`, "gu");
const CAMEL_CASE = new RegExp(`${BOUND_BEFORE}[a-z]+(?:[A-Z][a-z0-9]*)+${BOUND_AFTER}`, "gu");
const CALL = new RegExp(`${BOUND_BEFORE}[A-Za-z_][A-Za-z0-9_]*\\([^()\\n]{0,40}\\)`, "gu");
const MEMBER = new RegExp(`${BOUND_BEFORE}[A-Za-z_][A-Za-z0-9_]*\\.[A-Za-z_][A-Za-z0-9_]+${BOUND_AFTER}`, "gu");
const QUOTED = /"([^"\n]+)"|“([^”\n]+)”|(?<![\p{L}\p{N}])['‘]([^'‘’\s][^'‘’\n]{0,40}?)['’](?![\p{L}\p{N}])/gu;
const SPANISH_MARKS = /¡[^!\n]{1,80}!|¿[^?\n]{1,80}\?/gu;
const VOCAB_HEAD = /^(.+?)\s+[—–-]\s+\S/u;
const PLACEHOLDER = /\{[A-Za-z0-9_]+\}|<\/?[A-Za-z][^<>\n]{0,40}>/gu;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collect(
  out: ProtectedSpan[],
  text: string,
  pattern: RegExp,
  kind: ProtectedKind,
  extra: { lang?: string; group?: boolean } = {},
): void {
  pattern.lastIndex = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match[0].length === 0) {
      pattern.lastIndex += 1;
      continue;
    }
    let value = match[0];
    let start = match.index;
    if (extra.group) {
      const inner = match.slice(1).find((g) => typeof g === "string");
      if (!inner) continue;
      start = match.index + match[0].indexOf(inner);
      value = inner;
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) continue;
    start += value.indexOf(trimmed);
    const span: ProtectedSpan = { kind, text: trimmed, start, end: start + trimmed.length, origin: "auto" };
    if (extra.lang) span.lang = extra.lang;
    out.push(span);
  }
}

/**
 * Keep the outermost span where spans overlap: earlier start first, then the
 * longer one. A kept outer span already protects what it contains.
 */
export function mergeSpans(spans: readonly ProtectedSpan[]): ProtectedSpan[] {
  const located = spans.filter((s) => s.start >= 0);
  const unlocated = spans.filter((s) => s.start < 0);
  const sorted = [...located].sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const kept: ProtectedSpan[] = [];
  for (const span of sorted) {
    const last = kept[kept.length - 1];
    if (last && span.start < last.end) continue;
    kept.push(span);
  }
  return [...kept, ...unlocated];
}

/** Automatic never-translate spans of one English string. */
export function detectProtectedSpans(text: string, ctx: ProtectContext): ProtectedSpan[] {
  const spans: ProtectedSpan[] = [];
  collect(spans, text, PLACEHOLDER, "placeholder");
  collect(spans, text, BACKTICK, "code");
  collect(spans, text, SNAKE_CASE, "code");
  collect(spans, text, CAMEL_CASE, "code");
  if (ctx.codeLike) {
    collect(spans, text, CALL, "code");
    collect(spans, text, MEMBER, "code");
  }
  collect(spans, text, MATH_EXPRESSION, "math");
  collect(spans, text, SCRIPT_DIGITS, "math");
  collect(spans, text, LONE_COMPARISON, "math");
  if (ctx.mathLike) collect(spans, text, VARIABLE, "variable");
  for (const term of ctx.glossaryTerms) {
    if (term.trim().length === 0) continue;
    collect(spans, text, new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "gu"), "glossary");
  }
  if (ctx.targetLanguage) {
    const lang = ctx.targetLanguage;
    collect(spans, text, QUOTED, "target_language", { lang, group: true });
    if (ctx.worldLanguage) collect(spans, text, SPANISH_MARKS, "target_language", { lang });
    if (ctx.vocabEntry) {
      const head = VOCAB_HEAD.exec(text);
      if (head) {
        const value = head[1].trim();
        const start = text.indexOf(value);
        spans.push({ kind: "target_language", text: value, start, end: start + value.length, lang, origin: "auto" });
      }
    }
  }
  return mergeSpans(spans);
}

/** Number of non-overlapping occurrences of `needle` in `haystack`. */
export function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) return 0;
  let count = 0;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + needle.length)) count += 1;
  return count;
}

/**
 * The spans a localized text dropped: for each distinct span text, the
 * variant must contain it at least as often as the English spans list it.
 */
export function missingProtectedSpans(localized: string, spans: readonly ProtectedSpan[]): ProtectedSpan[] {
  const required = new Map<string, { span: ProtectedSpan; count: number }>();
  for (const span of spans) {
    const entry = required.get(span.text);
    if (entry) entry.count += 1;
    else required.set(span.text, { span, count: 1 });
  }
  const missing: ProtectedSpan[] = [];
  for (const { span, count } of required.values()) {
    if (countOccurrences(localized, span.text) < count) missing.push(span);
  }
  return missing;
}

/** Shape of docs/i18n/translation-glossary.json this package reads. */
export interface GlossaryDocument {
  doNotTranslate?: { terms?: unknown };
  tutorNames?: { terms?: unknown; brandCharacters?: unknown };
}

/** The do-not-translate terms, tutor names and brand characters of the glossary. */
export function glossaryTermsFrom(glossary: GlossaryDocument): string[] {
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
  const terms = [
    ...list(glossary.doNotTranslate?.terms),
    ...list(glossary.tutorNames?.terms),
    ...list(glossary.tutorNames?.brandCharacters),
  ];
  // Longest first, so "AIVO Learning" is found before "AIVO".
  return [...new Set(terms)].sort((a, b) => b.length - a.length || a.localeCompare(b));
}
