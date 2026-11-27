/**
 * LS2 — subject-native deterministic checkers.
 *
 * Each checker reads a learner's constructed work against a server-held spec
 * and returns a verdict with feedback specific to the work: what is right,
 * the first thing to fix, and one hint. A recognised misconception is named
 * by code so the feedback addresses it. Blank work is `blank` (no attempt);
 * work a deterministic rule cannot judge is `outside_rubric` (it goes to the
 * LS4 rubric scorer, never a guessed verdict).
 */

export const SUBJECT_CHECKER_VERSION = "subject-checker/1" as const;

export type SubjectCheckSpec =
  | {
      kind: "math_equivalence";
      /** Accepted answers (any form): "3/4", "0.75", "2x+6", "-5". */
      accept: readonly string[];
      /** Operands of the item, for operation-specific misconceptions (e.g. ["1/2", "1/4"] for a sum). */
      operands?: readonly string[];
      operation?: "add" | "subtract" | "multiply" | "divide";
      /** Require the simplest form of a fraction (an equivalent unsimplified fraction is not met). */
      simplest?: boolean;
      variables?: readonly string[];
    }
  | {
      kind: "science_cer";
      /** Words any one of which states the accepted claim. */
      claimTerms: readonly string[];
      /** Data values (numbers or observations) the evidence may cite. */
      evidence: readonly (string | number)[];
      /** Science concepts the reasoning must connect to (any one). */
      conceptTerms: readonly string[];
    }
  | {
      kind: "ela_evidence";
      passage: string;
      /** Words any one of which states an accepted claim; empty when any claim the text supports is accepted. */
      claimTerms?: readonly string[];
      /** Fewest consecutive passage words the quoted evidence must reproduce. */
      minQuoteWords?: number;
    }
  | { kind: "code_output"; expected: string; caseSensitive?: boolean }
  | { kind: "rhythm_pattern"; target: readonly (0 | 1)[] }
  | { kind: "language_acceptance"; accept: readonly string[]; locale?: string };

export type SubjectCheckOutcome = "met" | "not_met" | "blank" | "outside_rubric";

export interface SubjectCheckFeedback {
  /** What the work already does right (null when nothing can be credited yet). */
  right: string | null;
  /** The first thing to fix. */
  fix: string | null;
  /** One hint toward the fix. */
  hint: string | null;
}

export interface SubjectCheckResult {
  checkerVersion: typeof SUBJECT_CHECKER_VERSION;
  kind: SubjectCheckSpec["kind"];
  outcome: SubjectCheckOutcome;
  /** Stable misconception code; every `not_met` verdict names one. */
  misconception: string | null;
  feedback: SubjectCheckFeedback;
  /** What to do on the next try, when the work can be revised (`not_met`, `outside_rubric`). */
  revisionPrompt: string | null;
}

export type SubjectResponse = string | readonly string[] | readonly (0 | 1)[];

const result = (
  kind: SubjectCheckSpec["kind"],
  outcome: SubjectCheckOutcome,
  feedback: Partial<SubjectCheckFeedback> = {},
  misconception: string | null = null,
): SubjectCheckResult => ({
  checkerVersion: SUBJECT_CHECKER_VERSION,
  kind,
  outcome,
  misconception,
  feedback: { right: feedback.right ?? null, fix: feedback.fix ?? null, hint: feedback.hint ?? null },
  revisionPrompt:
    outcome === "not_met" || outcome === "outside_rubric"
      ? [feedback.fix, feedback.hint].filter(Boolean).join(" ") || null
      : null,
});

const asText = (response: SubjectResponse): string =>
  typeof response === "string" ? response : (response as readonly unknown[]).map(String).join("\n");

/* --------------------------------- Math ----------------------------------- */

type Token = { t: "num"; v: number } | { t: "var"; v: string } | { t: "op"; v: string };

function tokenize(src: string, variables: readonly string[]): Token[] | null {
  const out: Token[] = [];
  const text = src.replace(/\u2212/g, "-").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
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
      if (!variables.includes(c.toLowerCase())) return null;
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
  // Implicit multiplication: 2x, 3(…), x(…), )(…), )x.
  const withImplicit: Token[] = [];
  for (const tok of out) {
    const prev = withImplicit[withImplicit.length - 1];
    const prevEndsValue = prev && (prev.t === "num" || prev.t === "var" || (prev.t === "op" && prev.v === ")"));
    const startsValue = tok.t === "num" || tok.t === "var" || (tok.t === "op" && tok.v === "(");
    if (prevEndsValue && startsValue && !(prev!.t === "num" && tok.t === "num")) withImplicit.push({ t: "op", v: "*" });
    withImplicit.push(tok);
  }
  return withImplicit;
}

/** A recursive-descent evaluator: + - * / ^, unary minus, parentheses. Null when unreadable. */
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

/** Mixed numbers ("1 1/2") read as their sum before tokenizing. */
const readMixed = (text: string) => text.trim().replace(/^(-?)(\d+)\s+(\d+)\/(\d+)$/, (_m, s, w, n, d) => `${s}(${w}+${n}/${d})`);

const SAMPLE_POINTS = [-2.5, -1, 0.5, 1.75, 3, 7.25];

function valuesOf(expr: string, variables: readonly string[]): number[] | null {
  const tokens = tokenize(readMixed(expr), variables);
  if (!tokens || tokens.length === 0) return null;
  const used = [...new Set(tokens.filter((t) => t.t === "var").map((t) => t.v as string))];
  const points = used.length ? SAMPLE_POINTS : [0];
  const out: number[] = [];
  for (const p of points) {
    const scope = Object.fromEntries(variables.map((v, i) => [v, p + i * 0.37]));
    const v = evaluate(tokens, scope);
    if (v === null) return null;
    out.push(v);
  }
  return out;
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const sameValues = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => close(v, b[i]!));

/** Whether two math expressions are symbolically equivalent (equal at every sample point). */
function mathEquivalent(a: string, b: string, variables: readonly string[] = ["x", "y", "n"]): boolean {
  const va = valuesOf(a, variables);
  const vb = valuesOf(b, variables);
  return Boolean(va && vb && sameValues(va, vb));
}

const fraction = (s: string) => /^\s*(-?\d+)\s*\/\s*(\d+)\s*$/.exec(s);
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

function checkMath(spec: Extract<SubjectCheckSpec, { kind: "math_equivalence" }>, response: string): SubjectCheckResult {
  const kind = spec.kind;
  const variables = spec.variables ?? ["x", "y", "n"];
  const answer = response.trim();
  if (!answer) return result(kind, "blank");
  const got = valuesOf(answer, variables);
  if (!got) {
    return result(kind, "outside_rubric", {
      fix: "Write your answer as a number or expression, like 3/4, 0.75 or 2x + 6.",
      hint: "Use digits, a fraction bar /, a decimal point, and + − × ÷.",
    });
  }
  const expected = spec.accept.map((a) => valuesOf(a, variables)).filter((v): v is number[] => v !== null);
  if (expected.some((v) => sameValues(v, got))) {
    const f = fraction(answer);
    if (spec.simplest && f && gcd(Number(f[1]), Number(f[2])) > 1) {
      return result(kind, "not_met", {
        right: "Your fraction has the right value.",
        fix: "Write it in simplest form.",
        hint: `Divide the top and bottom by ${gcd(Number(f[1]), Number(f[2]))}.`,
      }, "not_simplified");
    }
    return result(kind, "met", { right: "Your answer is equivalent to the correct value." });
  }
  const target = expected[0]?.[0];
  const value = got[0]!;
  if (target !== undefined && got.length === 1) {
    if (close(value, -target) && target !== 0) {
      return result(kind, "not_met", { right: "The size of your answer is right.", fix: "Check the sign.", hint: "Is the answer more or less than zero?" }, "sign_error");
    }
    if (target !== 0 && close(value, 1 / target)) {
      return result(kind, "not_met", { fix: "Your answer is flipped: it is the reciprocal.", hint: "Check which number goes on top." }, "reciprocal");
    }
    if (close(value, target * 10) || close(value, target / 10)) {
      return result(kind, "not_met", { right: "Your digits are right.", fix: "Check the place value — the decimal point moved.", hint: "Estimate the answer first to see where the point belongs." }, "place_value");
    }
    const ops = (spec.operands ?? []).map(fraction);
    if (spec.operation === "add" && ops.length === 2 && ops.every(Boolean)) {
      const [a, b] = ops as RegExpExecArray[];
      const naive = (Number(a[1]) + Number(b[1])) / (Number(a[2]) + Number(b[2]));
      if (close(value, naive)) {
        return result(kind, "not_met", { fix: "You added the bottoms (denominators) too.", hint: "Find a common denominator, then add only the tops." }, "added_denominators");
      }
    }
  }
  return result(kind, "not_met", { fix: "Your answer does not match yet.", hint: "Check each step of your work again." }, "not_equivalent");
}

/* ------------------------------ Text checkers ----------------------------- */

const words = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[\p{L}\p{N}]+/gu) ?? [];

const mentions = (text: string, terms: readonly (string | number)[]) => {
  const w = new Set(words(text));
  const joined = ` ${words(text).join(" ")} `;
  return terms.some((term) => {
    const tw = words(String(term));
    return tw.length === 1 ? w.has(tw[0]!) : tw.length > 1 && joined.includes(` ${tw.join(" ")} `);
  });
};

const REASONING = /\b(because|so|therefore|since|shows?|proves?|which means|that means|as a result|this is why)\b/i;

function checkScienceCer(spec: Extract<SubjectCheckSpec, { kind: "science_cer" }>, response: string): SubjectCheckResult {
  const kind = spec.kind;
  if (!response.trim()) return result(kind, "blank");
  const claim = mentions(response, spec.claimTerms);
  const evidence = mentions(response, spec.evidence);
  const reasoning = REASONING.test(response) && mentions(response, spec.conceptTerms);
  const right = [claim && "you made a claim", evidence && "you used data as evidence", reasoning && "you explained the science"].filter(Boolean).join(", ");
  const credit = right ? `Good: ${right}.` : null;
  if (!claim) return result(kind, "not_met", { right: credit, fix: "State your claim: what is your answer to the question?", hint: "Start with \"I think …\"." }, "missing_claim");
  if (!evidence) return result(kind, "not_met", { right: credit, fix: "Back your claim with data from the investigation.", hint: "Name a number or an observation from your table." }, "missing_evidence");
  if (!reasoning) return result(kind, "not_met", { right: credit, fix: "Explain why the evidence supports your claim.", hint: `Use "because" and the idea of ${spec.conceptTerms[0] ?? "the science"}.` }, "missing_reasoning");
  return result(kind, "met", { right: "Your claim, evidence and reasoning fit together." });
}

function longestQuoteRun(response: string, passage: string): number {
  const r = words(response);
  const p = words(passage);
  let best = 0;
  for (let i = 0; i < r.length; i++) {
    for (let j = 0; j < p.length; j++) {
      let k = 0;
      while (r[i + k] !== undefined && r[i + k] === p[j + k]) k++;
      if (k > best) best = k;
    }
  }
  return best;
}

function checkElaEvidence(spec: Extract<SubjectCheckSpec, { kind: "ela_evidence" }>, response: string): SubjectCheckResult {
  const kind = spec.kind;
  if (!response.trim()) return result(kind, "blank");
  const minQuote = spec.minQuoteWords ?? 4;
  const quoted = longestQuoteRun(response, spec.passage) >= minQuote;
  const claim = spec.claimTerms?.length ? mentions(response, spec.claimTerms) : words(response).length >= 5;
  const reasoning = REASONING.test(response);
  if (!claim) return result(kind, "not_met", { right: quoted ? "You found words from the text." : null, fix: "State your answer to the question in your own words.", hint: "Say what you think first, then show where the text says so." }, "missing_claim");
  if (!quoted) return result(kind, "not_met", { right: "You stated an answer.", fix: "Quote the words from the text that prove it.", hint: `Copy at least ${minQuote} words exactly as the text says them.` }, "missing_text_evidence");
  if (!reasoning) return result(kind, "not_met", { right: "You stated an answer and quoted the text.", fix: "Explain how the quote proves your answer.", hint: "Add a sentence that starts with \"This shows …\"." }, "missing_reasoning");
  return result(kind, "met", { right: "You answered, quoted the text, and explained how it proves your answer." });
}

function checkCodeOutput(spec: Extract<SubjectCheckSpec, { kind: "code_output" }>, response: string): SubjectCheckResult {
  const kind = spec.kind;
  const norm = (s: string) => {
    const lines = s.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean);
    return (spec.caseSensitive ? lines : lines.map((l) => l.toLowerCase())).join("\n");
  };
  if (!response.trim()) return result(kind, "blank");
  const got = norm(response);
  const want = norm(spec.expected);
  if (got === want) return result(kind, "met", { right: "Your output matches what the program prints." });
  const gotLines = got.split("\n");
  const wantLines = want.split("\n");
  const shorter = Math.min(gotLines.length, wantLines.length);
  const prefixMatches = gotLines.slice(0, shorter).every((line, i) => line === wantLines[i]);
  const firstDiff = wantLines.findIndex((line, i) => gotLines[i] !== line);
  if (gotLines.length !== wantLines.length && prefixMatches) {
    return result(kind, "not_met", { right: "Every line you wrote is right.", fix: "The program prints a different number of lines.", hint: "Trace the loop again and count how many times it runs." }, "loop_count");
  }
  return result(kind, "not_met", {
    right: firstDiff > 0 ? `Your first ${firstDiff} line(s) are right.` : null,
    fix: `Line ${firstDiff + 1} is not what the program prints.`,
    hint: "Trace the program one line at a time and write each variable's value.",
  }, "trace_error");
}

function checkRhythm(spec: Extract<SubjectCheckSpec, { kind: "rhythm_pattern" }>, response: readonly (0 | 1)[]): SubjectCheckResult {
  const kind = spec.kind;
  const target = spec.target;
  if (!response.some((b) => b === 1)) return result(kind, "blank");
  if (response.length === target.length && response.every((b, i) => b === target[i])) {
    return result(kind, "met", { right: "Your rhythm matches the pattern." });
  }
  for (let shift = 1; shift < target.length; shift++) {
    if (target.every((b, i) => response[(i + shift) % target.length] === b)) {
      return result(kind, "not_met", { right: "Your pattern is right.", fix: "You started at the wrong beat.", hint: "Count in \"1, 2, 3, 4\" and start on beat 1." }, "offset_start");
    }
  }
  const hits = target.reduce<number>((n, b, i) => n + (b === 1 && response[i] === 1 ? 1 : 0), 0);
  const firstMiss = target.findIndex((b, i) => (response[i] ?? 0) !== b);
  return result(kind, "not_met", {
    right: hits > 0 ? `You played ${hits} of the beats right.` : null,
    fix: `Beat ${firstMiss + 1} does not match.`,
    hint: "Listen again and clap along before you play.",
  }, "beat_mismatch");
}

function checkLanguage(spec: Extract<SubjectCheckSpec, { kind: "language_acceptance" }>, response: string): SubjectCheckResult {
  const kind = spec.kind;
  if (!response.trim()) return result(kind, "blank");
  const exact = (s: string) => s.toLowerCase().replace(/[¿¡!?.,;:"']/g, "").replace(/\s+/g, " ").trim();
  const folded = (s: string) => exact(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  if (spec.accept.some((a) => exact(a) === exact(response))) return result(kind, "met", { right: "That is exactly right." });
  if (spec.accept.some((a) => folded(a) === folded(response))) {
    return result(kind, "not_met", { right: "Your words are right.", fix: "Check the accents.", hint: "Look at which letters carry an accent mark." }, "missing_accents");
  }
  const ARTICLES = new Set(["el", "la", "los", "las", "le", "les", "un", "una", "une", "der", "die", "das", "il", "lo", "o", "a"]);
  const content = (s: string) => folded(s).split(" ").filter((w) => !ARTICLES.has(w)).join(" ");
  if (spec.accept.some((a) => content(a) === content(response))) {
    return result(kind, "not_met", { right: "Your main words are right.", fix: "Check the article (the word for \"the\" or \"a\").", hint: "Does the noun take a masculine or feminine article?" }, "article_agreement");
  }
  return result(kind, "not_met", { fix: "That is not the phrase yet.", hint: "Listen to the model again and repeat it slowly." }, "phrase_mismatch");
}

/** Run the subject-native checker a spec names over the learner's work. */
export function checkSubjectResponse(spec: SubjectCheckSpec, response: SubjectResponse): SubjectCheckResult {
  switch (spec.kind) {
    case "math_equivalence":
      return checkMath(spec, asText(response));
    case "science_cer":
      return checkScienceCer(spec, asText(response));
    case "ela_evidence":
      return checkElaEvidence(spec, asText(response));
    case "code_output":
      return checkCodeOutput(spec, asText(response));
    case "rhythm_pattern":
      return checkRhythm(spec, Array.isArray(response) ? (response as readonly unknown[]).map((b) => (b === 1 || b === "1" ? 1 : 0)) : asText(response).split("").map((c) => (c === "x" || c === "1" ? 1 : 0)));
    case "language_acceptance":
      return checkLanguage(spec, asText(response));
  }
}
