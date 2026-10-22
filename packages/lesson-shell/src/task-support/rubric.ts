/**
 * Sentence rubric patterns: a small, closed, deterministic grammar the
 * reviewed rubrics are written in. It exists so valid alternatives (word
 * choice, clause order, contractions, an inserted detail) are accepted by
 * construction, and so anything the rubric did not anticipate is reported
 * as "outside the rubric" (uncertain → review), never as wrong and never
 * as right by word overlap.
 *
 * Pattern syntax (whitespace-separated elements, matched against the whole
 * normalised sentence):
 *   word            a literal token
 *   (a|b|c_d)       alternatives; `_` joins a multi-word alternative
 *   x?  (a|b)?      optional element
 *   {any:0-3}       a bounded run of free tokens (detail the rubric does not measure)
 *
 * Normalisation keeps every letter, accent and inflection (hablé ≠ hable,
 * went ≠ goed); it lowercases, folds curly quotes, drops punctuation and
 * expands the unambiguous English contractions (didn't → did not).
 */

export type PatternElement =
  | { kind: "lit"; alternatives: string[][]; optional: boolean }
  | { kind: "any"; min: number; max: number };

export interface CompiledPattern {
  source: string;
  elements: PatternElement[];
}

const EN_CONTRACTIONS: Record<string, string[]> = {
  "can't": ["can", "not"],
  "cannot": ["can", "not"],
  "won't": ["will", "not"],
  "shan't": ["shall", "not"],
  "i'm": ["i", "am"],
  "let's": ["let", "us"],
};
const EN_SUFFIXES: Array<[string, string]> = [
  ["n't", "not"],
  ["'re", "are"],
  ["'ve", "have"],
  ["'ll", "will"],
];

function expandEnglish(token: string): string[] {
  const whole = EN_CONTRACTIONS[token];
  if (whole) return whole;
  for (const [suffix, word] of EN_SUFFIXES) {
    if (token.length > suffix.length && token.endsWith(suffix)) {
      return [token.slice(0, -suffix.length), word];
    }
  }
  return [token];
}

/** Normalise a sentence into comparable tokens (letters/inflection preserved). */
export function normalizeTokens(text: string, language: string): string[] {
  const lang = language.toLowerCase().split("-")[0];
  const lowered = text.normalize("NFC").toLocaleLowerCase(language);
  const cleaned = lowered
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”«»"]/g, " ")
    .replace(/[¡!¿?.,;:()[\]{}…–—]/g, " ");
  const out: string[] = [];
  for (const raw of cleaned.split(/\s+/)) {
    const token = raw.replace(/^['-]+|['-]+$/g, "");
    if (!token) continue;
    if (lang === "en") out.push(...expandEnglish(token));
    else out.push(token);
  }
  return out;
}

export class RubricPatternError extends Error {
  constructor(
    readonly pattern: string,
    message: string,
  ) {
    super(`rubric pattern "${pattern}": ${message}`);
  }
}

/** Compile a pattern; throws RubricPatternError on malformed syntax. */
export function compilePattern(source: string, language: string): CompiledPattern {
  const elements: PatternElement[] = [];
  for (const raw of source.trim().split(/\s+/)) {
    if (!raw) continue;
    const any = /^\{any:(\d+)-(\d+)\}$/.exec(raw);
    if (any) {
      const min = Number(any[1]);
      const max = Number(any[2]);
      if (min > max || max > 6) throw new RubricPatternError(source, `bad wildcard ${raw} (max 6 free tokens)`);
      elements.push({ kind: "any", min, max });
      continue;
    }
    const optional = raw.endsWith("?");
    const body = optional ? raw.slice(0, -1) : raw;
    let alternativesRaw: string[];
    if (body.startsWith("(")) {
      if (!body.endsWith(")")) throw new RubricPatternError(source, `unclosed group ${raw}`);
      alternativesRaw = body.slice(1, -1).split("|");
    } else {
      if (/[()|{}]/.test(body)) throw new RubricPatternError(source, `stray group syntax in ${raw}`);
      alternativesRaw = [body];
    }
    const alternatives = alternativesRaw.map((alt) => {
      if (!alt) throw new RubricPatternError(source, `empty alternative in ${raw} (use ? for optional)`);
      const tokens = normalizeTokens(alt.replace(/_/g, " "), language);
      if (tokens.length === 0) throw new RubricPatternError(source, `alternative "${alt}" normalises to nothing`);
      return tokens;
    });
    elements.push({ kind: "lit", alternatives, optional });
  }
  if (elements.length === 0) throw new RubricPatternError(source, "empty pattern");
  return { source, elements };
}

const MATCH_BUDGET = 20_000;

/** Whole-sentence match of normalised tokens against a compiled pattern. */
export function matchPattern(pattern: CompiledPattern, tokens: readonly string[]): boolean {
  let budget = MATCH_BUDGET;
  const memo = new Map<string, boolean>();
  const go = (ei: number, ti: number): boolean => {
    if (--budget < 0) return false;
    const key = `${ei}:${ti}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    let result = false;
    if (ei === pattern.elements.length) {
      result = ti === tokens.length;
    } else {
      const el = pattern.elements[ei];
      if (el.kind === "any") {
        for (let n = el.min; n <= el.max && ti + n <= tokens.length && !result; n++) result = go(ei + 1, ti + n);
      } else {
        for (const alt of el.alternatives) {
          if (alt.every((t, i) => tokens[ti + i] === t) && go(ei + 1, ti + alt.length)) {
            result = true;
            break;
          }
        }
        if (!result && el.optional) result = go(ei + 1, ti);
      }
    }
    memo.set(key, result);
    return result;
  };
  return go(0, 0);
}

/** Convenience: does `text` match any of `patterns`? */
export function matchesAny(text: string, patterns: readonly string[], language: string): string | null {
  const tokens = normalizeTokens(text, language);
  for (const p of patterns) {
    if (matchPattern(compilePattern(p, language), tokens)) return p;
  }
  return null;
}

/** Sentence-initial capital (after opening marks) and a terminal mark. */
export function punctuationFacts(text: string): { capital: boolean; terminal: boolean } {
  const trimmed = text.trim();
  const start = trimmed.replace(/^[¡¿"'“‘(\s]+/, "");
  const first = start.charAt(0);
  const capital = first !== "" && first === first.toLocaleUpperCase() && first !== first.toLocaleLowerCase();
  const terminal = /[.!?…]["'”’)]*$/.test(trimmed);
  return { capital, terminal };
}
