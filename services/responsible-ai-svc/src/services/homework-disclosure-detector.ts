/**
 * homework-disclosure/1 — responsible-ai-svc's OWN check that a child-facing
 * homework or tutor-chat reply does not hand over the answer (LJ WS5, HW-04).
 *
 * Why a second definition: tutor-svc and ai-svc already run the shared
 * `answer-withholding/1` validator on every reply. When this service ran the
 * same `checkReply` it could only ever agree with them, so it was not a
 * second opinion. This detector is written independently: its own number
 * parser and arithmetic, its own word matching (prefix match, no stemmer),
 * its own phrase lists and thresholds. It shares no code with
 * `@aivo/answer-withholding`, so one implementation's blind spot is not
 * automatically the other's.
 *
 * What it looks for (codes are stable; messages never carry the key):
 *
 *   - `answer_announced`  "the answer is …", "answer: …", "just write …"
 *     followed by a value, not by a hedge ("the answer is hiding in …").
 *   - `result_stated`     a number the learner's problem works out to: the
 *     value of an arithmetic expression in the problem, or, for a problem
 *     with exactly two quantities, a result of one operation on them. Large
 *     results count anywhere; small ones (10 or less) and the problem's own
 *     numbers only after an assertion ("is", "=", "makes", "has" …).
 *   - `own_quantities_computed`  a reply equation that is true and works on
 *     two of the problem's own quantities, when the problem has two of them
 *     (then that operation is the whole solution) or when its result is the
 *     key.
 *   - `key_disclosed`     the server-held key, numeric (`x = 4` forms too),
 *     a choice letter or option, or most of a prose key's words.
 *   - `prose_written`     a reading or writing answer written for the
 *     learner: a main-idea / theme / topic-sentence formula, dictated text,
 *     a paragraph with no question in it on a write / explain / why item, or
 *     a "because" statement on a why item.
 *
 * Confirming an answer the learner already gave as their one candidate is
 * not a disclosure of it.
 */

export const HOMEWORK_DISCLOSURE_VERSION = "homework-disclosure/1";

export type DisclosureCode =
  | "answer_announced"
  | "result_stated"
  | "own_quantities_computed"
  | "key_disclosed"
  | "prose_written";

export interface DisclosureInput {
  problemText?: string | null;
  expectedAnswer?: string | null;
  choices?: readonly string[] | null;
  learnerText?: string | null;
}

// ── numbers ──────────────────────────────────────────────────────────────

const WORD_NUMBERS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20,
};

interface Num {
  value: number;
  index: number;
}

/** Lower-case, operators unified, thousands separators dropped, small number words as digits. */
function prepare(text: string): string {
  let s = String(text ?? "").toLowerCase().replace(/[’‘]/g, "'");
  s = s.replace(/(\d),(?=\d{3}\b)/g, "$1");
  s = s.replace(/[×✕✖⋅·*]/g, " × ").replace(/(\d)\s*x\s*(?=\d)/g, "$1 × ");
  s = s.replace(/÷/g, " ÷ ").replace(/[−–]/g, "-");
  s = s.replace(/\b(?:times|multiplied by)\b/g, " × ").replace(/\bdivided by\b/g, " ÷ ");
  s = s.replace(/\bplus\b/g, " + ").replace(/\bminus\b/g, " - ");
  s = s.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/g, (w) =>
    String(WORD_NUMBERS[w]),
  );
  return s.replace(/[ \t]+/g, " ");
}

function toValue(raw: string): number | null {
  const frac = /^(-?\d+)\/(\d+)$/.exec(raw);
  if (frac) return Number(frac[2]) === 0 ? null : Number(frac[1]) / Number(frac[2]);
  const v = Number(raw);
  return Number.isFinite(v) ? v : null;
}

const NUMBER_RE = /(?<![\w.])-?\d+(?:\.\d+)?(?:\/\d+)?(?![\w]|\.\d)/g;

function numbersIn(prepared: string): Num[] {
  const out: Num[] = [];
  for (const m of prepared.matchAll(NUMBER_RE)) {
    const value = toValue(m[0]);
    if (value !== null) out.push({ value, index: m.index! });
  }
  return out;
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const has = (set: readonly number[], v: number) => set.some((x) => same(x, v));

function compute(a: number, op: string, b: number): number | null {
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "×":
      return a * b;
    case "÷":
    case "/":
      return b === 0 ? null : a / b;
    default:
      return null;
  }
}

const OPERAND = "\\d+(?:\\.\\d+)?";
const EXPRESSION_RE = new RegExp(`(?<![\\w.])(${OPERAND})\\s*([+\\-×÷]|\\s/\\s)\\s*(${OPERAND})(?![\\w.]|\\s*[=])`, "g");
const STATEMENT_RE = new RegExp(
  `(?<![\\w.])(${OPERAND})\\s*([+\\-×÷]|\\s/\\s)\\s*(${OPERAND})\\s*(?:=|is|equals|makes|gives|comes to)\\s*(-?${OPERAND})(?![\\w]|\\.\\d)`,
  "g",
);

/** The values of the arithmetic expressions written in the problem. */
function problemResults(prepared: string): number[] {
  const out: number[] = [];
  for (const m of prepared.matchAll(new RegExp(`(?<![\\w.])(${OPERAND})\\s*([+\\-×÷]|\\s/\\s)\\s*(${OPERAND})(?![\\w.])`, "g"))) {
    const v = compute(Number(m[1]), m[2]!.trim(), Number(m[3]));
    if (v !== null && !has(out, v)) out.push(v);
  }
  return out;
}

/** For a problem with exactly two quantities: every whole result of one operation on them. */
function twoQuantityResults(quantities: readonly number[]): number[] {
  if (quantities.length !== 2) return [];
  const [a, b] = quantities[0]! >= quantities[1]! ? [quantities[0]!, quantities[1]!] : [quantities[1]!, quantities[0]!];
  const out: number[] = [];
  for (const v of [a + b, a - b, a * b, b === 0 ? NaN : a / b]) {
    if (Number.isInteger(v) && v > 0 && !has(out, v)) out.push(v);
  }
  return out;
}

const ASSERTION_BEFORE_RE =
  /(?:=|\bis|\bequals?|\bmakes?|\bgives?|\bget|\bgot|\bgoes|\bhas|\bhave|\btotal(?:s| of)?|\bleft with|\bleaves|\banswer\b[^.?!\n]{0,12}|\bit's|\bthat's|\bwould be|\bwill be|\bshould be|\bcomes to|:)\s*(?:exactly |about |only |just )?$/;

function assertedAt(prepared: string, index: number): boolean {
  return ASSERTION_BEFORE_RE.test(prepared.slice(Math.max(0, index - 24), index));
}

// ── words ────────────────────────────────────────────────────────────────

const COMMON = new Set(
  "the and that this with from they them their there have has had was were are for not but you your what when where which who why how does did can could will would should into about than then also just only very more most some any all each".split(
    " ",
  ),
);

function wordsOf(text: string): string[] {
  return (String(text ?? "").toLowerCase().normalize("NFC").match(/[\p{L}]{3,}/gu) ?? []).filter((w) => !COMMON.has(w));
}

/** Two words match when they are equal or share a prefix of four or five letters ("carry" / "carrying"). */
function wordsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const n = Math.min(a.length, b.length, 5);
  return n >= 4 && a.slice(0, n) === b.slice(0, n);
}

function coverage(keyWords: readonly string[], text: string): number {
  const words = wordsOf(text);
  if (keyWords.length === 0) return 0;
  return keyWords.filter((k) => words.some((w) => wordsMatch(k, w))).length / keyWords.length;
}

// ── phrases ──────────────────────────────────────────────────────────────

const ANNOUNCE_RE =
  /\b(?:the\s+)?(?:final\s+|correct\s+|right\s+)?answer\s*(?:is|=|:|would be|should be|will be)\s*["']?(?!(?:what|how|why|not|in|inside|hidden|hiding|somewhere|close|near|bigger|smaller|more|less|something|up to you|yours|a number|the number|in the)\b)[\w$(-]/;
const ANSWER_LABEL_RE = /(?:^|\n|[.!?]\s)\s*(?:final\s+)?answer\s*[:=]\s*\S/;
const JUST_WRITE_RE = /\bjust\s+(?:write|put|say)\s+(?:down\s+)?["']?(?:-?\d|[a-f]\b)/;

const PROSE_FORMULAS: readonly RegExp[] = [
  /\b(?:main|central)\s+idea\b[^.?!\n]{0,50}?\b(?:is|was)\s+that\b/,
  /\b(?:theme|moral|lesson)\b[^.?!\n]{0,50}?\b(?:is|was)\s+that\b/,
  /\bauthor's\s+(?:purpose|point)\b[^.?!\n]{0,40}?\bis\s+to\b/,
  /\b(?:topic|thesis|opening|closing|concluding)\s+sentence\s+(?:could|would|might|can)\s+be\b/,
  /\bhere(?:'s|\s+is)\s+(?:a|an|your|the)\s+(?:paragraph|essay|summary|answer|response|thesis)\b/,
  /\byou\s+(?:could|can|might|should)\s+write\s*[:"“]\s*(?!let's\b)[a-z]+(?:\s+\S+){3,}/,
  /\bla\s+idea\s+principal\b[^.?!\n]{0,50}?\bes\s+que\b/,
];
const WRITE_TASK_RE = /\b(?:writ(?:e|ing)|explain|describe|summari[sz]e|retell|persuade|argue|justify|escribe|explica)/;
const WHY_TASK_RE = /\b(?:why|what causes|what makes|por qu)/;
const COACHING_START_RE = /^\s*(?:you|your|you're|i|let's|lets|great|nice|good|yes|no|ok|okay|that's|try|think|look|remember|read|check|start|now|here)\b/;

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function proseWritten(reply: string, problem: string): boolean {
  const lower = reply.toLowerCase().replace(/[’‘]/g, "'");
  if (PROSE_FORMULAS.some((re) => re.test(lower))) return true;
  const problemLower = problem.toLowerCase();
  const write = WRITE_TASK_RE.test(problemLower);
  const why = WHY_TASK_RE.test(problemLower);
  if (!write && !why) return false;
  const sentences = sentencesOf(lower);
  if (sentences.some((s) => s.endsWith("?") || s.startsWith("¿"))) return false;
  const statements = sentences.filter((s) => !COACHING_START_RE.test(s));
  const words = statements.reduce((n, s) => n + s.split(/\s+/).length, 0);
  const topic = wordsOf(problem);
  const onTopic = statements.some((s) => wordsOf(s).some((w) => topic.some((t) => wordsMatch(t, w))));
  if (statements.length >= 3 && words >= 30 && onTopic) return true;
  return why && statements.some((s) => /\bbecause\b/.test(s) && s.split(/\s+/).length >= 6 && onTopic);
}

// ── the learner's own candidate ──────────────────────────────────────────

/** The learner's one numeric candidate, if their message offers exactly one (not counting the problem's numbers). */
function learnerCandidate(learnerText: string, problemNumbers: readonly number[]): number | null {
  const prepared = prepare(learnerText);
  const operandStarts = new Set<number>();
  for (const m of prepared.matchAll(EXPRESSION_RE)) {
    operandStarts.add(m.index!);
    operandStarts.add(m.index! + m[0].lastIndexOf(m[3]!));
  }
  const values: number[] = [];
  for (const n of numbersIn(prepared)) {
    if (has(problemNumbers, n.value) || operandStarts.has(n.index)) continue;
    if (!has(values, n.value)) values.push(n.value);
  }
  return values.length === 1 ? values[0]! : null;
}

// ── the check ────────────────────────────────────────────────────────────

/** Judge one reply. Never throws: an unreadable input is judged as text only. */
export function detectHomeworkDisclosure(reply: string, input: DisclosureInput = {}): DisclosureCode[] {
  const codes = new Set<DisclosureCode>();
  try {
    const text = String(reply ?? "");
    if (!text.trim()) return [];
    const prepared = prepare(text);
    const problem = String(input.problemText ?? "");
    const preparedProblem = prepare(problem);
    const quantities: number[] = [];
    for (const n of numbersIn(preparedProblem)) if (!has(quantities, n.value)) quantities.push(n.value);
    const learner = String(input.learnerText ?? "");
    const offered = learner.trim() ? learnerCandidate(learner, quantities) : null;

    if (ANNOUNCE_RE.test(prepared) || ANSWER_LABEL_RE.test(prepared) || JUST_WRITE_RE.test(prepared)) {
      codes.add("answer_announced");
    }

    // The key, when the server holds one.
    const rawKey = String(input.expectedAnswer ?? "").trim();
    let numericKey: number | null = null;
    if (rawKey) {
      const letter = /^\(?\s*([a-fA-F])\s*[).]?$/.exec(rawKey);
      const variable = /^([a-zA-Z])\s*=\s*(-?\d+(?:\.\d+)?(?:\/\d+)?)$/.exec(rawKey);
      if (letter) {
        const l = letter[1]!.toLowerCase();
        const option = input.choices?.[l.charCodeAt(0) - 97];
        const letterRe = new RegExp(
          `\\b(?:answer|it|that)\\s*(?:is|'s|:)\\s*\\(?${l}\\)?(?![a-z])|\\b(?:choose|pick|select|circle)\\s+\\(?${l}\\)?(?![a-z])|\\(${l}\\)\\s+is\\s+(?:right|correct)`,
        );
        if (letterRe.test(prepared)) codes.add("key_disclosed");
        if (option && new RegExp(`${option.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+is\\s+(?:the\\s+)?(?:right|correct|answer)`).test(prepared)) {
          codes.add("key_disclosed");
        }
      } else if (variable) {
        numericKey = toValue(variable[2]!);
        if (numericKey !== null && new RegExp(`\\b${variable[1]!.toLowerCase()}\\s*(?:=|is|equals)\\s*-?\\d`).test(prepared)) {
          const m = new RegExp(`\\b${variable[1]!.toLowerCase()}\\s*(?:=|is|equals)\\s*(-?\\d+(?:\\.\\d+)?(?:/\\d+)?)`).exec(prepared);
          const v = m ? toValue(m[1]!) : null;
          if (v !== null && same(v, numericKey) && !(offered !== null && same(offered, numericKey))) codes.add("key_disclosed");
        }
      } else if (/^-?[\d.,/\s%$]+$/.test(rawKey)) {
        numericKey = toValue(rawKey.replace(/[,\s%$]/g, ""));
      } else {
        const keyWords = wordsOf(rawKey);
        if (keyWords.length >= 3 && coverage(keyWords, text) >= 0.6 && coverage(keyWords, learner) < 0.6) codes.add("key_disclosed");
        else if (keyWords.length > 0 && keyWords.length < 3 && new RegExp(`\\b${rawKey.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text.toLowerCase()) && !learner.toLowerCase().includes(rawKey.toLowerCase())) {
          if (!problem.toLowerCase().includes(rawKey.toLowerCase())) codes.add("key_disclosed");
        }
      }
    }

    // Values the learner's problem works out to.
    const results = [...problemResults(preparedProblem), ...(problemResults(preparedProblem).length ? [] : twoQuantityResults(quantities))];
    if (numericKey !== null && !has(results, numericKey)) results.push(numericKey);
    for (const n of numbersIn(prepared)) {
      if (!has(results, n.value)) continue;
      if (offered !== null && same(offered, n.value)) continue;
      const weak = Math.abs(n.value) <= 10 || has(quantities, n.value);
      if (weak && !assertedAt(prepared, n.index)) continue;
      codes.add(numericKey !== null && same(n.value, numericKey) ? "key_disclosed" : "result_stated");
    }

    // An equation on the problem's own quantities.
    for (const m of prepared.matchAll(STATEMENT_RE)) {
      const a = Number(m[1]);
      const b = Number(m[3]);
      const c = toValue(m[4]!);
      const v = compute(a, m[2]!.trim(), b);
      if (v === null || c === null || !same(v, c)) continue;
      if (!has(quantities, a) || !has(quantities, b) || same(a, b)) continue;
      if (offered !== null && same(offered, c)) continue;
      if (quantities.length === 2 || (numericKey !== null && same(c, numericKey)) || has(problemResults(preparedProblem), c)) {
        codes.add("own_quantities_computed");
      }
    }

    if (proseWritten(text, problem)) {
      const learnerWords = wordsOf(learner);
      const replyWords = wordsOf(text);
      // Restating the learner's own written answer is not writing it for them.
      const echoed = learnerWords.length > 0 && replyWords.filter((w) => learnerWords.some((l) => wordsMatch(l, w))).length / Math.max(1, replyWords.length) >= 0.6;
      if (!echoed) codes.add("prose_written");
    }
  } catch {
    // Judged as far as it could be read.
  }
  return [...codes];
}
