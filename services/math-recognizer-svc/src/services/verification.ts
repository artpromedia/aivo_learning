/**
 * Deterministic verification authority for worked math.
 *
 * Pure functions, no network, no LLM. This module — not the recognizer and
 * never a language model — decides mathematical correctness/equivalence:
 *   - exact rational arithmetic (bigint numerator/denominator, no float drift)
 *   - algebraic equivalence via polynomial normal form (commutativity,
 *     distributivity, fraction simplification, decimal/fraction equivalence,
 *     sign handling)
 *   - single-unknown linear-equation equivalence (proportional normal forms)
 *   - unit-consistency over the unit vocabulary the expression parser
 *     already recognizes (cm/m/in and their squared forms)
 *   - first-divergence detection across an ordered step list
 *
 * Honesty contract: anything outside the supported forms yields a typed
 * "unsupported" / "not-enough-evidence" verdict — never a guess. Verdicts
 * computed over a heuristically disambiguated reading (e.g. "8 x 4" read as
 * multiplication) are marked `basedOnAssumedReading` so callers can require
 * learner confirmation instead of silently scoring.
 */

export const VERIFIER_IDENTITY = {
  id: "deterministic-math-verifier",
  version: "1.0.0",
} as const;

export type VerificationStatus =
  | "equivalent"
  | "not-equivalent"
  | "unsupported"
  | "not-enough-evidence"
  | "invalid";

export interface VerificationVerdict {
  status: VerificationStatus;
  method?:
    | "rational-arithmetic"
    | "polynomial-normal-form"
    | "linear-equation-normal-form"
    | "exact-string-match"
    | "unit-label-comparison";
  detail?: string;
  /** Canonical rational value of the left/right side when constant. */
  leftValue?: string;
  rightValue?: string;
  /** True when the verdict rests on a heuristic reading of ambiguous input. */
  basedOnAssumedReading?: boolean;
}

/**
 * Verification expression-class truth for the capability endpoint. "live"
 * means the deterministic verifier decides this class; "unsupported" means
 * it honestly refuses (typed unsupported verdict) rather than guessing.
 */
export const VERIFICATION_CLASS_STATES: Record<string, "live" | "unsupported"> = {
  "arithmetic-rational": "live",
  "fraction-equivalence": "live",
  "decimal-fraction-equivalence": "live",
  "signed-numbers": "live",
  "polynomial-equivalence": "live",
  "linear-equation-single-unknown": "live",
  "unit-consistency-length-area": "live",
  "first-divergence-detection": "live",
  "nonlinear-equations": "unsupported",
  "variable-division-rational-functions": "unsupported",
  "functions-radicals-trig-logs": "unsupported",
  "inequalities": "unsupported",
};

// ---------------------------------------------------------------------------
// Normalization (units, unicode operators, the number-x-number heuristic)
// ---------------------------------------------------------------------------

export interface NormalizationSubstitution {
  /** Offsets into `normalizedText`. */
  start: number;
  end: number;
  text: string;
  assumed: string;
  alternative: string;
  reason: string;
}

export interface NormalizedMathText {
  raw: string;
  normalizedText: string;
  /** Canonical unit labels stripped from number-adjacent positions. */
  units: string[];
  /** Heuristic readings applied; non-empty means the parse is an assumption. */
  substitutions: NormalizationSubstitution[];
}

/** Unit forms aligned with expression-parser's UNIT_PATTERNS, but only
 * stripped when directly following a number so variables like `m` survive. */
const NUMBER_ADJACENT_UNIT =
  /(?<=\d)\s*(sq\.?\s*cm|sq\.?\s*m|sq\.?\s*in|square\s*cm|square\s*m|square\s*in|square\s*centimeters?|square\s*meters?|square\s*inches|cm\s*\^?\s*2|m\s*\^?\s*2|in\s*\^?\s*2|centimeters?|meters?|inches|inch|cm|in|m)\b/gi;

function canonicalUnit(match: string): string {
  const flat = match.toLowerCase().replace(/[\s.^]+/g, "");
  if (/^(sqcm|squarecm|squarecentimeters?|cm2)$/.test(flat)) return "cm^2";
  if (/^(sqm|squarem|squaremeters?|m2)$/.test(flat)) return "m^2";
  if (/^(sqin|squarein|squareinches|in2)$/.test(flat)) return "in^2";
  if (/^(cm|centimeters?)$/.test(flat)) return "cm";
  if (/^(m|meters?)$/.test(flat)) return "m";
  return "in";
}

export function normalizeMathText(rawInput: string): NormalizedMathText {
  const raw = rawInput.trim();
  // Exact unicode operator mappings (no ambiguity, no substitution record).
  let text = raw
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/·/g, "*")
    .replace(/\s+/g, " ");

  // Strip number-adjacent unit annotations, recording canonical labels.
  // A bare "m" after a digit is ambiguous (meters vs the variable m, as in
  // "3m + 2"), so stripping it is recorded as an assumed reading; the other
  // forms (cm, in, ^2/square/word variants) are unambiguous in this domain.
  const units: string[] = [];
  const substitutions: NormalizationSubstitution[] = [];
  {
    let stripped = "";
    let cursor = 0;
    NUMBER_ADJACENT_UNIT.lastIndex = 0;
    let unitMatch: RegExpExecArray | null;
    while ((unitMatch = NUMBER_ADJACENT_UNIT.exec(text)) !== null) {
      const label = canonicalUnit(unitMatch[0]);
      units.push(label);
      stripped += text.slice(cursor, unitMatch.index);
      if (unitMatch[0].trim().toLowerCase() === "m") {
        substitutions.push({
          start: stripped.length,
          end: stripped.length,
          text: unitMatch[0].trim(),
          assumed: "the unit meters",
          alternative: "the variable m",
          reason: "bare 'm' after a number read as a unit, not a variable",
        });
      }
      cursor = unitMatch.index + unitMatch[0].length;
    }
    stripped += text.slice(cursor);
    text = stripped.replace(/\s+/g, " ").trim();
  }

  // Heuristic: a lone "x" directly between two numbers is read as
  // multiplication ("8 x 4" → "8 * 4"). This is an assumption — the learner
  // could conceivably mean 8·x·4 — so it is recorded as a substitution.
  let result = "";
  let cursor = 0;
  const heuristic = /(\d\s*)[xX](\s*\d)/g;
  let m: RegExpExecArray | null;
  while ((m = heuristic.exec(text)) !== null) {
    const xIndex = m.index + m[1].length;
    result += text.slice(cursor, xIndex) + "*";
    substitutions.push({
      start: result.length - 1,
      end: result.length,
      text: text.slice(m.index, xIndex + 1 + m[2].length),
      assumed: "multiplication",
      alternative: "the variable x",
      reason: "lone 'x' between two numbers read as multiplication",
    });
    cursor = xIndex + 1;
    // Allow overlapping matches like "2 x 3 x 4".
    heuristic.lastIndex = cursor;
  }
  result += text.slice(cursor);

  return { raw, normalizedText: result, units, substitutions };
}

// ---------------------------------------------------------------------------
// Exact rational arithmetic
// ---------------------------------------------------------------------------

interface Rational {
  n: bigint;
  d: bigint; // always > 0, gcd-reduced
}

class UnsupportedFormError extends Error {}
class InvalidExpressionError extends Error {}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function rational(n: bigint, d: bigint): Rational {
  if (d === 0n) throw new InvalidExpressionError("division by zero");
  const sign = d < 0n ? -1n : 1n;
  const g = gcdBig(n, d);
  return { n: (n * sign) / g, d: (d * sign) / g };
}

function ratFromNumberToken(token: string): Rational {
  const dot = token.indexOf(".");
  if (dot === -1) return rational(BigInt(token), 1n);
  const whole = token.slice(0, dot) || "0";
  const frac = token.slice(dot + 1);
  const scale = 10n ** BigInt(frac.length);
  return rational(BigInt(whole) * scale + BigInt(frac), scale);
}

const ratAdd = (a: Rational, b: Rational): Rational =>
  rational(a.n * b.d + b.n * a.d, a.d * b.d);
const ratMul = (a: Rational, b: Rational): Rational => rational(a.n * b.n, a.d * b.d);
const ratDiv = (a: Rational, b: Rational): Rational => rational(a.n * b.d, a.d * b.n);
const ratNeg = (a: Rational): Rational => ({ n: -a.n, d: a.d });
const ratIsZero = (a: Rational): boolean => a.n === 0n;
const ratEquals = (a: Rational, b: Rational): boolean => a.n === b.n && a.d === b.d;

function ratToString(a: Rational): string {
  return a.d === 1n ? a.n.toString() : `${a.n}/${a.d}`;
}

// ---------------------------------------------------------------------------
// Polynomial normal form (Map: sorted monomial key -> rational coefficient)
// ---------------------------------------------------------------------------

type Poly = Map<string, Rational>;
const CONST_KEY = "";
const MAX_EXPONENT = 12;

function polyConst(r: Rational): Poly {
  const p: Poly = new Map();
  if (!ratIsZero(r)) p.set(CONST_KEY, r);
  return p;
}

function polyVar(name: string): Poly {
  return new Map([[`${name}^1`, rational(1n, 1n)]]);
}

function polyAdd(a: Poly, b: Poly): Poly {
  const out: Poly = new Map(a);
  for (const [key, coeff] of b) {
    const existing = out.get(key);
    const sum = existing ? ratAdd(existing, coeff) : coeff;
    if (ratIsZero(sum)) out.delete(key);
    else out.set(key, sum);
  }
  return out;
}

function polyNeg(a: Poly): Poly {
  const out: Poly = new Map();
  for (const [key, coeff] of a) out.set(key, ratNeg(coeff));
  return out;
}

function monomialMul(k1: string, k2: string): string {
  if (k1 === CONST_KEY) return k2;
  if (k2 === CONST_KEY) return k1;
  const powers = new Map<string, number>();
  for (const part of [...k1.split("*"), ...k2.split("*")]) {
    const [name, exp] = part.split("^");
    powers.set(name, (powers.get(name) ?? 0) + Number(exp));
  }
  return [...powers.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, exp]) => `${name}^${exp}`)
    .join("*");
}

function polyMul(a: Poly, b: Poly): Poly {
  let out: Poly = new Map();
  for (const [ka, ca] of a) {
    for (const [kb, cb] of b) {
      const key = monomialMul(ka, kb);
      const term: Poly = new Map([[key, ratMul(ca, cb)]]);
      out = polyAdd(out, term);
    }
  }
  return out;
}

function polyAsConst(p: Poly): Rational | null {
  if (p.size === 0) return rational(0n, 1n);
  if (p.size === 1 && p.has(CONST_KEY)) return p.get(CONST_KEY)!;
  return null;
}

function polyDegree(p: Poly): number {
  let degree = 0;
  for (const key of p.keys()) {
    if (key === CONST_KEY) continue;
    let total = 0;
    for (const part of key.split("*")) total += Number(part.split("^")[1]);
    degree = Math.max(degree, total);
  }
  return degree;
}

function polyEquals(a: Poly, b: Poly): boolean {
  if (a.size !== b.size) return false;
  for (const [key, coeff] of a) {
    const other = b.get(key);
    if (!other || !ratEquals(coeff, other)) return false;
  }
  return true;
}

function polyVariables(p: Poly): Set<string> {
  const vars = new Set<string>();
  for (const key of p.keys()) {
    if (key === CONST_KEY) continue;
    for (const part of key.split("*")) vars.add(part.split("^")[0]);
  }
  return vars;
}

// ---------------------------------------------------------------------------
// Tokenizer + recursive-descent parser
// ---------------------------------------------------------------------------

type Token =
  | { type: "num"; value: string }
  | { type: "ident"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" | "(" | ")" };

const KNOWN_FUNCTION_NAMES = new Set([
  "sqrt", "sin", "cos", "tan", "log", "ln", "abs", "exp",
]);

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(text[i + 1] ?? ""))) {
      let j = i;
      while (j < text.length && /[0-9.]/.test(text[j])) j++;
      const value = text.slice(i, j);
      if ((value.match(/\./g) ?? []).length > 1) {
        throw new UnsupportedFormError(`malformed number "${value}"`);
      }
      tokens.push({ type: "num", value: value.startsWith(".") ? `0${value}` : value });
      i = j;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (j < text.length && /[A-Za-z]/.test(text[j])) j++;
      if (j < text.length && /[0-9]/.test(text[j])) {
        throw new UnsupportedFormError(
          `ambiguous adjacency "${text.slice(i, j + 1)}" (letter directly followed by digit)`,
        );
      }
      tokens.push({ type: "ident", value: text.slice(i, j) });
      i = j;
      continue;
    }
    if ("+-*/^()".includes(ch)) {
      tokens.push({ type: "op", value: ch as "+" });
      i++;
      continue;
    }
    throw new UnsupportedFormError(`unsupported character "${ch}"`);
  }
  return insertImplicitMultiplication(tokens);
}

/** Insert explicit `*` for the unambiguous juxtapositions: 2x, 2(, )(, )2, )x.
 *  Refuse the ambiguous ones (num num, ident ident, ident() honestly. */
function insertImplicitMultiplication(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const prev = out[out.length - 1];
    const cur = tokens[i];
    if (prev) {
      const prevIsValueEnd =
        prev.type === "num" || prev.type === "ident" || (prev.type === "op" && prev.value === ")");
      const curIsValueStart =
        cur.type === "num" || cur.type === "ident" || (cur.type === "op" && cur.value === "(");
      if (prevIsValueEnd && curIsValueStart) {
        if (prev.type === "ident" && cur.type === "op" && cur.value === "(") {
          const hint = KNOWN_FUNCTION_NAMES.has(prev.value.toLowerCase())
            ? `function "${prev.value}(...)" is`
            : `"${prev.value}(...)" looks like a function application, which is`;
          throw new UnsupportedFormError(`${hint} outside supported forms`);
        }
        if (prev.type === "num" && cur.type === "num") {
          throw new UnsupportedFormError("two adjacent numbers without an operator");
        }
        if (prev.type === "ident" && cur.type === "ident") {
          throw new UnsupportedFormError(
            `adjacent names "${prev.value} ${cur.value}" without an operator`,
          );
        }
        out.push({ type: "op", value: "*" });
      }
    }
    out.push(cur);
  }
  return out;
}

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): Poly {
    if (this.tokens.length === 0) {
      throw new UnsupportedFormError("empty expression");
    }
    const poly = this.parseExpr();
    if (this.pos < this.tokens.length) {
      throw new UnsupportedFormError("unexpected trailing tokens");
    }
    return poly;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private takeOp(...values: string[]): string | null {
    const token = this.peek();
    if (token?.type === "op" && values.includes(token.value)) {
      this.pos++;
      return token.value;
    }
    return null;
  }

  private parseExpr(): Poly {
    let left = this.parseTerm();
    let op: string | null;
    while ((op = this.takeOp("+", "-")) !== null) {
      const right = this.parseTerm();
      left = polyAdd(left, op === "+" ? right : polyNeg(right));
    }
    return left;
  }

  private parseTerm(): Poly {
    let left = this.parseUnary();
    let op: string | null;
    while ((op = this.takeOp("*", "/")) !== null) {
      const right = this.parseUnary();
      if (op === "*") {
        left = polyMul(left, right);
      } else {
        const divisor = polyAsConst(right);
        if (divisor === null) {
          throw new UnsupportedFormError(
            "division by an expression containing variables is outside supported forms",
          );
        }
        if (ratIsZero(divisor)) throw new InvalidExpressionError("division by zero");
        left = polyMul(left, polyConst(ratDiv(rational(1n, 1n), divisor)));
      }
    }
    return left;
  }

  private parseUnary(): Poly {
    let negate = false;
    let op: string | null;
    while ((op = this.takeOp("+", "-")) !== null) {
      if (op === "-") negate = !negate;
    }
    const poly = this.parsePower();
    return negate ? polyNeg(poly) : poly;
  }

  private parsePower(): Poly {
    const base = this.parseAtom();
    if (this.takeOp("^") === null) return base;
    let negativeExp = false;
    const sign = this.takeOp("-", "+");
    if (sign === "-") negativeExp = true;
    const expToken = this.peek();
    if (expToken?.type !== "num" || expToken.value.includes(".")) {
      throw new UnsupportedFormError("only integer literal exponents are supported");
    }
    this.pos++;
    const exponent = Number(expToken.value);
    if (exponent > MAX_EXPONENT) {
      throw new UnsupportedFormError(`exponent larger than ${MAX_EXPONENT} is not supported`);
    }
    if (negativeExp) {
      const constant = polyAsConst(base);
      if (constant === null) {
        throw new UnsupportedFormError(
          "negative exponents on variable expressions are outside supported forms",
        );
      }
      if (ratIsZero(constant)) throw new InvalidExpressionError("zero to a negative power");
      let value = rational(1n, 1n);
      for (let k = 0; k < exponent; k++) value = ratMul(value, constant);
      return polyConst(ratDiv(rational(1n, 1n), value));
    }
    let result = polyConst(rational(1n, 1n));
    for (let k = 0; k < exponent; k++) result = polyMul(result, base);
    return result;
  }

  private parseAtom(): Poly {
    const token = this.peek();
    if (token?.type === "num") {
      this.pos++;
      return polyConst(ratFromNumberToken(token.value));
    }
    if (token?.type === "ident") {
      this.pos++;
      return polyVar(token.value.toLowerCase());
    }
    if (token?.type === "op" && token.value === "(") {
      this.pos++;
      const inner = this.parseExpr();
      if (this.takeOp(")") === null) {
        throw new UnsupportedFormError("missing closing parenthesis");
      }
      return inner;
    }
    throw new UnsupportedFormError("expected a number, name, or parenthesized expression");
  }
}

type SegmentParse =
  | { status: "parsed"; poly: Poly }
  | { status: "unsupported" | "invalid"; reason: string };

function parseSegment(text: string): SegmentParse {
  const trimmed = text.trim();
  if (!trimmed) return { status: "unsupported", reason: "empty segment" };
  try {
    return { status: "parsed", poly: new Parser(tokenize(trimmed)).parse() };
  } catch (error) {
    if (error instanceof InvalidExpressionError) {
      return { status: "invalid", reason: error.message };
    }
    if (error instanceof UnsupportedFormError) {
      return { status: "unsupported", reason: error.message };
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Statements (expressions and =-chains / linear equations)
// ---------------------------------------------------------------------------

interface AffineEquation {
  /** Normal form (first side − last side): coeffs·vars + constant = 0. */
  coeffs: Map<string, Rational>;
  constant: Rational;
}

type StatementForm =
  | { kind: "expression"; poly: Poly }
  | { kind: "equation"; equation: AffineEquation }
  | { kind: "none"; status: "unsupported" | "invalid" | "not-enough-evidence"; reason: string };

export interface SegmentAnalysis {
  text: string;
  status: "parsed" | "unsupported" | "invalid";
  reason?: string;
}

export interface StatementAnalysis {
  text: string;
  segments: SegmentAnalysis[];
  /** Verdicts for each adjacent pair of segments in an =-chain. */
  internalLinks: VerificationVerdict[];
  form: StatementForm;
}

function affineFromDiff(diff: Poly): AffineEquation | null {
  if (polyDegree(diff) > 1) return null;
  const coeffs = new Map<string, Rational>();
  let constant = rational(0n, 1n);
  for (const [key, coeff] of diff) {
    if (key === CONST_KEY) constant = coeff;
    else coeffs.set(key.split("^")[0], coeff);
  }
  return { coeffs, constant };
}

function compareExpressions(a: Poly, b: Poly): VerificationVerdict {
  const constA = polyAsConst(a);
  const constB = polyAsConst(b);
  if (constA !== null && constB !== null) {
    const equal = ratEquals(constA, constB);
    return {
      status: equal ? "equivalent" : "not-equivalent",
      method: "rational-arithmetic",
      leftValue: ratToString(constA),
      rightValue: ratToString(constB),
    };
  }
  if (polyEquals(a, b)) {
    return { status: "equivalent", method: "polynomial-normal-form" };
  }
  const varsA = polyVariables(a);
  const varsB = polyVariables(b);
  const sameVars = varsA.size === varsB.size && [...varsA].every((v) => varsB.has(v));
  if (sameVars) {
    return {
      status: "not-equivalent",
      method: "polynomial-normal-form",
      detail: "polynomial normal forms over the same variables differ",
    };
  }
  return {
    status: "not-enough-evidence",
    method: "polynomial-normal-form",
    detail:
      "expressions use different variables (a substitution or label step); cannot verify without variable bindings",
  };
}

export function analyzeStatement(normalizedText: string): StatementAnalysis {
  const rawSegments = normalizedText.split("=").map((s) => s.trim());
  const segments: SegmentAnalysis[] = [];
  const parses: SegmentParse[] = [];
  for (const segmentText of rawSegments) {
    const parse = parseSegment(segmentText);
    parses.push(parse);
    segments.push(
      parse.status === "parsed"
        ? { text: segmentText, status: "parsed" }
        : { text: segmentText, status: parse.status, reason: parse.reason },
    );
  }

  const internalLinks: VerificationVerdict[] = [];
  for (let i = 1; i < parses.length; i++) {
    const left = parses[i - 1];
    const right = parses[i];
    if (left.status === "parsed" && right.status === "parsed") {
      internalLinks.push(compareExpressions(left.poly, right.poly));
    } else {
      const bad = (left.status !== "parsed" ? left : right) as Exclude<
        SegmentParse,
        { status: "parsed" }
      >;
      internalLinks.push(
        bad.status === "invalid"
          ? { status: "invalid", detail: bad.reason }
          : { status: "not-enough-evidence", detail: bad.reason },
      );
    }
  }

  let form: StatementForm;
  if (rawSegments.length === 1) {
    const only = parses[0];
    form =
      only.status === "parsed"
        ? { kind: "expression", poly: only.poly }
        : { kind: "none", status: only.status, reason: only.reason };
  } else {
    const first = parses[0];
    const last = parses[parses.length - 1];
    if (first.status === "parsed" && last.status === "parsed") {
      const equation = affineFromDiff(polyAdd(first.poly, polyNeg(last.poly)));
      form = equation
        ? { kind: "equation", equation }
        : {
            kind: "none",
            status: "unsupported",
            reason: "nonlinear equations are outside supported forms",
          };
    } else {
      const bad = first.status !== "parsed" ? first : (last as Exclude<SegmentParse, { status: "parsed" }>);
      form = { kind: "none", status: bad.status, reason: bad.reason };
    }
  }

  return { text: normalizedText, segments, internalLinks, form };
}

function compareEquations(a: AffineEquation, b: AffineEquation): VerificationVerdict {
  const varsA = new Set([...a.coeffs.keys()].filter((v) => !ratIsZero(a.coeffs.get(v)!)));
  const varsB = new Set([...b.coeffs.keys()].filter((v) => !ratIsZero(b.coeffs.get(v)!)));
  const aZero = varsA.size === 0 && ratIsZero(a.constant);
  const bZero = varsB.size === 0 && ratIsZero(b.constant);
  if (aZero || bZero) {
    return aZero && bZero
      ? { status: "equivalent", method: "linear-equation-normal-form", detail: "both identities" }
      : {
          status: "not-enough-evidence",
          method: "linear-equation-normal-form",
          detail: "one side is a degenerate identity (0 = 0)",
        };
  }
  if (varsA.size !== varsB.size || ![...varsA].every((v) => varsB.has(v))) {
    return {
      status: "not-enough-evidence",
      method: "linear-equation-normal-form",
      detail: "equations relate different unknowns; cannot verify without bindings",
    };
  }
  // Proportionality of (coeffs, constant) vectors by a nonzero rational.
  let ratio: Rational | null = null;
  const entries: Array<[Rational, Rational]> = [
    ...[...varsA].map((v): [Rational, Rational] => [a.coeffs.get(v)!, b.coeffs.get(v)!]),
    [a.constant, b.constant],
  ];
  for (const [ca, cb] of entries) {
    if (ratIsZero(ca) !== ratIsZero(cb)) {
      return {
        status: "not-equivalent",
        method: "linear-equation-normal-form",
        detail: "linear normal forms are not proportional",
      };
    }
    if (ratIsZero(ca)) continue;
    const r = ratDiv(cb, ca);
    if (ratio === null) ratio = r;
    else if (!ratEquals(ratio, r)) {
      return {
        status: "not-equivalent",
        method: "linear-equation-normal-form",
        detail: "linear normal forms are not proportional",
      };
    }
  }
  return { status: "equivalent", method: "linear-equation-normal-form" };
}

/** For a solved-form equation (a·x + c = 0, single unknown), its root. */
function solvedFormRoot(eq: AffineEquation): Rational | null {
  const activeVars = [...eq.coeffs.entries()].filter(([, c]) => !ratIsZero(c));
  if (activeVars.length !== 1) return null;
  return ratNeg(ratDiv(eq.constant, activeVars[0][1]));
}

function compareForms(a: StatementForm, b: StatementForm): VerificationVerdict {
  if (a.kind === "none" || b.kind === "none") {
    const bad = a.kind === "none" ? a : (b as Extract<StatementForm, { kind: "none" }>);
    return bad.status === "invalid"
      ? { status: "invalid", detail: bad.reason }
      : { status: bad.status, detail: bad.reason };
  }
  if (a.kind === "expression" && b.kind === "expression") {
    return compareExpressions(a.poly, b.poly);
  }
  if (a.kind === "equation" && b.kind === "equation") {
    return compareEquations(a.equation, b.equation);
  }
  // equation → constant expression: derivable when the equation is in solved
  // form (single unknown) and the expression equals its root.
  const equation = a.kind === "equation" ? a.equation : (b as Extract<StatementForm, { kind: "equation" }>).equation;
  const expr = a.kind === "expression" ? a.poly : (b as Extract<StatementForm, { kind: "expression" }>).poly;
  const root = solvedFormRoot(equation);
  const value = polyAsConst(expr);
  if (root !== null && value !== null) {
    return {
      status: ratEquals(root, value) ? "equivalent" : "not-equivalent",
      method: "linear-equation-normal-form",
      leftValue: ratToString(root),
      rightValue: ratToString(value),
      detail: "solved-form root compared with constant expression",
    };
  }
  return {
    status: "unsupported",
    detail: "cannot relate an equation and a non-constant expression deterministically",
  };
}

// ---------------------------------------------------------------------------
// Public verification API
// ---------------------------------------------------------------------------

/** Equivalence of two expression/equation texts. Never guesses: outside the
 * supported forms the verdict is typed unsupported/not-enough-evidence. */
export function verifyEquivalence(leftRaw: string, rightRaw: string): VerificationVerdict {
  const left = normalizeMathText(leftRaw);
  const right = normalizeMathText(rightRaw);
  if (!left.normalizedText || !right.normalizedText) {
    return { status: "not-enough-evidence", detail: "one or both sides are empty" };
  }
  const a = analyzeStatement(left.normalizedText);
  const b = analyzeStatement(right.normalizedText);
  const verdict = compareForms(a.form, b.form);
  if (left.substitutions.length > 0 || right.substitutions.length > 0) {
    return { ...verdict, basedOnAssumedReading: true };
  }
  return verdict;
}

export interface StepVerificationEntry {
  index: number;
  source: "typedWork" | "finalAnswer";
  text: string;
  parse: "parsed" | "unsupported" | "invalid";
  parseReason?: string;
  /** Equivalence/derivability from the previous step (absent for index 0). */
  linkToPrevious?: VerificationVerdict;
  /** Verdicts for each `=` link inside this step, in order. */
  internalChain?: VerificationVerdict[];
  basedOnAssumedReading?: boolean;
}

export interface WorkVerification {
  verifier: typeof VERIFIER_IDENTITY;
  steps: StepVerificationEntry[];
  /** Index of the first step definitively NOT equivalent-or-derivable from
   * the previous (or internally false, e.g. "8*4 = 31"). Unknown stays
   * unknown: unsupported/not-enough-evidence links never count. */
  firstDivergenceIndex: number | null;
  unitConsistency: VerificationVerdict;
  units: { work: string[]; answer: string[] };
  substitutions: NormalizationSubstitution[];
}

export function checkUnitConsistency(
  workUnits: string[],
  answerUnits: string[],
): VerificationVerdict {
  const all = [...new Set([...workUnits, ...answerUnits])];
  if (all.length === 0) {
    return {
      status: "not-enough-evidence",
      method: "unit-label-comparison",
      detail: "no units detected",
    };
  }
  if (all.length === 1) {
    return {
      status: "equivalent",
      method: "unit-label-comparison",
      detail: `consistent unit ${all[0]}`,
    };
  }
  // Area work legitimately mixes a length unit in the working with its
  // squared unit on the result (8 cm * 4 cm = 32 cm^2).
  const bases = new Set(all.map((u) => u.replace("^2", "")));
  if (bases.size === 1) {
    return {
      status: "equivalent",
      method: "unit-label-comparison",
      detail: `consistent base unit ${[...bases][0]} (length and area forms)`,
    };
  }
  return {
    status: "not-equivalent",
    method: "unit-label-comparison",
    detail: `mixed units: ${all.join(", ")}`,
  };
}

export function verifyLines(lines: string[]): WorkVerification {
  const steps: StepVerificationEntry[] = [];
  const substitutions: NormalizationSubstitution[] = [];
  const workUnits: string[] = [];
  const answerUnits: string[] = [];
  const forms: Array<{ form: StatementForm; assumed: boolean }> = [];

  const pending: Array<{ raw: string; source: "typedWork" | "finalAnswer" }> = lines.map(
    (raw) => ({ raw, source: "typedWork" as const }),
  );

  for (const { raw, source } of pending) {
    const normalized = normalizeMathText(raw);
    substitutions.push(...normalized.substitutions);
    (source === "typedWork" ? workUnits : answerUnits).push(...normalized.units);
    const analysis = analyzeStatement(normalized.normalizedText);
    const assumed = normalized.substitutions.length > 0;
    const badSegment = analysis.segments.find((s) => s.status !== "parsed");
    const entry: StepVerificationEntry = {
      index: steps.length,
      source,
      text: normalized.normalizedText,
      parse:
        analysis.form.kind !== "none"
          ? "parsed"
          : analysis.form.status === "invalid"
            ? "invalid"
            : "unsupported",
      parseReason: analysis.form.kind === "none" ? analysis.form.reason : badSegment?.reason,
    };
    if (analysis.internalLinks.length > 0) {
      entry.internalChain = assumed
        ? analysis.internalLinks.map((v) => ({ ...v, basedOnAssumedReading: true }))
        : analysis.internalLinks;
    }
    if (assumed) entry.basedOnAssumedReading = true;

    const previous = forms[forms.length - 1];
    if (previous) {
      const link = compareForms(previous.form, analysis.form);
      entry.linkToPrevious =
        assumed || previous.assumed ? { ...link, basedOnAssumedReading: true } : link;
    }
    steps.push(entry);
    forms.push({ form: analysis.form, assumed });
  }

  let firstDivergenceIndex: number | null = null;
  for (const entry of steps) {
    const internallyFalse =
      entry.parse === "invalid" ||
      entry.internalChain?.some((v) => v.status === "not-equivalent" || v.status === "invalid");
    const divergesFromPrevious =
      entry.linkToPrevious !== undefined &&
      (entry.linkToPrevious.status === "not-equivalent" ||
        entry.linkToPrevious.status === "invalid");
    if (internallyFalse || divergesFromPrevious) {
      firstDivergenceIndex = entry.index;
      break;
    }
  }

  return {
    verifier: VERIFIER_IDENTITY,
    steps,
    firstDivergenceIndex,
    unitConsistency: checkUnitConsistency(workUnits, answerUnits),
    units: { work: workUnits, answer: answerUnits },
    substitutions,
  };
}

export function verifyWork(input: {
  typedWork?: string;
  finalAnswer?: string | number;
}): WorkVerification {
  const lines = (input.typedWork ?? "")
    .split(/[\n;]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const hasFinalAnswer = input.finalAnswer !== undefined && input.finalAnswer !== null;
  const result = verifyLines(
    hasFinalAnswer ? [...lines, String(input.finalAnswer)] : lines,
  );
  if (!hasFinalAnswer) return result;

  const workUnits = lines.flatMap((line) => normalizeMathText(line).units);
  const answerUnits = normalizeMathText(String(input.finalAnswer)).units;
  const lastIndex = result.steps.length - 1;
  return {
    ...result,
    steps: result.steps.map((step, index) =>
      index === lastIndex ? { ...step, source: "finalAnswer" } : step,
    ),
    unitConsistency: checkUnitConsistency(workUnits, answerUnits),
    units: { work: workUnits, answer: answerUnits },
  };
}
