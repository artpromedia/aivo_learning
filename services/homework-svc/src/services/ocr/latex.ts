/**
 * Deterministic LaTeX / equation extraction and math normalization.
 *
 * These are pure functions: no I/O, no cloud calls, no randomness. They take a
 * block of recognized text (from any OCR engine) and:
 *   - normalize common OCR misreadings of math symbols into canonical Unicode
 *     (e.g. "pi" -> π, "**" -> ^, "sqrt" -> √, "x" between digits -> ×),
 *   - extract individual math expressions and classify them
 *     (equation / fraction / exponent / radical / inequality / function / ...),
 *   - render each expression to a LaTeX string.
 *
 * Adapted from aivo-platform's google-vision provider math detection +
 * orchestrator math-normalization, collapsed into reusable pure helpers so the
 * orchestrator's post-processing can be unit-tested with no network.
 */

export type MathExpressionType =
  | "equation"
  | "fraction"
  | "exponent"
  | "radical"
  | "summation"
  | "integral"
  | "inequality"
  | "function"
  | "unknown";

export interface MathExpression {
  /** The matched source text (after normalization). */
  raw: string;
  /** LaTeX rendering of `raw`. */
  latex: string;
  type: MathExpressionType;
}

export interface MathSubstitution {
  original: string;
  normalized: string;
  type: string;
}

export interface MathNormalizationResult {
  original: string;
  normalized: string;
  substitutions: MathSubstitution[];
}

/**
 * Normalize common OCR misreadings of math symbols into canonical Unicode.
 *
 * Ordered, deterministic substitution table. Each rule records what it changed
 * so callers can surface diagnostics. Pure: same input always yields the same
 * output and the same substitution list.
 */
export function normalizeMath(text: string): MathNormalizationResult {
  const substitutions: MathSubstitution[] = [];
  let normalized = text;

  const rules: Array<{ pattern: RegExp; replacement: string; type: string }> = [
    // Word forms of Greek letters and functions (do these before symbol fixes).
    { pattern: /\bpi\b/gi, replacement: "π", type: "greek" },
    { pattern: /\btheta\b/gi, replacement: "θ", type: "greek" },
    { pattern: /\balpha\b/gi, replacement: "α", type: "greek" },
    { pattern: /\bbeta\b/gi, replacement: "β", type: "greek" },
    { pattern: /\bsqrt\b/gi, replacement: "√", type: "function" },
    { pattern: /\binfinity\b/gi, replacement: "∞", type: "symbol" },
    // Operator normalization.
    { pattern: /\*{2}/g, replacement: "^", type: "operator" }, // ** -> ^
    { pattern: /(?<=\d\s?)x(?=\s?\d)/g, replacement: "×", type: "operator" }, // 3 x 4 -> 3 × 4
    { pattern: /(?<=\d\s?)X(?=\s?\d)/g, replacement: "×", type: "operator" },
    // Letter/digit confusion adjacent to operators (l -> 1, O -> 0).
    { pattern: /\bl\b(?=\s*[+\-*/=×÷])/g, replacement: "1", type: "letter-to-digit" },
    { pattern: /(?<=[+\-*/=×÷]\s*)\bl\b/g, replacement: "1", type: "letter-to-digit" },
    { pattern: /\bO\b(?=\s*[+\-*/=×÷])/g, replacement: "0", type: "letter-to-digit" },
    { pattern: /(?<=[+\-*/=×÷]\s*)\bO\b/g, replacement: "0", type: "letter-to-digit" },
  ];

  for (const { pattern, replacement, type } of rules) {
    const matches = normalized.match(pattern);
    if (matches) {
      for (const m of matches) {
        substitutions.push({ original: m, normalized: replacement, type });
      }
      normalized = normalized.replace(pattern, replacement);
    }
  }

  return { original: text, normalized, substitutions };
}

/** Render a single (already normalized) expression to LaTeX. */
export function toLatex(expression: string, type: MathExpressionType): string {
  let latex = expression.trim();

  // Fractions: a/b -> \frac{a}{b} (do this before generic / handling).
  if (type === "fraction") {
    const frac = latex.match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
    if (frac) {
      return `\\frac{${frac[1]}}{${frac[2]}}`;
    }
  }

  // Exponents: x^2 -> x^{2}.
  latex = latex.replace(/\^\s*(\w+)/g, "^{$1}");

  // Symbol -> LaTeX command map.
  const symbolMap: Array<[RegExp, string]> = [
    [/×/g, "\\times "],
    [/÷/g, "\\div "],
    [/√\s*/g, "\\sqrt"],
    [/π/g, "\\pi "],
    [/θ/g, "\\theta "],
    [/α/g, "\\alpha "],
    [/β/g, "\\beta "],
    [/[Σ∑]/g, "\\sum "],
    [/∫/g, "\\int "],
    [/≤/g, "\\leq "],
    [/≥/g, "\\geq "],
    [/≠/g, "\\neq "],
    [/∞/g, "\\infty "],
  ];
  for (const [re, cmd] of symbolMap) {
    latex = latex.replace(re, cmd);
  }

  // \sqrt9 -> \sqrt{9}; \sqrt(9) -> \sqrt{9}.
  latex = latex.replace(/\\sqrt\s*\(?\s*([\w\d]+)\s*\)?/g, "\\sqrt{$1}");

  return latex.replace(/\s+/g, " ").trim();
}

const EXPRESSION_PATTERNS: Array<{ regex: RegExp; type: MathExpressionType }> = [
  // Most specific first so a richer classification wins.
  { regex: /(?:sin|cos|tan|log|ln|exp)\s*\([^)]*\)/gi, type: "function" },
  { regex: /[Σ∑]\s*[\w\d()=]+/g, type: "summation" },
  { regex: /∫\s*[\w\d()]+/g, type: "integral" },
  { regex: /√\s*\(?\s*[\w\d]+\)?/g, type: "radical" },
  { regex: /[\w\d)]+\s*\^\s*[\w\d(]+/g, type: "exponent" },
  { regex: /\b\d+\s*\/\s*\d+\b/g, type: "fraction" },
  { regex: /[\w\d.]+\s*[<>≤≥≠]\s*[\w\d.]+/g, type: "inequality" },
  // Equations: a (possibly multi-term arithmetic) LHS, "=", then a RHS. The LHS
  // and RHS may contain operators/spaces so "2 + 3 = 5" is captured whole.
  {
    regex:
      /[\w\d().]+(?:\s*[+\-*/^×÷]\s*[\w\d().]+)*\s*=\s*[\w\d().]+(?:\s*[+\-*/^×÷]\s*[\w\d().]+)*/g,
    type: "equation",
  },
  // Bare arithmetic with no "=" (e.g. "2 + 3").
  { regex: /\d+\s*[+\-×÷*/]\s*\d+/g, type: "equation" },
];

/**
 * Extract distinct math expressions from text and render each to LaTeX.
 *
 * Overlapping matches are de-duplicated by character span so a single equation
 * is reported once with its most specific classification.
 */
export function extractMathExpressions(text: string): MathExpression[] {
  interface Hit {
    start: number;
    end: number;
    raw: string;
    type: MathExpressionType;
  }
  const hits: Hit[] = [];

  for (const { regex, type } of EXPRESSION_PATTERNS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const raw = m[0].trim();
      if (raw.length === 0) continue;
      // Recompute the trimmed span so de-dup is accurate.
      const leading = m[0].length - m[0].trimStart().length;
      const start = m.index + leading;
      const end = start + raw.length;
      hits.push({ start, end, raw, type });
      // Guard against zero-width matches looping forever.
      if (m.index === regex.lastIndex) regex.lastIndex++;
    }
  }

  // Sort by start, then by span length descending (prefer the widest /
  // earliest-declared, i.e. most specific, classification for a given region).
  hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));

  const accepted: Hit[] = [];
  for (const hit of hits) {
    const overlaps = accepted.some(
      (a) => hit.start < a.end && a.start < hit.end,
    );
    if (!overlaps) accepted.push(hit);
  }

  accepted.sort((a, b) => a.start - b.start);

  return accepted.map((h) => ({
    raw: h.raw,
    latex: toLatex(h.raw, h.type),
    type: h.type,
  }));
}

/** True when the text contains at least one recognizable math expression. */
export function containsMath(text: string): boolean {
  return extractMathExpressions(text).length > 0;
}
