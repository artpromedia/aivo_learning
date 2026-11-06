/**
 * A tiny, safe arithmetic-equation reader for word-problem relationships.
 *
 * Grammar: numbers (12, 2.5), + - × x * ÷ / ( ), one "=", and one unknown
 * (? □ _ or a single letter in operand position; "x" between operands is
 * multiplication). No evaluation of anything else — never `eval`.
 *
 * The relationship check is structural, not "did the number come out":
 * an equation is solved for its unknown, rewritten fully numeric, then
 * canonicalised (commutative operands sorted, sides ordered) and compared
 * with the educator-authored accepted forms. "12 − 5 = ?" and
 * "12 − 5 = 7" are the same relationship; "5 + 2 = 7" reaches the same
 * number by a relationship the rubric does not accept.
 */

import {
  foldNumeralInput,
  isNonEnglishNumeralContext,
  parseLocaleNumeral,
  type NumeralLocaleContext,
} from "@aivo/i18n-contract/numerals";

export type Expr =
  | { kind: "num"; value: number }
  | { kind: "unk" }
  | { kind: "bin"; op: "+" | "-" | "*" | "/"; left: Expr; right: Expr };

export interface Equation {
  left: Expr;
  right: Expr;
}

export class EquationSyntaxError extends Error {}

const UNKNOWN_SYMBOLS = new Set(["?", "□", "_", "▢", "◻"]);

type Tok = { t: "num"; v: number } | { t: "op"; v: "+" | "-" | "*" | "/" } | { t: "lp" } | { t: "rp" } | { t: "eq" } | { t: "unk" } | { t: "x" };

/** K-T3: one run of digits and separators, read in the answer locale. */
const LOCALE_NUMBER_RUN = /^[0-9](?:[0-9.,٫٬]*[0-9])?/;

function tokenize(src: string, locale?: NumeralLocaleContext): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  // A non-English answer locale (K-T3): native digits are folded and each
  // number is read by the shared normaliser ("2,5" in de). An unreadable
  // number is a syntax error — the rubric records `uncertain`, never wrong.
  const localized = isNonEnglishNumeralContext(locale);
  const s = (localized ? foldNumeralInput(src, locale!) : src).trim();
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (localized) {
      const run = LOCALE_NUMBER_RUN.exec(s.slice(i));
      if (run) {
        const read = parseLocaleNumeral(run[0], locale!);
        if (read.status !== "valid") throw new EquationSyntaxError(`unreadable number "${run[0]}"`);
        out.push({ t: "num", v: read.value });
        i += run[0].length;
        continue;
      }
    }
    const num = /^\d+(?:\.\d+)?/.exec(s.slice(i));
    if (num) {
      out.push({ t: "num", v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    if (c === "+") out.push({ t: "op", v: "+" });
    else if (c === "-" || c === "−" || c === "–") out.push({ t: "op", v: "-" });
    else if (c === "*" || c === "×" || c === "·") out.push({ t: "op", v: "*" });
    else if (c === "/" || c === "÷") out.push({ t: "op", v: "/" });
    else if (c === "(") out.push({ t: "lp" });
    else if (c === ")") out.push({ t: "rp" });
    else if (c === "=") out.push({ t: "eq" });
    else if (c === "x" || c === "X") out.push({ t: "x" });
    else if (UNKNOWN_SYMBOLS.has(c) || /^[a-wyzA-WYZ]$/.test(c)) out.push({ t: "unk" });
    else throw new EquationSyntaxError(`unexpected "${c}"`);
    i++;
  }
  return out;
}

class Parser {
  private pos = 0;
  constructor(private readonly toks: Tok[]) {}

  parseEquation(): Equation {
    const left = this.expr();
    if (this.peek()?.t !== "eq") throw new EquationSyntaxError("missing =");
    this.pos++;
    const right = this.expr();
    if (this.pos !== this.toks.length) throw new EquationSyntaxError("trailing input");
    return { left, right };
  }

  private peek(): Tok | undefined {
    return this.toks[this.pos];
  }

  private expr(): Expr {
    let node = this.term();
    for (;;) {
      const t = this.peek();
      if (t?.t === "op" && (t.v === "+" || t.v === "-")) {
        this.pos++;
        node = { kind: "bin", op: t.v, left: node, right: this.term() };
      } else return node;
    }
  }

  private term(): Expr {
    let node = this.factor();
    for (;;) {
      const t = this.peek();
      if ((t?.t === "op" && (t.v === "*" || t.v === "/")) || t?.t === "x") {
        this.pos++;
        const op = t.t === "x" ? "*" : (t.v as "*" | "/");
        node = { kind: "bin", op, left: node, right: this.factor() };
      } else return node;
    }
  }

  private factor(): Expr {
    const t = this.peek();
    if (!t) throw new EquationSyntaxError("unexpected end");
    this.pos++;
    if (t.t === "num") return { kind: "num", value: t.v };
    if (t.t === "unk" || t.t === "x") return { kind: "unk" };
    if (t.t === "lp") {
      const inner = this.expr();
      if (this.peek()?.t !== "rp") throw new EquationSyntaxError("missing )");
      this.pos++;
      return inner;
    }
    throw new EquationSyntaxError("expected a number");
  }
}

/**
 * Parse one equation. `locale` (K-T3) reads the LEARNER's numbers in the
 * answer locale; authored keys are never passed one (K-T1 never translates
 * math, so accepted forms stay canonical ASCII).
 */
export function parseEquation(src: string, locale?: NumeralLocaleContext): Equation {
  if (src.length > 80) throw new EquationSyntaxError("too long");
  return new Parser(tokenize(src, locale)).parseEquation();
}

function countUnknowns(e: Expr): number {
  if (e.kind === "unk") return 1;
  if (e.kind === "num") return 0;
  return countUnknowns(e.left) + countUnknowns(e.right);
}

export function evaluate(e: Expr): number {
  if (e.kind === "num") return e.value;
  if (e.kind === "unk") throw new EquationSyntaxError("unknown in evaluated expression");
  const l = evaluate(e.left);
  const r = evaluate(e.right);
  switch (e.op) {
    case "+":
      return l + r;
    case "-":
      return l - r;
    case "*":
      return l * r;
    case "/":
      if (r === 0) throw new EquationSyntaxError("division by zero");
      return l / r;
  }
}

/** Solve `e = target` for the single unknown inside `e`. */
function solveFor(e: Expr, target: number): number {
  if (e.kind === "unk") return target;
  if (e.kind === "num") throw new EquationSyntaxError("no unknown");
  const inLeft = countUnknowns(e.left) === 1;
  const known = evaluate(inLeft ? e.right : e.left);
  switch (e.op) {
    case "+":
      return solveFor(inLeft ? e.left : e.right, target - known);
    case "-":
      return inLeft ? solveFor(e.left, target + known) : solveFor(e.right, known - target);
    case "*":
      if (known === 0) throw new EquationSyntaxError("unsolvable");
      return solveFor(inLeft ? e.left : e.right, target / known);
    case "/":
      if (inLeft) return solveFor(e.left, target * known);
      if (target === 0) throw new EquationSyntaxError("unsolvable");
      return solveFor(e.right, known / target);
  }
}

function substitute(e: Expr, value: number): Expr {
  if (e.kind === "unk") return { kind: "num", value };
  if (e.kind === "num") return e;
  return { ...e, left: substitute(e.left, value), right: substitute(e.right, value) };
}

const EPS = 1e-9;
const close = (a: number, b: number) => Math.abs(a - b) < EPS * Math.max(1, Math.abs(a), Math.abs(b));

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(6)));
}

function canonicalExpr(e: Expr): string {
  if (e.kind === "num") return fmt(e.value);
  if (e.kind === "unk") return "?";
  if (e.op === "+" || e.op === "*") {
    const flat: string[] = [];
    const collect = (x: Expr) => {
      if (x.kind === "bin" && x.op === e.op) {
        collect(x.left);
        collect(x.right);
      } else flat.push(canonicalExpr(x));
    };
    collect(e);
    return `(${flat.sort().join(e.op)})`;
  }
  return `(${canonicalExpr(e.left)}${e.op}${canonicalExpr(e.right)})`;
}

export interface NumericRelationship {
  /** Canonical, fully numeric relationship (sides sorted). */
  canonical: string;
  /** Value the learner's unknown takes, when one was written. */
  unknownValue: number | null;
  /** The learner's equation held arithmetically as written (after solving). */
  arithmeticHeld: boolean;
}

/**
 * Read a learner (or key) equation into its canonical numeric relationship.
 *   - one unknown → solved, substituted;
 *   - no unknown and true → as written;
 *   - no unknown and false (an arithmetic slip, "12 − 5 = 8") → the side
 *     that is a bare number is treated as the learner's result and the
 *     relationship is read from the other side, with arithmeticHeld false.
 */
export function readRelationship(src: string, locale?: NumeralLocaleContext): NumericRelationship {
  const eq = parseEquation(src, locale);
  const unknowns = countUnknowns(eq.left) + countUnknowns(eq.right);
  if (unknowns > 1) throw new EquationSyntaxError("more than one unknown");
  let numeric: Equation;
  let unknownValue: number | null = null;
  let arithmeticHeld = true;
  if (unknowns === 1) {
    const unkLeft = countUnknowns(eq.left) === 1;
    unknownValue = solveFor(unkLeft ? eq.left : eq.right, evaluate(unkLeft ? eq.right : eq.left));
    numeric = { left: substitute(eq.left, unknownValue), right: substitute(eq.right, unknownValue) };
  } else if (close(evaluate(eq.left), evaluate(eq.right))) {
    numeric = eq;
  } else {
    arithmeticHeld = false;
    if (eq.right.kind === "num") numeric = { left: eq.left, right: { kind: "num", value: evaluate(eq.left) } };
    else if (eq.left.kind === "num") numeric = { left: { kind: "num", value: evaluate(eq.right) }, right: eq.right };
    else throw new EquationSyntaxError("false equation with no bare result side");
  }
  const sides = [canonicalExpr(numeric.left), canonicalExpr(numeric.right)].sort();
  return { canonical: `${sides[0]}=${sides[1]}`, unknownValue, arithmeticHeld };
}

/** Canonical multiset of a list of step equations; null if any fails to parse. */
export function canonicalForm(equations: readonly string[], locale?: NumeralLocaleContext): string[] | null {
  try {
    return equations.map((e) => readRelationship(e, locale).canonical).sort();
  } catch {
    return null;
  }
}

export function sameForm(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}
