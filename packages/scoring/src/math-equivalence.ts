export interface TypedMathOptions {
  requireSimplified?: boolean;
  variables?: readonly string[];
  allowExpressions?: boolean;
}

export type TypedMathVerdict =
  | { status: "equivalent" }
  | { status: "not_equivalent" }
  | { status: "not_simplified" }
  | { status: "unreadable" };

type Token = { t: "num"; v: number } | { t: "var"; v: string } | { t: "op"; v: string };

export function normalizeTypedMath(raw: string, variables: readonly string[] = []): string {
  let text = raw
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–‐]/g, "-");
  if (!variables.some((v) => v.toLowerCase() === "x")) {
    text = text.replace(/(\d+(?:\.\d+)?)\s*[xX]\s*(?=\d)/g, "$1*");
  }
  return text;
}

function tokenize(src: string, variables: readonly string[]): Token[] | null {
  const out: Token[] = [];
  const text = normalizeTypedMath(src, variables).replace(/\s+/g, "");
  const normalizedVariables = variables.map((v) => v.toLowerCase());
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    const num = /^\d+(?:\.\d+)?|^\.\d+/.exec(text.slice(i));
    if (num) {
      out.push({ t: "num", v: Number(num[0]) });
      i += num[0].length;
      if (text[i] === "%") {
        out.push({ t: "op", v: "/" }, { t: "num", v: 100 });
        i += 1;
      }
      continue;
    }
    if (/[a-z]/i.test(c)) {
      if (!normalizedVariables.includes(c.toLowerCase())) return null;
      out.push({ t: "var", v: c.toLowerCase() });
      i += 1;
      continue;
    }
    if ("+-*/^()".includes(c)) {
      out.push({ t: "op", v: c });
      i += 1;
      continue;
    }
    return null;
  }
  const withImplicit: Token[] = [];
  for (const tok of out) {
    const prev = withImplicit[withImplicit.length - 1];
    const prevEndsValue = prev && (prev.t === "num" || prev.t === "var" || (prev.t === "op" && prev.v === ")"));
    const startsValue = tok.t === "num" || tok.t === "var" || (tok.t === "op" && tok.v === "(");
    if (prevEndsValue && startsValue && !(prev!.t === "num" && tok.t === "num")) {
      withImplicit.push({ t: "op", v: "*" });
    }
    withImplicit.push(tok);
  }
  return withImplicit;
}

function evaluate(tokens: Token[], scope: Readonly<Record<string, number>>): number | null {
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;
  function primary(): number | null {
    const tok = peek();
    if (!tok) return null;
    if (tok.t === "num") return (pos++, tok.v);
    if (tok.t === "var") return (pos++, scope[tok.v] ?? null);
    if (isOp("(")) {
      pos++;
      const v = sum();
      if (!isOp(")")) return null;
      pos++;
      return v;
    }
    if (isOp("-")) return (pos++, ((v) => (v === null ? null : -v))(power()));
    if (isOp("+")) return (pos++, power());
    return null;
  }
  function power(): number | null {
    const base = primary();
    if (base === null) return null;
    if (isOp("^")) {
      pos++;
      const exp = power();
      return exp === null ? null : base ** exp;
    }
    return base;
  }
  function product(): number | null {
    let v = power();
    while (v !== null && (isOp("*") || isOp("/"))) {
      const op = tokens[pos++]!.v;
      const r = power();
      if (r === null) return null;
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }
  function sum(): number | null {
    let v = product();
    while (v !== null && (isOp("+") || isOp("-"))) {
      const op = tokens[pos++]!.v;
      const r = product();
      if (r === null) return null;
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  const value = sum();
  return value !== null && pos === tokens.length && Number.isFinite(value) ? value : null;
}

const readMixed = (text: string) =>
  text.trim().replace(/^([+-]?)(\d+)\s+(\d+)\/(\d+)$/, (_m, s, w, n, d) => `${s}(${w}+${n}/${d})`);

const SAMPLE_POINTS = [-2.5, -1, 0.5, 1.75, 3, 7.25];

export function valuesOf(expr: string, variables: readonly string[]): number[] | null {
  const tokens = tokenize(readMixed(normalizeTypedMath(expr, variables)), variables);
  if (!tokens || tokens.length === 0) return null;
  const used = [...new Set(tokens.filter((t) => t.t === "var").map((t) => t.v as string))];
  const points = used.length ? SAMPLE_POINTS : [0];
  const normalizedVariables = variables.map((v) => v.toLowerCase());
  const out: number[] = [];
  for (const p of points) {
    const scope = Object.fromEntries(normalizedVariables.map((v, i) => [v, p + i * 0.37]));
    const v = evaluate(tokens, scope);
    if (v === null) return null;
    out.push(v);
  }
  return out;
}

export const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
export const sameValues = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => close(v, b[i]!));

export const fraction = (s: string) => /^\s*(-?\d+)\s*\/\s*(\d+)\s*$/.exec(s);
export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

function isNumericAnswerForm(response: string, normalized: string): boolean {
  if (response.includes("÷")) return false;
  return /^(?:[+-]?(?:\d+(?:\.\d+)?|\.\d+)|[+-]?\d+\s*\/\s*\d+|[+-]?\d+\s+\d+\s*\/\s*\d+|[+-]?(?:\d+(?:\.\d+)?|\.\d+)%)$/.test(normalized);
}

export function isUnsimplifiedFraction(raw: string): boolean {
  const fractionParts = fraction(normalizeTypedMath(raw));
  return Boolean(
    fractionParts &&
      gcd(Number(fractionParts[1]), Number(fractionParts[2])) > 1,
  );
}

export function compareTypedMath(
  response: unknown,
  accepted: string | number | readonly (string | number)[],
  opts: TypedMathOptions = {},
): TypedMathVerdict {
  if (typeof response !== "string") return { status: "unreadable" };
  const answer = normalizeTypedMath(response, opts.variables);
  if (!answer) return { status: "unreadable" };
  const variables = opts.variables ?? [];
  const got = valuesOf(answer, variables);
  if (!got) return { status: "unreadable" };
  if (
    variables.length === 0 &&
    opts.allowExpressions !== true &&
    !isNumericAnswerForm(response, answer)
  ) {
    return { status: "not_equivalent" };
  }

  const answers = Array.isArray(accepted) ? accepted : [accepted];
  const expected = answers
    .map((value) => valuesOf(String(value), variables))
    .filter((value): value is number[] => value !== null);
  if (expected.length === 0) return { status: "unreadable" };
  if (!expected.some((value) => sameValues(value, got))) return { status: "not_equivalent" };
  if (opts.requireSimplified && isUnsimplifiedFraction(answer)) {
    return { status: "not_simplified" };
  }
  return { status: "equivalent" };
}
