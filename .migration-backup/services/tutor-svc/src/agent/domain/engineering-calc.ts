/**
 * All-Tutors Agentic Program — run_engineering_calc (tutor: forge,
 * STEM/engineering).
 *
 * A REAL bounded calculator with SI unit tracking: tokenizer +
 * shunting-yard over + - * / ^ ( ), numeric literals, and variables bound
 * from the call. Dimensions are vectors over [m, kg, s]; * / ^ do unit
 * algebra on them, while + and - REFUSE non-identical dimensions naming
 * both sides — a unit mismatch is exactly the mistake forge is teaching
 * learners to catch, so it must surface as an error, never be coerced.
 *
 * Honesty posture:
 *   - every guard (token cap, exponent bound, division by zero, unknown
 *     variable/unit, malformed syntax) resolves to { error }, never a
 *     throw and never a guessed value;
 *   - the result always carries the note that this is symbolic arithmetic,
 *     not a physical test — the model must not present a computed number
 *     as experimental evidence;
 *   - the executor reads NOTHING from ctx: the same expression yields the
 *     same result for every learner, by construction.
 *
 * Boundedness: expression <= 400 chars and <= 100 tokens, <= 12 variables,
 * <= 6 echoed assumptions (200 chars each), ^ exponents restricted to
 * integer literals in [-4, 4] so dimension exponents and magnitudes cannot
 * be driven to extremes; a non-finite result is refused, not returned.
 */
import type { DomainToolContext } from "../tools.js";

const clip = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

/** Dimension exponents over the SI base triple [m, kg, s]. */
type Dim = readonly [number, number, number];

const DIMLESS: Dim = [0, 0, 0];
const dimKey = (d: Dim): string => d.join(",");
const dimMul = (a: Dim, b: Dim): Dim => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dimDiv = (a: Dim, b: Dim): Dim => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dimPow = (a: Dim, e: number): Dim => [a[0] * e, a[1] * e, a[2] * e];

/** Scaled units (cm, mm, km, g) convert to base SI at binding time, so all
 *  arithmetic — and every returned value — is in base SI. */
const UNIT_TABLE: Record<string, { dim: Dim; scale: number }> = {
  m: { dim: [1, 0, 0], scale: 1 },
  cm: { dim: [1, 0, 0], scale: 0.01 },
  mm: { dim: [1, 0, 0], scale: 0.001 },
  km: { dim: [1, 0, 0], scale: 1_000 },
  s: { dim: [0, 0, 1], scale: 1 },
  kg: { dim: [0, 1, 0], scale: 1 },
  g: { dim: [0, 1, 0], scale: 0.001 },
  N: { dim: [1, 1, -2], scale: 1 },
  J: { dim: [2, 1, -2], scale: 1 },
  W: { dim: [2, 1, -3], scale: 1 },
  Pa: { dim: [-1, 1, -2], scale: 1 },
  "m/s": { dim: [1, 0, -1], scale: 1 },
  "m/s^2": { dim: [1, 0, -2], scale: 1 },
};

const UNIT_NAMES = Object.keys(UNIT_TABLE).join(", ");

/** Derived symbols rendered when the result's dimension matches EXACTLY. */
const DERIVED_SYMBOL: Record<string, string> = {
  "1,1,-2": "N",
  "2,1,-2": "J",
  "2,1,-3": "W",
  "-1,1,-2": "Pa",
};

const MAX_EXPRESSION_CHARS = 400;
const MAX_TOKENS = 100;
const MAX_VARIABLES = 12;
const MAX_ASSUMPTIONS = 6;
const MAX_NAME_CHARS = 16;
const MAX_EXPONENT = 4;

const CALC_NOTE = "bounded symbolic calculation — not a physical test or simulation";

export const RUN_ENGINEERING_CALC_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Deterministic bounded calculator with SI unit tracking for engineering work: evaluates one " +
    "arithmetic expression (+ - * / ^ and parentheses) over numeric literals and bound variables, " +
    "propagating dimensions over m/kg/s so e.g. kg times m/s^2 renders as N. Limits: expression " +
    "max 400 chars / 100 tokens, ^ exponents must be integer literals in [-4, 4], max 12 variables. " +
    "Refuses honestly on unit mismatch in + or -, division by zero, and unknown variables or units. " +
    "Symbolic arithmetic only — never a physical test or simulation.",
  parameters: {
    type: "object",
    properties: {
      expression: {
        type: "string",
        maxLength: MAX_EXPRESSION_CHARS,
        description:
          "Expression over + - * / ^ ( ) with numeric literals and bound variable names. " +
          "No functions, no strings. Max 400 chars / 100 tokens.",
      },
      variables: {
        type: "array",
        maxItems: MAX_VARIABLES,
        description: "Bindings for every name used in the expression (max 12).",
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "Letters only, max 16 chars." },
            value: { type: "number" },
            unit: {
              type: "string",
              enum: Object.keys(UNIT_TABLE),
              description: "SI unit; cm/mm/km/g are converted to base SI on binding.",
            },
          },
          required: ["name", "value"],
          additionalProperties: false,
        },
      },
      assumptions: {
        type: "array",
        maxItems: MAX_ASSUMPTIONS,
        items: { type: "string" },
        description:
          "Modelling assumptions to echo back beside the result (max 6, each clipped to 200 chars).",
      },
    },
    required: ["expression"],
    additionalProperties: false,
  },
};

/** Internal refusal channel: thrown inside the pipeline, ALWAYS caught by
 *  the executor and converted to { error } — it never escapes a turn. */
class CalcRefusal extends Error {}
function refuse(reason: string): never {
  throw new CalcRefusal(reason);
}

type Token =
  | { kind: "num"; value: number }
  | { kind: "name"; name: string }
  | { kind: "op"; op: "+" | "-" | "*" | "/" | "^" | "neg" }
  | { kind: "lparen" }
  | { kind: "rparen" };

const NUMBER_RE = /^(?:\d+(?:\.\d+)?|\.\d+)/;
const NAME_RE = /^[a-zA-Z]+/;
const OPERATOR_CHARS = new Set(["+", "-", "*", "/", "^"]);

function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expression.length) {
    const ch = expression[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    const rest = expression.slice(i);
    const num = NUMBER_RE.exec(rest);
    if (num) {
      tokens.push({ kind: "num", value: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const name = NAME_RE.exec(rest);
    if (name) {
      if (name[0].length > MAX_NAME_CHARS) {
        refuse(`name "${clip(name[0], 24)}" too long (max ${MAX_NAME_CHARS} letters)`);
      }
      tokens.push({ kind: "name", name: name[0] });
      i += name[0].length;
      continue;
    }
    if (OPERATOR_CHARS.has(ch)) {
      tokens.push({ kind: "op", op: ch as "+" | "-" | "*" | "/" | "^" });
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "rparen" });
      i += 1;
      continue;
    }
    refuse(
      `unsupported character "${clip(ch, 4)}" — only numbers, variable names, + - * / ^ and parentheses`,
    );
  }
  return tokens;
}

const describeToken = (t: Token): string =>
  t.kind === "num"
    ? String(t.value)
    : t.kind === "name"
      ? clip(t.name, 20)
      : t.kind === "lparen"
        ? "("
        : t.kind === "rparen"
          ? ")"
          : t.op;

/** There is deliberately no implicit multiplication and no call syntax:
 *  "sin(x)" or "2x" must refuse, not silently parse as something else. */
function refuseAdjacentOperands(tokens: Token[]): void {
  for (let i = 0; i + 1 < tokens.length; i += 1) {
    const a = tokens[i];
    const b = tokens[i + 1];
    const aEndsOperand = a.kind === "num" || a.kind === "name" || a.kind === "rparen";
    const bStartsOperand = b.kind === "num" || b.kind === "name" || b.kind === "lparen";
    if (aEndsOperand && bStartsOperand) {
      if (a.kind === "name" && b.kind === "lparen") {
        refuse(`function calls are not supported (saw "${clip(a.name, 20)}(")`);
      }
      refuse(`missing operator between "${describeToken(a)}" and "${describeToken(b)}"`);
    }
  }
}

/** "^ - 3" folds to "^ (-3)" so a negative exponent stays a single
 *  literal; a '-' right after '^' is always in unary position, so the
 *  rewrite cannot change the meaning of any valid expression. */
function foldNegativeExponents(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    const minus = tokens[i + 1];
    const num = tokens[i + 2];
    if (
      t.kind === "op" &&
      t.op === "^" &&
      minus?.kind === "op" &&
      minus.op === "-" &&
      num?.kind === "num"
    ) {
      out.push(t, { kind: "num", value: -num.value });
      i += 2;
      continue;
    }
    out.push(t);
  }
  return out;
}

function markUnaryMinus(tokens: Token[]): void {
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.kind !== "op" || t.op !== "-") continue;
    const prev = tokens[i - 1];
    if (!prev || prev.kind === "op" || prev.kind === "lparen") {
      tokens[i] = { kind: "op", op: "neg" };
    }
  }
}

const PRECEDENCE: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, neg: 3, "^": 4 };
const RIGHT_ASSOC = new Set(["^", "neg"]);

function toRpn(tokens: Token[]): Token[] {
  const output: Token[] = [];
  const stack: Token[] = [];
  for (const t of tokens) {
    switch (t.kind) {
      case "num":
      case "name":
        output.push(t);
        break;
      case "op": {
        // A prefix operator's operand is entirely to its right — push it
        // without popping so "2^-x" still parses (and then refuses on the
        // non-literal exponent, not on a bogus stack shape).
        if (t.op === "neg") {
          stack.push(t);
          break;
        }
        while (stack.length > 0) {
          const top = stack[stack.length - 1];
          if (top.kind !== "op") break;
          const pTop = PRECEDENCE[top.op];
          const pNew = PRECEDENCE[t.op];
          if (pTop > pNew || (pTop === pNew && !RIGHT_ASSOC.has(t.op))) {
            output.push(stack.pop() as Token);
          } else {
            break;
          }
        }
        stack.push(t);
        break;
      }
      case "lparen":
        stack.push(t);
        break;
      case "rparen": {
        let matched = false;
        while (stack.length > 0) {
          const top = stack.pop() as Token;
          if (top.kind === "lparen") {
            matched = true;
            break;
          }
          output.push(top);
        }
        if (!matched) refuse("unbalanced parentheses: ')' without a matching '('");
        break;
      }
    }
  }
  while (stack.length > 0) {
    const top = stack.pop() as Token;
    if (top.kind === "lparen") refuse("unbalanced parentheses: '(' without a matching ')'");
    output.push(top);
  }
  return output;
}

/** Canonical base rendering, numerator ordered kg, m, s: force is
 *  "kg*m/s^2", pressure "kg/(m*s^2)", inverse area "1/m^2". */
function renderBaseDim(dim: Dim): string | null {
  if (dim[0] === 0 && dim[1] === 0 && dim[2] === 0) return null;
  const ordered = [
    { sym: "kg", exp: dim[1] },
    { sym: "m", exp: dim[0] },
    { sym: "s", exp: dim[2] },
  ];
  const numerator = ordered
    .filter((t) => t.exp > 0)
    .map((t) => (t.exp === 1 ? t.sym : `${t.sym}^${t.exp}`));
  const denominator = ordered
    .filter((t) => t.exp < 0)
    .map((t) => (t.exp === -1 ? t.sym : `${t.sym}^${-t.exp}`));
  const num = numerator.length > 0 ? numerator.join("*") : "1";
  if (denominator.length === 0) return num;
  const den = denominator.length > 1 ? `(${denominator.join("*")})` : denominator[0];
  return `${num}/${den}`;
}

const renderUnit = (dim: Dim): string | null => DERIVED_SYMBOL[dimKey(dim)] ?? renderBaseDim(dim);
const dimName = (dim: Dim): string => renderBaseDim(dim) ?? "dimensionless";

interface Binding {
  value: number;
  dim: Dim;
}

function bindVariables(raw: unknown): Map<string, Binding> {
  const bound = new Map<string, Binding>();
  if (raw === undefined) return bound;
  if (!Array.isArray(raw)) refuse("variables must be an array of { name, value, unit? }");
  if (raw.length > MAX_VARIABLES) {
    refuse(`too many variables: ${raw.length} (max ${MAX_VARIABLES})`);
  }
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      refuse("each variable must be an object { name, value, unit? }");
    }
    const { name, value, unit } = entry as Record<string, unknown>;
    if (typeof name !== "string" || !/^[a-zA-Z]{1,16}$/.test(name)) {
      refuse(
        `invalid variable name "${clip(name, 24)}" — letters only, max ${MAX_NAME_CHARS} chars`,
      );
    }
    if (bound.has(name)) refuse(`duplicate variable "${name}"`);
    if (typeof value !== "number" || !Number.isFinite(value)) {
      refuse(`variable "${name}" needs a finite numeric value`);
    }
    if (unit === undefined) {
      bound.set(name, { value, dim: DIMLESS });
      continue;
    }
    const spec = typeof unit === "string" ? UNIT_TABLE[unit] : undefined;
    if (!spec) refuse(`unknown unit "${clip(unit, 24)}" — supported: ${UNIT_NAMES}`);
    bound.set(name, { value: value * spec.scale, dim: spec.dim });
  }
  return bound;
}

function echoAssumptions(raw: unknown): string[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) refuse("assumptions must be an array of strings");
  if (raw.length > MAX_ASSUMPTIONS) {
    refuse(`too many assumptions: ${raw.length} (max ${MAX_ASSUMPTIONS})`);
  }
  return raw.map((a) => {
    if (typeof a !== "string") refuse("assumptions must be an array of strings");
    return a.slice(0, 200);
  });
}

/** `lit` marks a bare numeric literal (negation of one included): the only
 *  thing ^ accepts as an exponent, which is what keeps dimension exponents
 *  and magnitudes bounded. */
interface Quantity {
  value: number;
  dim: Dim;
  lit: boolean;
}

function evaluateRpn(rpn: Token[], bindings: Map<string, Binding>): Quantity {
  const stack: Quantity[] = [];
  for (const t of rpn) {
    if (t.kind === "num") {
      stack.push({ value: t.value, dim: DIMLESS, lit: true });
      continue;
    }
    if (t.kind === "name") {
      const bound = bindings.get(t.name);
      if (!bound) {
        refuse(`unknown variable "${clip(t.name, 20)}" — bind it in the variables argument`);
      }
      stack.push({ value: bound.value, dim: bound.dim, lit: false });
      continue;
    }
    if (t.kind !== "op") refuse("malformed expression");
    if (t.op === "neg") {
      const a = stack.pop();
      if (!a) refuse("malformed expression");
      stack.push({ value: -a.value, dim: a.dim, lit: a.lit });
      continue;
    }
    const b = stack.pop();
    const a = stack.pop();
    if (!a || !b) refuse("malformed expression");
    switch (t.op) {
      case "+":
      case "-": {
        if (dimKey(a.dim) !== dimKey(b.dim)) {
          refuse(
            `unit mismatch: cannot apply '${t.op}' to "${dimName(a.dim)}" and "${dimName(
              b.dim,
            )}" — '+' and '-' need identical dimensions`,
          );
        }
        stack.push({
          value: t.op === "+" ? a.value + b.value : a.value - b.value,
          dim: a.dim,
          lit: false,
        });
        break;
      }
      case "*":
        stack.push({ value: a.value * b.value, dim: dimMul(a.dim, b.dim), lit: false });
        break;
      case "/":
        if (b.value === 0) refuse("division by zero");
        stack.push({ value: a.value / b.value, dim: dimDiv(a.dim, b.dim), lit: false });
        break;
      case "^": {
        if (!b.lit || !Number.isInteger(b.value) || Math.abs(b.value) > MAX_EXPONENT) {
          refuse(
            `the exponent of ^ must be an integer literal between -${MAX_EXPONENT} and ${MAX_EXPONENT}`,
          );
        }
        if (a.value === 0 && b.value < 0) {
          refuse("division by zero (0 raised to a negative exponent)");
        }
        stack.push({ value: a.value ** b.value, dim: dimPow(a.dim, b.value), lit: false });
        break;
      }
    }
  }
  if (stack.length !== 1) refuse("malformed expression");
  return stack[0];
}

export function runEngineeringCalc(
  args: Record<string, unknown>,
  _ctx: DomainToolContext,
): Record<string, unknown> {
  try {
    const expression = args.expression;
    if (typeof expression !== "string" || expression.trim() === "") {
      refuse("expression is required: a non-empty arithmetic string");
    }
    if (expression.length > MAX_EXPRESSION_CHARS) {
      refuse(`expression too long: ${expression.length} chars (max ${MAX_EXPRESSION_CHARS})`);
    }
    const bindings = bindVariables(args.variables);
    const assumptions = echoAssumptions(args.assumptions);

    const tokens = tokenize(expression);
    if (tokens.length > MAX_TOKENS) {
      refuse(`expression too long: ${tokens.length} tokens (max ${MAX_TOKENS})`);
    }
    refuseAdjacentOperands(tokens);
    const folded = foldNegativeExponents(tokens);
    markUnaryMinus(folded);
    const result = evaluateRpn(toRpn(folded), bindings);
    if (!Number.isFinite(result.value)) {
      refuse("calculation produced a non-finite value — check magnitudes and exponents");
    }
    return {
      value: Number(result.value.toPrecision(6)),
      unit: renderUnit(result.dim),
      dimension: renderBaseDim(result.dim),
      assumptions,
      note: CALC_NOTE,
    };
  } catch (err) {
    if (err instanceof CalcRefusal) return { error: err.message };
    // Anything unexpected still resolves to { error } — a calculator bug
    // must never kill the turn.
    return {
      error: `calculation failed: ${clip(err instanceof Error ? err.message : err, 160)}`,
    };
  }
}
