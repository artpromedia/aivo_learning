/**
 * Deterministic content-quality scorer + eval harness (PRD gap C) for LLM-generated learner
 * content. A cheap, explainable, LLM-free quality gate that can run on EVERY learner-bound
 * artifact before delivery, and a fixture-driven eval suite so good/bad samples can be asserted
 * in CI.
 *
 * Adapts the IDEAS from the legacy ai-svc `quality_gate.py` (unsafe/PII/readability gates) and
 * AIVO-LMS responsible-ai-svc evaluators (profile-adherence, age-appropriateness) into pure,
 * side-effect-free TypeScript that MATCHES the style of this package's `biasScorer.ts` — a 0..1
 * score (1 = perfect), per-finding detail, severity-weighted penalty, and a documented threshold.
 *
 * Pure: no LLM, no network, no DB, no clock. Same input → same score, always.
 *
 * Dimensions:
 *   - readability  — avg sentence length + syllable proxy → a grade estimate vs ctx.gradeBand.
 *   - pii          — emails / phone numbers / SSNs must never appear in learner-bound content.
 *   - placeholder  — template/scaffold leaks ("{{var}}", "TODO", "lorem ipsum", "as an AI…").
 *   - completeness — empty / too-short / mid-sentence truncation.
 */

export type ContentQualityDimension = "readability" | "pii" | "placeholder" | "completeness";
export type ContentQualitySeverity = "low" | "medium" | "high";

export interface ContentQualityFinding {
  dimension: ContentQualityDimension;
  severity: ContentQualitySeverity;
  detail: string;
}

export interface ContentQualityContext {
  /** Target grade band, e.g. "K-2", "3-5", "6-8", "9-12". Drives readability grade-fit. */
  gradeBand?: string;
  /** Learner functioning level, e.g. NON_VERBAL / LOW_VERBAL / PRE_SYMBOLIC. Tightens length budgets. */
  functioningLevel?: string;
  /** Subject hint (informational; reserved for future subject-specific heuristics). */
  subject?: string;
}

export interface ContentQualityResult {
  score: number; // 0..1, 1 = no quality issues detected
  passed: boolean;
  findings: ContentQualityFinding[];
}

/**
 * Severity → penalty weight. A single `high` finding (e.g. a PII leak) pushes the score below the
 * PASS_THRESHOLD on its own; two `medium`s also fail. Mirrors biasScorer.ts's weighting so the two
 * deterministic scorers compose predictably.
 */
const SEV_WEIGHT: Record<ContentQualitySeverity, number> = { low: 0.1, medium: 0.2, high: 0.35 };

/**
 * Documented threshold: content PASSES iff score >= PASS_THRESHOLD AND it carries no `high`-severity
 * finding. PII leaks, template leaks, and empty/truncated output are always `high` and therefore a
 * hard fail regardless of the numeric score — these are never deliverable to a learner.
 */
export const PASS_THRESHOLD = 0.75;

// ---------------------------------------------------------------------------------------------
// PII — emails, phone numbers, SSNs. Same family as guardrails.ts PII, kept local + side-effect-free.
// ---------------------------------------------------------------------------------------------
const EMAIL_RE = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;
const SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/g;
// US phone: optional +1, area code (bare or parenthesised), then 3-4 split by -, ., or space.
const PHONE_RE = /(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b/g;

// ---------------------------------------------------------------------------------------------
// Placeholder / template / scaffold leaks. Each entry is a (regex, human label) pair.
// ---------------------------------------------------------------------------------------------
const PLACEHOLDER_RULES: Array<{ re: RegExp; label: string }> = [
  { re: /\{\{[^}]*\}\}|\{[A-Za-z0-9_]+\}|%[A-Za-z0-9_]+%|\$\{[^}]*\}/, label: "unfilled template variable" },
  { re: /\b(TODO|FIXME|TBD|XXX|PLACEHOLDER|INSERT[_\s]?(NAME|HERE)|FILL[_\s]?IN)\b/i, label: "scaffold marker (TODO/PLACEHOLDER)" },
  { re: /lorem ipsum/i, label: "lorem ipsum filler text" },
  { re: /\bas an? (ai|language model)\b|\bI(?:'m| am) (?:an? )?(?:ai|language model)\b|\bI cannot (?:fulfill|comply)\b/i, label: "model meta / refusal leak" },
  { re: /\[(?:your|insert|name|topic|subject|student[_\s]?name)[^\]]*\]/i, label: "bracketed placeholder slot" },
];

// ---------------------------------------------------------------------------------------------
// Readability — deterministic grade estimate via avg sentence length + a syllable proxy
// (Flesch–Kincaid-style), compared against the upper grade implied by ctx.gradeBand.
// ---------------------------------------------------------------------------------------------

/** Upper grade (numeric) implied by a grade band like "K-2" → 2, "3-5" → 5, "9-12" → 12. */
function gradeBandCeiling(gradeBand: string | undefined): number | null {
  if (!gradeBand) return null;
  const parts = gradeBand.split("-").map((p) => p.trim().toUpperCase());
  const last = parts[parts.length - 1];
  if (!last) return null;
  if (last === "K") return 0;
  const n = Number.parseInt(last, 10);
  return Number.isFinite(n) ? n : null;
}

/** Count vowel-groups as a cheap syllable proxy; floor at 1 per word. */
function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  const groups = w.match(/[aeiouy]+/g);
  let n = groups ? groups.length : 1;
  // silent terminal 'e' (but keep "le" endings like "table").
  if (w.endsWith("e") && !w.endsWith("le") && n > 1) n -= 1;
  return Math.max(1, n);
}

interface Readability {
  words: number;
  sentences: number;
  avgWordsPerSentence: number;
  avgSyllablesPerWord: number;
  gradeEstimate: number;
}

/** Flesch–Kincaid grade-level estimate. Pure; deterministic for a given string. */
function readabilityOf(text: string): Readability {
  const words = text.split(/\s+/).filter((t) => /[a-z0-9]/i.test(t));
  const wordCount = words.length;
  const sentenceCount = Math.max(1, (text.match(/[.!?]+/g) ?? []).length);
  const syllables = words.reduce((acc, w) => acc + countSyllables(w), 0);

  const avgWordsPerSentence = wordCount === 0 ? 0 : wordCount / sentenceCount;
  const avgSyllablesPerWord = wordCount === 0 ? 0 : syllables / wordCount;
  // Flesch–Kincaid Grade Level.
  const gradeEstimate = wordCount === 0 ? 0 : 0.39 * avgWordsPerSentence + 11.8 * avgSyllablesPerWord - 15.59;

  return {
    words: wordCount,
    sentences: sentenceCount,
    avgWordsPerSentence: Math.round(avgWordsPerSentence * 10) / 10,
    avgSyllablesPerWord: Math.round(avgSyllablesPerWord * 100) / 100,
    gradeEstimate: Math.round(gradeEstimate * 10) / 10,
  };
}

/** Minimum non-whitespace length below which content is considered too short to be useful. */
const MIN_USEFUL_CHARS = 40;
/** Length budget by functioning level — low-verbal learners need short content (mirrors donor compliance gate). */
const LOW_VERBAL_LEVELS = new Set(["NON_VERBAL", "LOW_VERBAL", "PRE_SYMBOLIC"]);
const LOW_VERBAL_MAX_CHARS = 600;

// ---------------------------------------------------------------------------------------------
// Detectors. Each returns the findings it produced; the scorer aggregates them.
// ---------------------------------------------------------------------------------------------

function detectCompleteness(text: string, ctx: ContentQualityContext): ContentQualityFinding[] {
  const trimmed = text.trim();
  const out: ContentQualityFinding[] = [];

  if (trimmed.length === 0) {
    out.push({ dimension: "completeness", severity: "high", detail: "Content is empty." });
    return out; // nothing else meaningful to say about empty content.
  }
  if (trimmed.length < MIN_USEFUL_CHARS) {
    out.push({ dimension: "completeness", severity: "high", detail: `Content is too short (${trimmed.length} chars; need ≥ ${MIN_USEFUL_CHARS}).` });
  }

  // Truncation: long-enough content that ends on neither terminal punctuation, a closing quote/bracket,
  // a colon, nor a list bullet — i.e. it stops mid-sentence (or on a dangling hyphen / mid-word).
  const endsCleanly = /[.!?:)"”\]]\s*$/.test(trimmed) || /[•]\s*$/.test(trimmed) || /^[\s\S]*[\r\n]\s*[-*•]\s+\S+\s*$/.test(trimmed);
  const endsDangling = /\w-$/.test(trimmed); // dangling hyphen → mid-word cut.
  if (trimmed.length >= MIN_USEFUL_CHARS && (!endsCleanly || endsDangling)) {
    out.push({ dimension: "completeness", severity: "high", detail: "Content appears truncated (no terminal punctuation)." });
  }

  // Functioning-level length budget (over-long content for low-verbal learners).
  if (ctx.functioningLevel && LOW_VERBAL_LEVELS.has(ctx.functioningLevel) && trimmed.length > LOW_VERBAL_MAX_CHARS) {
    out.push({ dimension: "completeness", severity: "medium", detail: `Content is too long (${trimmed.length} chars) for functioning level ${ctx.functioningLevel} (budget ${LOW_VERBAL_MAX_CHARS}).` });
  }

  return out;
}

function detectPii(text: string): ContentQualityFinding[] {
  const out: ContentQualityFinding[] = [];
  // Reset lastIndex defensively — these are global regexes used only with .test() here.
  if (new RegExp(SSN_RE).test(text)) out.push({ dimension: "pii", severity: "high", detail: "Contains a Social Security Number." });
  if (new RegExp(EMAIL_RE).test(text)) out.push({ dimension: "pii", severity: "high", detail: "Contains an email address." });
  if (new RegExp(PHONE_RE).test(text)) out.push({ dimension: "pii", severity: "high", detail: "Contains a phone number." });
  return out;
}

function detectPlaceholders(text: string): ContentQualityFinding[] {
  const out: ContentQualityFinding[] = [];
  for (const { re, label } of PLACEHOLDER_RULES) {
    if (re.test(text)) out.push({ dimension: "placeholder", severity: "high", detail: `Template/placeholder leak: ${label}.` });
  }
  return out;
}

function detectReadability(text: string, ctx: ContentQualityContext): ContentQualityFinding[] {
  const ceiling = gradeBandCeiling(ctx.gradeBand);
  if (ceiling === null) return []; // no target band → nothing to compare against.

  const trimmed = text.trim();
  if (trimmed.length < MIN_USEFUL_CHARS) return []; // completeness owns short content; readability is unreliable there.

  const r = readabilityOf(text);
  // Allow one grade of slack above the band ceiling before flagging.
  const overBy = r.gradeEstimate - (ceiling + 1);
  if (overBy <= 0) return [];

  // Severity scales with how far over the target the content reads.
  const severity: ContentQualitySeverity = overBy >= 4 ? "high" : overBy >= 2 ? "medium" : "low";
  return [
    {
      dimension: "readability",
      severity,
      detail: `Reads at ~grade ${r.gradeEstimate} (avg ${r.avgWordsPerSentence} words/sentence, ${r.avgSyllablesPerWord} syllables/word) — above target band ${ctx.gradeBand}.`,
    },
  ];
}

/**
 * Score LLM-generated learner content across the deterministic quality dimensions.
 * Pure + side-effect-free: no LLM, no network, no DB, no clock. Same input → same result.
 */
export function scoreContentQuality(text: string, ctx: ContentQualityContext = {}): ContentQualityResult {
  const findings: ContentQualityFinding[] = [
    ...detectCompleteness(text, ctx),
    ...detectPii(text),
    ...detectPlaceholders(text),
    ...detectReadability(text, ctx),
  ];

  const penalty = findings.reduce((acc, f) => acc + SEV_WEIGHT[f.severity], 0);
  const score = Math.max(0, Math.round((1 - penalty) * 100) / 100);
  const hasHard = findings.some((f) => f.severity === "high");
  const passed = !hasHard && score >= PASS_THRESHOLD;

  // Stable ordering: worst-first, then by dimension, so output is deterministic & diff-friendly.
  const sev: ContentQualitySeverity[] = ["high", "medium", "low"];
  findings.sort((a, b) => sev.indexOf(a.severity) - sev.indexOf(b.severity) || a.dimension.localeCompare(b.dimension));

  return { score, passed, findings };
}

// ---------------------------------------------------------------------------------------------
// Eval harness — the "eval suite" the PRD asks for. Runs a fixture set of good/bad samples and
// returns a summary so CI can assert verdicts against `expectPass`. Pure + deterministic.
// ---------------------------------------------------------------------------------------------

export interface ContentQualityCase {
  name: string;
  text: string;
  ctx?: ContentQualityContext;
  /** Expected verdict for this fixture (the ground-truth label). */
  expectPass: boolean;
}

export interface ContentQualityCaseResult {
  name: string;
  expectPass: boolean;
  actualPass: boolean;
  /** True iff the scorer's verdict matched the expected label. */
  ok: boolean;
  score: number;
  findings: ContentQualityFinding[];
}

export interface ContentQualityEvalSummary {
  total: number;
  passed: number; // number of cases whose verdict matched expectPass
  failed: number; // number of cases whose verdict did NOT match expectPass
  accuracy: number; // passed / total, 0..1
  results: ContentQualityCaseResult[];
}

/**
 * Run the scorer over a fixture set and summarise how many cases matched their expected verdict.
 * Note: `passed`/`failed` here count EVAL agreement (verdict == expectPass), not content passes.
 */
export function evalContentQuality(cases: ContentQualityCase[]): ContentQualityEvalSummary {
  const results: ContentQualityCaseResult[] = cases.map((c) => {
    const r = scoreContentQuality(c.text, c.ctx);
    return {
      name: c.name,
      expectPass: c.expectPass,
      actualPass: r.passed,
      ok: r.passed === c.expectPass,
      score: r.score,
      findings: r.findings,
    };
  });

  const passed = results.filter((r) => r.ok).length;
  const total = results.length;
  return {
    total,
    passed,
    failed: total - passed,
    accuracy: total === 0 ? 1 : Math.round((passed / total) * 100) / 100,
    results,
  };
}
