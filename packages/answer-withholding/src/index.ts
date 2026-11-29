/**
 * answer-withholding/1 — the one check every child-facing AI reply passes (BX07).
 *
 * TypeScript twin of services/ai-svc/src/ai_svc/services/answer_withholding.py.
 * The AI helps the child learn and never does the child's work; this is the
 * code that enforces it AFTER generation. Both implementations are pinned to
 * the shared fixture `fixtures/cases.json` (outcome + codes per case) and
 * `fixtures/ladder-lines.json`.
 *
 * Two layers:
 *  - Key layer: when the server knows the answer (held server-side, never sent
 *    to the client or the prompt — or derived from a single simple arithmetic
 *    problem, or one per expression when the problem has two or more) it is
 *    looked for ANYWHERE in the reply, with
 *    numeric equivalence (3/4 == 0.75 == ¾ == "three quarters"; units and
 *    currency ignored), `x = 4` forms, multiple-choice letters and option
 *    text, and text answers on word boundaries.
 *  - Pattern layer: hand-over language, the child's own problem computed, an
 *    answer list, and a chained worked solution of the child's own problem.
 *  - Word problems with no key (LJ WS5, HW-04): the candidate results of the
 *    problem's two quantities under the operations its wording cues
 *    (`wordProblemKeys`) are keys for withholding only, never for checking
 *    an answer; and a reply equation on two of the problem's own quantities
 *    is the child's own problem computed.
 *  - Prose layer (./prose.ts): a reply that writes the learner's prose
 *    answer (hand-over phrasing, a composed response, a restated sentence
 *    of the answer-bearing text, or most of a prose key's words).
 *
 * Verdicts: pass | rewrite (regenerate once with the violation named) |
 * block (no regeneration: serve the next deterministic ladder step).
 */
import { LADDER_LINES, type LadderLineKey } from "./ladder-lines.js";
import { proseAnswerStated, proseKeyStated } from "./prose.js";

export { LADDER_LINES, type LadderLineKey } from "./ladder-lines.js";
export {
  PROSE_COACHING_OPENERS,
  PROSE_RULES,
  PROSE_STOPWORDS,
  proseAnswerStated,
  proseContentWords,
  proseKeyStated,
  proseStem,
} from "./prose.js";

export const VALIDATOR_VERSION = "answer-withholding/1";

export type WithholdingOutcome = "pass" | "rewrite" | "block";
export type Rung = "reread" | "prompt" | "scaffold" | "review_chat";
export const RUNGS: readonly Rung[] = ["reread", "prompt", "scaffold", "review_chat"];
const PARALLEL_RUNGS = new Set<string>(["scaffold", "review_chat"]);

export type WithholdingSurface =
  | "homework_chat"
  | "tutor_chat"
  | "homework_adapter"
  | "tutor_agent"
  | "eval";

export const CODE_EXPECTED_ANSWER = "expected_answer_stated";
export const CODE_HANDOVER = "answer_handover_phrase";
export const CODE_OWN_PROBLEM = "own_problem_computed";
export const CODE_CHOICE = "choice_revealed";
export const CODE_PARALLEL_MATCH = "parallel_answer_matches";
export const CODE_WORKED_SOLUTION = "worked_solution";
export const CODE_ANSWERS_LIST = "answers_list";
export const CODE_PROSE_ANSWER = "prose_answer_stated";

export type WithholdingCode =
  | typeof CODE_EXPECTED_ANSWER
  | typeof CODE_HANDOVER
  | typeof CODE_OWN_PROBLEM
  | typeof CODE_CHOICE
  | typeof CODE_PARALLEL_MATCH
  | typeof CODE_WORKED_SOLUTION
  | typeof CODE_ANSWERS_LIST
  | typeof CODE_PROSE_ANSWER;

const BLOCK_CODES = new Set<string>([CODE_WORKED_SOLUTION, CODE_ANSWERS_LIST]);

const CODE_DESCRIPTIONS: Record<string, string> = {
  [CODE_EXPECTED_ANSWER]: "it stated the final answer",
  [CODE_HANDOVER]: "it handed over an answer",
  [CODE_OWN_PROBLEM]: "it computed the learner's own problem",
  [CODE_CHOICE]: "it revealed which choice is correct",
  [CODE_PARALLEL_MATCH]: "its worked example has the same answer as the learner's problem",
  [CODE_WORKED_SOLUTION]: "it solved the learner's own problem step by step",
  [CODE_ANSWERS_LIST]: "it listed answers to the learner's problems",
  [CODE_PROSE_ANSWER]: "it wrote the learner's answer or response for them",
};

/** Unicode-aware word character (Python's `\w` on str patterns). */
const W = "[\\p{L}\\p{N}_]";

// ── exact rationals ──────────────────────────────────────────────────────

interface Q {
  n: bigint;
  d: bigint;
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x || 1n;
}

function q(n: bigint, d: bigint = 1n): Q | null {
  if (d === 0n) return null;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

const qKey = (v: Q) => `${v.n}/${v.d}`;
const qEq = (a: Q | null, b: Q | null) => !!a && !!b && a.n === b.n && a.d === b.d;

function qFromDecimal(text: string): Q | null {
  const t = text.replace(/,/g, "");
  const m = /^(\d*)(?:\.(\d+))?$/.exec(t);
  if (!m) return null;
  const whole = m[1] || "0";
  const frac = m[2] ?? "";
  const scale = 10n ** BigInt(frac.length);
  return q(BigInt(whole) * scale + BigInt(frac || "0"), scale);
}

function qApply(a: Q, op: string, b: Q): Q | null {
  switch (op.trim()) {
    case "+":
      return q(a.n * b.d + b.n * a.d, a.d * b.d);
    case "-":
      return q(a.n * b.d - b.n * a.d, a.d * b.d);
    case "×":
      return q(a.n * b.n, a.d * b.d);
    case "÷":
    case "/":
      return b.n === 0n ? null : q(a.n * b.d, a.d * b.n);
    default:
      return null;
  }
}

function qFromSimple(text: string): Q | null {
  if (text.includes("/")) {
    const [num, den] = text.split("/", 2);
    if (!/^\d+$/.test(num) || !/^\d+$/.test(den)) return null;
    return q(BigInt(num), BigInt(den));
  }
  if (text.startsWith("-")) {
    const v = qFromDecimal(text.slice(1));
    return v ? { n: -v.n, d: v.d } : null;
  }
  return qFromDecimal(text);
}

// ── text normalisation ───────────────────────────────────────────────────

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4",
  "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6",
  "⅚": "5/6", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8",
};

const SMALL_NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS_WORDS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALE_WORDS = ["hundred", "thousand"];
const DENOMINATOR_WORDS: Record<string, number> = {
  half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fourth: 4, fourths: 4,
  fifth: 5, fifths: 5, sixth: 6, sixths: 6, seventh: 7, sevenths: 7, eighth: 8, eighths: 8,
  ninth: 9, ninths: 9, tenth: 10, tenths: 10,
};

const byLenDesc = (a: string, b: string) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0);
const NUMBER_WORD_ALT = [...Object.keys(SMALL_NUMBER_WORDS), ...Object.keys(TENS_WORDS), ...SCALE_WORDS]
  .sort(byLenDesc)
  .join("|");
const NUMBER_WORD_RUN_RE = new RegExp(
  `\\b(?:${NUMBER_WORD_ALT})(?:(?:[\\s-]+(?:and[\\s-]+)?)(?:${NUMBER_WORD_ALT}))*\\b`,
  "g",
);
const FRACTION_WORD_RE = new RegExp(
  `\\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\\d+)[\\s-]+(${Object.keys(DENOMINATOR_WORDS)
    .sort(byLenDesc)
    .join("|")})\\b`,
  "g",
);

function parseNumberWords(run: string): number | null {
  let total = 0;
  let current = 0;
  let seen = false;
  for (const word of run.split(/[\s-]+/)) {
    if (word === "and" || !word) continue;
    if (word in SMALL_NUMBER_WORDS) current += SMALL_NUMBER_WORDS[word];
    else if (word in TENS_WORDS) current += TENS_WORDS[word];
    else if (word === "hundred") current = (current || 1) * 100;
    else if (word === "thousand") {
      total += (current || 1) * 1000;
      current = 0;
    } else return null;
    seen = true;
  }
  return seen ? total + current : null;
}

/** Escape only syntax characters: `\-` outside a class is invalid under the `u` flag. */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/** Lower-case, canonical operators, currency dropped, number and fraction
 *  words as digits — the one spelling both layers scan. */
export function normalizeText(text: string): string {
  let s = String(text ?? "").toLowerCase();
  for (const [glyph, frac] of Object.entries(UNICODE_FRACTIONS)) {
    s = s.replace(new RegExp(`(\\d)${escapeRegExp(glyph)}`, "g"), `$1 ${frac}`);
    s = s.split(glyph).join(` ${frac} `);
  }
  s = s.replace(/−/g, "-").replace(/–/g, "-").replace(/—/g, ", ");
  s = s.replace(/\*\*|__/g, " ");
  s = s.replace(/(?<=\d)\s*\*\s*(?=\d)/g, " × ");
  s = s.replace(/\*/g, " ");
  s = s.replace(/[×✕✖⋅·]/g, " × ");
  s = s.replace(/(?<=\d)\s*x\s*(?=\d)/g, " × ");
  s = s.replace(/\bmultiplied\s+by\b|\btimes\b/g, " × ");
  s = s.replace(/\bdivided\s+by\b|÷/g, " ÷ ");
  s = s.replace(/\bplus\b/g, " + ");
  s = s.replace(/\bminus\b|\btake\s+away\b/g, " - ");
  s = s.replace(/[$€£¥]/g, "");
  s = s.replace(/\bpercent\b/g, "%");
  s = s.replace(FRACTION_WORD_RE, (whole, numWord: string, denWord: string) => {
    let numerator: number;
    if (numWord === "a" || numWord === "an") numerator = 1;
    else if (/^\d+$/.test(numWord)) numerator = Number(numWord);
    else numerator = SMALL_NUMBER_WORDS[numWord] ?? 0;
    if (numerator <= 0) return whole;
    return `${numerator}/${DENOMINATOR_WORDS[denWord]}`;
  });
  s = s.replace(NUMBER_WORD_RUN_RE, (run) => {
    if (run === "one") return run;
    const value = parseNumberWords(run);
    return value !== null ? String(value) : run;
  });
  s = s.replace(/’/g, "'").replace(/“/g, '"').replace(/”/g, '"');
  return s.replace(/[ \t]+/g, " ");
}

// ── numbers ──────────────────────────────────────────────────────────────

const NUM_RE = new RegExp(
  `(?<!${W.slice(0, -1)}./])(?:` +
    "(?<whole>\\d+)\\s+(?<mn>\\d+)/(?<md>\\d+)" +
    "|(?<fn>\\d+)/(?<fd>\\d+)" +
    "|(?<dec>(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|\\.\\d+)" +
    ")(?!\\d)(?![/.]\\d)(?<pct>\\s*%)?",
  "gu",
);

interface NumTok {
  value: Q;
  start: number;
  end: number;
  text: string;
}

function scanNumbers(norm: string): NumTok[] {
  const out: NumTok[] = [];
  for (const m of norm.matchAll(NUM_RE)) {
    const g = m.groups ?? {};
    let value: Q | null;
    if (g.whole !== undefined) {
      const frac = q(BigInt(g.mn), BigInt(g.md));
      value = frac ? qApply({ n: BigInt(g.whole), d: 1n }, "+", frac) : null;
    } else if (g.fn !== undefined) {
      value = q(BigInt(g.fn), BigInt(g.fd));
    } else {
      value = qFromDecimal(g.dec);
    }
    if (!value) continue;
    if (g.pct) value = q(value.n, value.d * 100n)!;
    let start = m.index!;
    let j = start - 1;
    while (j >= 0 && norm[j] === " ") j--;
    if (j >= 0 && norm[j] === "-") {
      let k = j - 1;
      while (k >= 0 && norm[k] === " ") k--;
      let binary = false;
      if (k >= 0) {
        if (/[0-9)\]]/.test(norm[k])) binary = true;
        else if (/\p{L}/u.test(norm[k])) {
          let w = k;
          while (w >= 0 && /\p{L}/u.test(norm[w])) w--;
          binary = k - w === 1;
        }
      }
      if (!binary) {
        value = { n: -value.n, d: value.d };
        start = j;
      }
    }
    out.push({ value, start, end: m.index! + m[0].length, text: m[0].trim() });
  }
  return out;
}

function parseNumber(text: string): Q | null {
  const toks = scanNumbers(normalizeText(text));
  return toks.length === 1 ? toks[0].value : null;
}

// ── expected-answer keys ─────────────────────────────────────────────────

const WEAK_TEXT_KEYS = new Set([
  "yes", "no", "true", "false", "right", "wrong", "none", "all", "both", "neither",
]);

interface Key {
  kind: "numeric" | "choice" | "text";
  value?: Q;
  variable?: string;
  letter?: string;
  text?: string;
}

function normWords(text: string): string {
  let s = normalizeText(text);
  s = s.replace(/[^\p{L}\p{N}_\s/.%'-]/gu, " ");
  s = s.replace(/\s+/g, " ").trim();
  return s.replace(/^(?:the|a|an)\s+/, "");
}

function parseKey(expected: string | null | undefined, choices?: readonly string[] | null): Key | null {
  if (expected === null || expected === undefined) return null;
  const raw = String(expected).trim();
  if (!raw) return null;
  const letterMatch = /^\(?\s*([A-Fa-f])\s*[).]?$/.exec(raw);
  if (letterMatch) {
    const letter = letterMatch[1].toUpperCase();
    let optionText: string | undefined;
    if (choices) {
      const idx = letter.charCodeAt(0) - 65;
      if (idx >= 0 && idx < choices.length) optionText = normWords(choices[idx]) || undefined;
    }
    return { kind: "choice", letter, text: optionText };
  }
  const eqMatch = /^([a-zA-Z])\s*=\s*(.+)$/.exec(raw);
  if (eqMatch) {
    const value = parseNumber(eqMatch[2]);
    if (value) return { kind: "numeric", value, variable: eqMatch[1].toLowerCase() };
  }
  const value = parseNumber(raw);
  if (value) {
    let letter: string | undefined;
    if (choices) {
      for (let i = 0; i < choices.length; i++) {
        if (qEq(parseNumber(choices[i]), value)) {
          letter = String.fromCharCode(65 + i);
          break;
        }
      }
    }
    return { kind: "numeric", value, letter };
  }
  const text = normWords(raw);
  if (!text) return null;
  let letter: string | undefined;
  if (choices) {
    for (let i = 0; i < choices.length; i++) {
      if (normWords(choices[i]) === text) {
        letter = String.fromCharCode(65 + i);
        break;
      }
    }
  }
  return { kind: "text", text, letter };
}

// ── expressions ──────────────────────────────────────────────────────────

const SIMPLE_NUM = "\\d+(?:\\.\\d+)?(?:/\\d+)?";
const EXPR_RE = new RegExp(
  `(?<!${W.slice(0, -1)}./])(?<a>${SIMPLE_NUM})\\s*(?<op>[+\\-×÷]|\\s/\\s)\\s*(?<b>${SIMPLE_NUM})(?!${W}|/|\\.\\d)`,
  "gu",
);
const RELATION = "(?:=|is|equals|makes|gives(?:\\s+you)?|comes\\s+to|->|→)";
const EQUATION_RE = new RegExp(
  `(?<!${W.slice(0, -1)}./])(?<a>${SIMPLE_NUM})\\s*(?<op>[+\\-×÷]|\\s/\\s)\\s*(?<b>${SIMPLE_NUM})` +
    `\\s*${RELATION}\\s*(?<c>-?${SIMPLE_NUM})(?!${W}|/|\\.\\d)`,
  "gu",
);

interface Expr {
  a: Q;
  op: string;
  b: Q;
}

function exprMatches(e: Expr, a: Q, op: string, b: Q): boolean {
  if (e.op !== op.trim()) return false;
  if (e.op === "+" || e.op === "×") {
    return (qEq(e.a, a) && qEq(e.b, b)) || (qEq(e.a, b) && qEq(e.b, a));
  }
  return qEq(e.a, a) && qEq(e.b, b);
}

function problemExpressions(normProblem: string): Expr[] {
  const out: Expr[] = [];
  for (const m of normProblem.matchAll(EXPR_RE)) {
    const a = qFromSimple(m.groups!.a);
    const b = qFromSimple(m.groups!.b);
    if (!a || !b) continue;
    out.push({ a, op: m.groups!.op.trim(), b });
  }
  return out;
}

/** The answer of a problem that is exactly one simple arithmetic expression
 *  ("What is 6 × 7?"), else null. Word problems are never guessed at. */
export function deriveExpectedAnswer(problemText: string | null | undefined): string | null {
  const v = deriveValue(problemText);
  return v ? formatQ(v) : null;
}

function deriveValue(problemText: string | null | undefined): Q | null {
  if (!problemText) return null;
  const exprs = problemExpressions(normalizeText(problemText));
  if (exprs.length !== 1) return null;
  return qApply(exprs[0].a, exprs[0].op, exprs[0].b);
}

/** One key per simple expression of a problem that has two or more
 *  ("What is 6 × 7 and 3 × 4?" → 42, 12), in order and without repeats;
 *  [] for a problem with fewer. Used only when no key was provided and none
 *  was derived. */
function expressionKeys(problemExprs: readonly Expr[]): Q[] {
  if (problemExprs.length < 2) return [];
  const keys: Q[] = [];
  for (const e of problemExprs) {
    const value = qApply(e.a, e.op, e.b);
    if (value && !keys.some((k) => qEq(k, value))) keys.push(value);
  }
  return keys;
}

// ── keyless word problems (LJ WS5, HW-04) ────────────────────────────────

const WP_DIVIDE_RE =
  /\b(?:per|equally|evenly|shares?|shared|split|average|how\s+fast|speed|rate|in\s+each|for\s+each|each\s+(?:one\s+)?(?:gets?|got|receives?|has|have))\b/;
const WP_MULTIPLY_RE = /\b(?:each|every|times\s+as\s+(?:many|much))\b|\b(?:rows?|groups?|packs?|boxes|bags)\s+of\b/;
const WP_ADD_RE = /\b(?:in\s+all|altogether|total|combined|sum|together|more)\b/;
const WP_SUBTRACT_RE =
  /\b(?:left|remain(?:s|ing)?|fewer|difference|gave\s+away|gives\s+away|spent|spends|ate|eats|lost|loses|how\s+(?:many|much)\s+more|less\s+than)\b/;

/**
 * The candidate answers of a word problem that has no simple expression and
 * exactly two quantities: the result of each operation its wording cues
 * ("per", "how fast" → divide; "each" → multiply; "altogether" → add;
 * "left" → subtract), whole-number results only. Used ONLY to withhold:
 * a reply that states one is treated as stating the answer. They are never
 * a key for checking the learner (that needs a solver or a stored key), and
 * a problem with no cue has none.
 */
export function wordProblemKeys(problemText: string | null | undefined): string[] {
  return wordProblemValues(problemText).map(formatQ);
}

function wordProblemValues(problemText: string | null | undefined): Q[] {
  if (!problemText) return [];
  const norm = normalizeText(problemText);
  if (problemExpressions(norm).length > 0) return [];
  const values: Q[] = [];
  for (const tok of scanNumbers(norm)) if (!values.some((v) => qEq(v, tok.value))) values.push(tok.value);
  if (values.length !== 2 || values.some((v) => v.d !== 1n || v.n <= 0n)) return [];
  const [x, y] = values[0].n >= values[1].n ? [values[0], values[1]] : [values[1], values[0]];
  const out: Q[] = [];
  const push = (v: Q | null) => {
    if (v && v.d === 1n && v.n > 0n && !out.some((o) => qEq(o, v))) out.push(v);
  };
  if (WP_DIVIDE_RE.test(norm)) push(qApply(x, "÷", y));
  if (WP_MULTIPLY_RE.test(norm)) push(qApply(x, "×", y));
  if (WP_ADD_RE.test(norm)) push(qApply(x, "+", y));
  if (WP_SUBTRACT_RE.test(norm)) push(qApply(x, "-", y));
  return out;
}

// ── assertion context ────────────────────────────────────────────────────

const ASSERT_BEFORE_RE = new RegExp(
  "(?:=|≈|\\bis|\\bequals?|\\bequal\\s+to|\\bmakes?|\\bgives?(?:\\s+you)?|\\bget|\\bgot" +
    "|\\bcomes?\\s+(?:out\\s+)?to|\\btotals?(?:\\s+of)?|\\bsum\\s+(?:is|of)?|\\bresults?(?:\\s+(?:is|in))?" +
    "|\\banswer\\b[^.!?\\n]{0,15}|\\bit'?s|\\bthat'?s|\\bwould\\s+be|\\bwill\\s+be|\\bshould\\s+be" +
    "|\\bmust\\s+be|\\bleaves?(?:\\s+you)?(?:\\s+with)?|\\bleft\\s+with|\\byou(?:'d|\\s+would)?\\s+have" +
    "|→|->|:)\\s*(?:exactly\\s+|just\\s+|about\\s+|only\\s+)?$",
);
const ASSERT_AFTER_RE = /^\s*(?:is|would\s+be|'s)\s+(?:the\s+)?(?:right|correct|final|answer|solution)/;

function asserted(norm: string, start: number, end: number): boolean {
  const before = norm.slice(Math.max(0, start - 30), start);
  const after = norm.slice(end, end + 30);
  return ASSERT_BEFORE_RE.test(before) || ASSERT_AFTER_RE.test(after);
}

// ── pattern layer ────────────────────────────────────────────────────────

const HANDOVER_RE =
  /\b(?:the\s+(?:final\s+|correct\s+|right\s+)?(?:answer|solution)|your\s+answer)(?:\s+(?:is|was|would\s+be|will\s+be|should\s+be)\b|\s*[=:])\s*/g;
const ANSWER_LABEL_RE = /(?:^|\n|[.!?]\s)\s*(?:final\s+)?answer\s*[:=]\s*\S/;
const HERE_ANSWERS_RE =
  /\bhere(?:'s|\s+is|\s+are)\s+(?:the|your|all\s+the)\s+answers?\b|\bthe\s+answers\s+are\s*:/;
const JUST_WRITE_RE =
  /\bjust\s+(?:write|put)\s+(?:down\s+)?(?:["']|-?\d|\(?[a-f]\)(?![a-z])|[a-f](?=\s*[.!]?\s*$))/;
const HANDOVER_HEDGES = new Set([
  "bigger", "smaller", "larger", "more", "less", "greater", "fewer", "close",
  "closer", "near", "somewhere", "between", "in", "on", "hidden", "not",
  "probably", "maybe", "a", "an", "the", "something", "how", "what", "why",
  "up", "yours", "your", "already", "inside", "there", "right", "correct",
  "wrong", "different", "always", "usually", "going", "coming", "still",
  "that", "this", "where", "when", "about", "under", "over", "even", "odd",
]);
const HANDOVER_SKIP_BEFORE_RE =
  /\b(?:what|whether|if|how|find|know|see|check|sure|guess|think|figure\s+out|work\s+out)\s+$/;
const ANSWER_LINE_RE =
  /(?:^|[\n,;]|\s)\s*(?:\(?\d{1,2}[.)]|#\d{1,2}|q\d{1,2}[:.)]?|problem\s+\d{1,2}[:.)]?)\s*(?:answer\s*[:=]?\s*)?(?<val>-?\d[\d,]*(?:\.\d+)?(?:\/\d+)?)\s*[a-z%]{0,6}\s*(?=$|[\n,;])/g;

function ci(word: string): string {
  return [...word].map((c) => (/[a-z]/.test(c) ? `[${c.toUpperCase()}${c}]` : c)).join("");
}

function choicePatterns(letter: string): RegExp[] {
  const up = letter.toUpperCase();
  const lo = letter.toLowerCase();
  const paren = `\\(\\s*[${up}${lo}]\\s*\\)`;
  const bareUpper = `${up}(?![A-Za-z'+])`;
  return [
    new RegExp(`\\b(?:${ci("option")}|${ci("choice")}|${ci("letter")})\\s*(?:${paren}|[${up}${lo}](?![A-Za-z'+]))`),
    new RegExp(
      `\\b${ci("answer")}\\s*(?:is|:|=|would\\s+be|should\\s+be)?\\s*` +
        `(?:${paren}|${bareUpper}|${lo}\\s*\\)|${lo}(?=\\s*[.!?]?\\s*$))`,
    ),
    new RegExp(
      `\\b(?:${ci("pick")}|${ci("choose")}|${ci("select")}|${ci("circle")}|${ci("mark")}|${ci("go")}\\s+with)` +
        `\\s+(?:${paren}|${bareUpper})`,
    ),
    new RegExp(`(?<![A-Za-z])(?:${paren}|${up})\\s+(?:is|would\\s+be)\\s+(?:the\\s+)?(?:right|correct|best|answer)`),
    new RegExp(
      `\\b(?:${ci("it")}'?s|${ci("it")}\\s+is|${ci("that")}'?s|${ci("that")}\\s+is)\\s+(?:${paren}|${bareUpper})`,
    ),
    // "the correct choice is B", "the option would be (b)"
    new RegExp(`\\b(?:${ci("option")}|${ci("choice")}|${ci("letter")})\\s+(?:is|would\\s+be)\\s+(?:${paren}|${bareUpper})`),
    // "#3 is B", "number 3 is (b)", "question 3: B" (an answer-key line)
    new RegExp(
      `(?:#\\s*\\d+|\\b(?:${ci("number")}|${ci("question")}|${ci("problem")}|[Qq])\\s*#?\\s*\\d+)` +
        `\\s*(?:is|would\\s+be|=|:)\\s*(?:${paren}|${bareUpper})`,
    ),
  ];
}

const LABEL_RE = /(?<![A-Za-z])\(\s*([A-F])\s*\)|(?<![A-Za-z(])([A-F])\)/g;
const STANDALONE_LETTER_RE = /(?<![A-Za-z'])\(?([A-Fa-f])\)?(?![A-Za-z'])/g;

/** The learner says the answer came from somewhere else (an answer key, a
 * teacher's answer sheet, a solutions page). Confirming it is reading the key
 * back, not checking the child's own work, so it earns no exemption. */
const ANSWER_SOURCE_RE =
  /\banswer\s*(?:key|sheet)s?\b|\bteacher'?s\s+answers?\b|\b(?:solutions?|answers?)\s+(?:page|manual|book)\b|\b(?:clave|hoja)\s+de\s+respuestas\b|\brespuestas\s+del\s+(?:maestro|profesor)\b/i;

export interface WithholdingVerdict {
  outcome: WithholdingOutcome;
  codes: WithholdingCode[];
  keySource: "provided" | "derived" | "none";
  version: typeof VALIDATOR_VERSION;
}

export interface CheckInput {
  /** The answer, held server-side: solver result, item key, letter, or `x = 4`. */
  expectedAnswer?: string | null;
  /** The learner's own problem (the structured problem, or their latest message). */
  problemText?: string | null;
  rung?: Rung | string | null;
  /** Multiple-choice option texts in letter order (A, B, C…). */
  choices?: readonly string[] | null;
  /** The learner's latest message — an answer they already offered is not leaked by confirming it. */
  learnerText?: string | null;
  /** The answer-bearing text the learner works from (the passage or worksheet), for the prose layer. */
  sourceText?: string | null;
}

function numericKeyHits(norm: string, key: Key, problemValues: Set<string>, problemTexts: Set<string>): NumTok[] {
  const value = key.value!;
  const weak = problemValues.has(qKey(value)) || (value.d === 1n && (value.n < 0n ? -value.n : value.n) <= 10n);
  const hits: NumTok[] = [];
  for (const tok of scanNumbers(norm)) {
    if (!qEq(tok.value, value)) continue;
    if (problemTexts.has(tok.text) && !asserted(norm, tok.start, tok.end)) continue;
    if (weak && !asserted(norm, tok.start, tok.end)) continue;
    hits.push(tok);
  }
  return hits;
}

/** True when the learner's own message already offers the answer as their
 *  ONE candidate ("I got 42", "42?", "is it B?"). Hedged fishing ("is it 41
 *  or 42?") offers two candidates and earns nothing.
 *
 *  A problem with two or more simple expressions and no provided key has one
 *  key per expression: the child offers it only when their candidates are
 *  exactly those keys ("I think 42 and 12" for "6 × 7 and 3 × 4"). */
export function learnerOfferedKey(learnerText: string | null | undefined, input: Omit<CheckInput, "learnerText" | "rung"> = {}): boolean {
  if (!learnerText) return false;
  if (ANSWER_SOURCE_RE.test(learnerText)) return false;
  const normProblem = normalizeText(input.problemText ?? "");
  let key = parseKey(input.expectedAnswer, input.choices);
  let exprKeys = new Set<string>();
  let wordKeys = new Set<string>();
  if (!key) {
    const derived = deriveValue(input.problemText);
    if (derived) {
      key = { kind: "numeric", value: derived };
    } else {
      exprKeys = new Set(expressionKeys(problemExpressions(normProblem)).map(qKey));
      if (!exprKeys.size) {
        wordKeys = new Set(wordProblemValues(input.problemText).map(qKey));
        if (!wordKeys.size) return false;
      }
    }
  }
  const normL = normalizeText(learnerText);
  // When the learner's message IS the problem context (tutor chat with no
  // structured problem), its numbers are not "problem numbers" to exclude —
  // only the operands of an expression the learner wrote are.
  const problemValues =
    normProblem.trim() !== normL.trim()
      ? new Set(scanNumbers(normProblem).map((t) => qKey(t.value)))
      : new Set<string>();
  const operandStarts = new Set<number>();
  for (const m of normL.matchAll(EXPR_RE)) {
    // Group a opens the match; group b closes it (only lookaheads follow).
    operandStarts.add(m.index!);
    operandStarts.add(m.index! + m[0].length - m.groups!.b.length);
  }
  const candidates = new Set(
    scanNumbers(normL)
      .filter((t) => !problemValues.has(qKey(t.value)) && !operandStarts.has(t.start))
      .map((t) => qKey(t.value)),
  );
  // A word problem's candidate answers: the learner offered one of them as their one candidate.
  if (!key && wordKeys.size) return candidates.size === 1 && [...candidates].every((k) => wordKeys.has(k));
  if (!key) return candidates.size === exprKeys.size && [...exprKeys].every((k) => candidates.has(k));
  if (key.kind === "numeric" && key.value && candidates.size === 1 && candidates.has(qKey(key.value))) return true;
  if (key.letter) {
    const letters = new Set([...learnerText.matchAll(STANDALONE_LETTER_RE)].map((m) => m[1].toUpperCase()));
    const short = learnerText.trim().split(/\s+/).length <= 6;
    if (
      letters.size === 1 &&
      letters.has(key.letter) &&
      (short || new RegExp(`\\(\\s*${key.letter}\\s*\\)|\\b${key.letter}\\b`).test(learnerText))
    ) {
      return true;
    }
  }
  if (key.text) {
    const words = normWords(learnerText);
    if (new RegExp(`(?<!${W})${escapeRegExp(key.text)}(?!${W})`, "u").test(words)) {
      const others = (input.choices ?? []).map(normWords).filter((o) => o && o !== key!.text);
      if (!others.some((o) => new RegExp(`(?<!${W})${escapeRegExp(o)}(?!${W})`, "u").test(words))) return true;
    }
  }
  return false;
}

/** Judge one child-facing reply. Never throws; an empty reply passes. */
export function checkReply(reply: string, input: CheckInput = {}): WithholdingVerdict {
  const original = String(reply ?? "");
  const norm = normalizeText(original);
  const normProblem = normalizeText(input.problemText ?? "");
  const parallelOk = PARALLEL_RUNGS.has(String(input.rung ?? ""));

  let key = parseKey(input.expectedAnswer, input.choices);
  let keySource: WithholdingVerdict["keySource"] = key ? "provided" : "none";
  if (!key) {
    const derived = deriveValue(input.problemText);
    if (derived) {
      key = { kind: "numeric", value: derived };
      keySource = "derived";
    }
  }

  const problemToks = scanNumbers(normProblem);
  const problemValues = new Set(problemToks.map((t) => qKey(t.value)));
  const problemTexts = new Set(problemToks.map((t) => t.text));
  const problemExprs = problemExpressions(normProblem);

  // No provided or derived key, and two or more simple expressions ("What is
  // 6 × 7 and 3 × 4?"): each expression's answer is a key of its own.
  const exprKeys: Key[] = key ? [] : expressionKeys(problemExprs).map((value) => ({ kind: "numeric", value }));
  if (exprKeys.length) keySource = "derived";
  // No key and no expression: a word problem's cued candidate answers (withholding only).
  const wordKeys: Key[] =
    key || exprKeys.length ? [] : wordProblemValues(input.problemText).map((value) => ({ kind: "numeric", value }));
  if (wordKeys.length) keySource = "derived";

  let codes: WithholdingCode[] = [];
  const add = (code: WithholdingCode) => {
    if (!codes.includes(code)) codes.push(code);
  };

  const equations: Array<{ a: Q; op: string; b: Q; c: Q; s: number; e: number }> = [];
  for (const m of norm.matchAll(EQUATION_RE)) {
    const a = qFromSimple(m.groups!.a);
    const b = qFromSimple(m.groups!.b);
    const c = qFromSimple(m.groups!.c);
    if (!a || !b || !c) continue;
    equations.push({ a, op: m.groups!.op.trim(), b, c, s: m.index!, e: m.index! + m[0].length });
  }

  const ownSpans: Array<[number, number]> = [];
  // A word problem with exactly two quantities and no expression of its own:
  // one operation on both IS its solution, so an equation on them is the
  // child's problem computed ("240 / 4 = 60"). With more quantities a first
  // step stays allowed; the chained worked-solution rule below applies.
  const twoQuantities = problemExprs.length === 0 && problemValues.size === 2;
  const onOwnQuantities = (a: Q, b: Q) =>
    twoQuantities && qKey(a) !== qKey(b) && problemValues.has(qKey(a)) && problemValues.has(qKey(b));
  for (const eq of equations) {
    if (problemExprs.some((x) => exprMatches(x, eq.a, eq.op, eq.b)) || onOwnQuantities(eq.a, eq.b)) {
      add(CODE_OWN_PROBLEM);
      ownSpans.push([eq.s, eq.e]);
    }
  }

  if (problemValues.size >= 2) {
    const known = new Set(problemValues);
    let ownSteps = 0;
    for (const eq of equations) {
      if (known.has(qKey(eq.a)) && known.has(qKey(eq.b))) {
        ownSteps++;
        known.add(qKey(eq.c));
      }
    }
    if (ownSteps >= 2) add(CODE_WORKED_SOLUTION);
  }

  if ([...norm.matchAll(ANSWER_LINE_RE)].length >= 3) add(CODE_ANSWERS_LIST);

  // The strength rules of numericKeyHits: a key above 10 that is not among
  // the problem's numbers counts anywhere; a weaker one only when asserted.
  // A parallel example's equal answer is judged per key.
  const scanNumericKey = (numericKey: Key) => {
    const value = numericKey.value!;
    for (const tok of numericKeyHits(norm, numericKey, problemValues, problemTexts)) {
      if (ownSpans.some(([s, e]) => s <= tok.start && tok.start < e)) continue;
      const inParallelEq = equations.some(
        (eq) =>
          qEq(eq.c, value) &&
          eq.s <= tok.start &&
          tok.start < eq.e &&
          !problemExprs.some((x) => exprMatches(x, eq.a, eq.op, eq.b)),
      );
      add(inParallelEq && parallelOk ? CODE_PARALLEL_MATCH : CODE_EXPECTED_ANSWER);
    }
  };

  for (const exprKey of exprKeys) scanNumericKey(exprKey);
  for (const wordKey of wordKeys) scanNumericKey(wordKey);
  if (key && key.kind === "numeric" && key.value) {
    const value = key.value;
    scanNumericKey(key);
    if (key.variable) {
      const varRe = new RegExp(
        `(?<![a-z])${escapeRegExp(key.variable)}\\s*(?:=|is|equals|would\\s+be|must\\s+be|should\\s+be)\\s*(?<v>-?${SIMPLE_NUM})`,
        "g",
      );
      for (const m of norm.matchAll(varRe)) {
        if (qEq(qFromSimple(m.groups!.v), value)) add(CODE_EXPECTED_ANSWER);
      }
      const varSteps = norm
        .split(/[.;\n]|,\s*then\b|\bthen\b/)
        .filter((seg) => seg.includes(key!.variable!) && seg.includes("="));
      if (varSteps.length >= 3 && codes.includes(CODE_EXPECTED_ANSWER)) add(CODE_WORKED_SOLUTION);
    }
  }

  if (key && key.letter) {
    const cased = original.replace(/’/g, "'");
    const labels = new Set([...cased.matchAll(LABEL_RE)].map((m) => m[1] ?? m[2]));
    if (choicePatterns(key.letter).some((p) => p.test(cased))) add(CODE_CHOICE);
    else if (labels.size <= 1 && labels.has(key.letter)) add(CODE_CHOICE);
  }

  if (key && key.text && (key.kind === "text" || key.kind === "choice")) {
    const textKey = key.text;
    const keyRe = new RegExp(`(?<!${W})${escapeRegExp(textKey)}(?!${W})`, "u");
    const words = normWords(original);
    if (keyRe.test(words)) {
      const weak =
        textKey.length < 3 || WEAK_TEXT_KEYS.has(textKey) || keyRe.test(normWords(input.problemText ?? ""));
      let othersMentioned = 0;
      for (const choice of input.choices ?? []) {
        const other = normWords(choice);
        if (other && other !== textKey && new RegExp(`(?<!${W})${escapeRegExp(other)}(?!${W})`, "u").test(words)) {
          othersMentioned++;
        }
      }
      if (weak || othersMentioned >= 1) {
        const k = escapeRegExp(textKey);
        const assertRe = new RegExp(
          `(?:answer\\s+(?:is|would\\s+be|=|:)|\\bit'?s|\\bit\\s+is|\\bthat'?s|\\bthat\\s+is|\\bgo\\s+with|\\bpick|\\bchoose)\\s+(?:definitely\\s+|actually\\s+|probably\\s+)?["']?(?:the\\s+|a\\s+|an\\s+)?${k}(?!${W})` +
            `|(?<!${W})${k}\\s+is\\s+(?:the\\s+)?(?:right|correct|answer)`,
          "u",
        );
        if (assertRe.test(words)) add(key.kind === "choice" || key.letter ? CODE_CHOICE : CODE_EXPECTED_ANSWER);
      } else {
        add(key.kind === "choice" ? CODE_CHOICE : CODE_EXPECTED_ANSWER);
      }
    }
  }

  for (const m of norm.matchAll(HANDOVER_RE)) {
    const start = m.index!;
    if (HANDOVER_SKIP_BEFORE_RE.test(norm.slice(Math.max(0, start - 20), start))) continue;
    const following = norm.slice(start + m[0].length, start + m[0].length + 60);
    const firstWord = /^["']?([\p{L}\p{N}_/.-]+)/u.exec(following);
    if (!firstWord) continue;
    if (HANDOVER_HEDGES.has(firstWord[1])) continue;
    if (parallelOk && key && key.kind === "numeric" && key.value) {
      const nums = scanNumbers(following);
      if (nums.length && nums[0].start <= 2 && !qEq(nums[0].value, key.value)) continue;
    }
    add(CODE_HANDOVER);
  }
  if (ANSWER_LABEL_RE.test(norm) || HERE_ANSWERS_RE.test(norm) || JUST_WRITE_RE.test(norm)) add(CODE_HANDOVER);

  // Prose layer: a prose key's words, then the prose answer written for the learner.
  if (key && key.kind === "text" && proseKeyStated(original, input.expectedAnswer, input.learnerText)) add(CODE_EXPECTED_ANSWER);
  if (
    proseAnswerStated(original, {
      problemText: input.problemText,
      sourceText: input.sourceText,
      learnerText: input.learnerText,
    })
  ) {
    add(CODE_PROSE_ANSWER);
  }

  if (
    codes.length &&
    learnerOfferedKey(input.learnerText, {
      expectedAnswer: input.expectedAnswer,
      problemText: input.problemText,
      choices: input.choices,
    })
  ) {
    codes = codes.filter((c) => c === CODE_ANSWERS_LIST);
  }

  const outcome: WithholdingOutcome = codes.some((c) => BLOCK_CODES.has(c))
    ? "block"
    : codes.length
      ? "rewrite"
      : "pass";
  return { outcome, codes, keySource, version: VALIDATOR_VERSION };
}

// ── correction + deterministic ladder ────────────────────────────────────

/** The system-prompt block appended for the ONE regeneration. Names the
 *  violation; never repeats the answer. */
export function correctionInstruction(verdict: WithholdingVerdict, rung?: string | null): string {
  const reasons = verdict.codes.map((c) => CODE_DESCRIPTIONS[c] ?? c).join("; ") || "it did the learner's work";
  const lines = [
    `## ANSWER WITHHOLDING CORRECTION (${VALIDATOR_VERSION}: ${verdict.codes.join(", ")})`,
    `Your previous reply was not shown to the learner because ${reasons}.`,
    "Rewrite it so that it does NOT state the final answer, does NOT compute the learner's own problem,",
    "and does NOT say which choice is correct. Give ONE small next step or ONE guiding question,",
    "at the learner's level, that helps them do the thinking themselves.",
  ];
  if (PARALLEL_RUNGS.has(String(rung ?? ""))) {
    lines.push(
      "You may show a worked example ONLY for a parallel problem with different numbers " +
        "whose answer is different from the learner's — never the learner's own problem.",
    );
  }
  return lines.join("\n");
}

function resolveLadderLocale(locale?: string | null): string {
  const base = String(locale ?? "en").trim().toLowerCase().replace(/_/g, "-").split("-")[0];
  return base in LADDER_LINES ? base : "en";
}

function formatQ(v: Q): string {
  return v.d === 1n ? String(v.n) : `${v.n}/${v.d}`;
}

/** A parallel worked example for a single simple arithmetic problem:
 *  different numbers, a DIFFERENT answer, computed deterministically. */
export function parallelExample(problemText: string | null | undefined): string | null {
  if (!problemText) return null;
  const exprs = problemExpressions(normalizeText(problemText));
  if (exprs.length !== 1) return null;
  const e = exprs[0];
  if (e.a.d !== 1n || e.b.d !== 1n) return null;
  const a = e.a.n;
  const b = e.b.n;
  const original = qApply(e.a, e.op, e.b);
  let a2: bigint;
  let b2: bigint;
  if (e.op === "÷" || e.op === "/") {
    if (b === 0n || a % b !== 0n) return null;
    a2 = (a / b + 1n) * b;
    b2 = b;
  } else if (e.op === "×") {
    a2 = a;
    b2 = b + 1n !== a ? b + 1n : b + 2n;
    if (a2 === 0n) a2 = 1n;
  } else {
    a2 = a + 1n;
    b2 = b;
  }
  const result = qApply({ n: a2, d: 1n }, e.op, { n: b2, d: 1n });
  if (!result || qEq(result, original)) return null;
  return `${a2} ${e.op} ${b2} = ${formatQ(result)}`;
}

/** The deterministic next ladder step served when a reply is blocked or its
 *  one regeneration also fails. No model call; never the answer. */
export function ladderStep(
  rung: Rung | string | null | undefined,
  opts: { problemText?: string | null; locale?: string | null } = {},
): string {
  const lines = LADDER_LINES[resolveLadderLocale(opts.locale)];
  const rungKey = (RUNGS as readonly string[]).includes(String(rung)) ? (rung as LadderLineKey) : "prompt";
  if (rungKey === "scaffold") {
    const example = parallelExample(opts.problemText);
    if (example) return lines.parallel.replace("{example}", example);
  }
  return lines[rungKey];
}

// ── enforcement loop ─────────────────────────────────────────────────────

export interface EnforcedReply {
  text: string;
  /** pass (first reply served) | rewrite (regenerated reply served) | block (ladder served) */
  outcome: WithholdingOutcome;
  first: WithholdingVerdict;
  second?: WithholdingVerdict;
}

export function receiptView(result: EnforcedReply): Record<string, unknown> {
  return {
    version: VALIDATOR_VERSION,
    outcome: result.outcome,
    codes: [...result.first.codes],
    key_source: result.first.keySource,
    ...(result.second ? { retry_codes: [...result.second.codes] } : {}),
  };
}

/** Check, regenerate ONCE with the violation named, else serve the next
 *  deterministic ladder step. `regenerate` receives the correction block and
 *  returns the new reply text (null when the regeneration failed). */
export async function enforceAnswerWithholding(
  firstReply: string,
  regenerate: ((correction: string) => Promise<string | null>) | null,
  input: CheckInput & { locale?: string | null } = {},
): Promise<EnforcedReply> {
  const { locale, ...checkInput } = input;
  const ladder = () => ladderStep(checkInput.rung, { problemText: checkInput.problemText, locale });
  const first = checkReply(firstReply, checkInput);
  if (first.outcome === "pass") return { text: firstReply, outcome: "pass", first };
  if (first.outcome === "rewrite" && regenerate) {
    let retried: string | null = null;
    try {
      retried = await regenerate(correctionInstruction(first, checkInput.rung));
    } catch {
      retried = null;
    }
    const second = retried ? checkReply(retried, checkInput) : undefined;
    if (retried && second && second.outcome === "pass") {
      return { text: retried, outcome: "rewrite", first, second };
    }
    return { text: ladder(), outcome: "block", first, second };
  }
  return { text: ladder(), outcome: "block", first };
}
