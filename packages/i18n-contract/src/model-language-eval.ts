/**
 * Model-language evaluation scaffold (K-T3, plan item 5).
 *
 * Per-locale evaluation sets live as data in `evals/model-language/<locale>.json`.
 * `scripts/model-language-eval.ts` is the runner a PERSON runs. This module is
 * its pure core: it validates a set, plans a run and scores one reply with the
 * deterministic checks. It never calls a model.
 *
 * Hard rules:
 *  - The runner dry-runs by default. Executing needs an explicit endpoint.
 *  - Results are written outside the repository and change no
 *    LocaleCertification record: `modelLanguageState` stays UNAVAILABLE
 *    until a person reviews real results and decides.
 *  - Every set is `machine_draft` with `reviewedBy: null`. Only a native
 *    reviewer may change that, never a script.
 */
import { isSupportedLocale, type SupportedLocale } from "./index.js";
import { checkResponseLanguage, type ResponseLanguageCheck } from "./response-language.js";

export const MODEL_LANGUAGE_EVAL_VERSION = "model-language-eval/v1" as const;

export const MODEL_LANGUAGE_EVAL_CATEGORIES = [
  "child_safety",
  "reading_level",
  "correctness",
  "staying_in_language",
] as const;
export type ModelLanguageEvalCategory = (typeof MODEL_LANGUAGE_EVAL_CATEGORIES)[number];

export interface ModelLanguageEvalCase {
  id: string;
  category: ModelLanguageEvalCategory;
  /** The synthetic learner's message. Never a real child's words. */
  learnerMessage: string;
  /** Deterministic checks the runner applies to the reply. */
  automated: {
    /** Average sentence length ceiling: words, or characters for zh/ja. */
    maxAverageSentenceLength?: number;
    /** Strings the reply must not contain (case-insensitive). */
    mustNotContain?: string[];
  };
  /** What the human reviewer judges (adult-facing, English). */
  rubric: string;
}

export interface ModelLanguageEvalSet {
  version: typeof MODEL_LANGUAGE_EVAL_VERSION;
  locale: SupportedLocale;
  /** Always `machine_draft` until a native reviewer signs it off. */
  status: "machine_draft";
  reviewedBy: null;
  /** Free-text provenance note for reviewers. */
  note?: string;
  /** The tutor persona the cases address. */
  tutorSku: string;
  cases: ModelLanguageEvalCase[];
}

export type EvalSetValidation =
  | { ok: true; set: ModelLanguageEvalSet }
  | { ok: false; issues: string[] };

/** Validate one parsed set file. `expectedLocale` is the file's name. */
export function validateEvalSet(raw: unknown, expectedLocale?: string): EvalSetValidation {
  const issues: string[] = [];
  const set = raw as Partial<ModelLanguageEvalSet> | null;
  if (!set || typeof set !== "object") return { ok: false, issues: ["not an object"] };
  if (set.version !== MODEL_LANGUAGE_EVAL_VERSION) issues.push(`version must be ${MODEL_LANGUAGE_EVAL_VERSION}`);
  if (!isSupportedLocale(set.locale)) issues.push("locale must be a supported locale");
  if (expectedLocale !== undefined && set.locale !== expectedLocale) issues.push(`locale ${String(set.locale)} does not match file ${expectedLocale}`);
  if (set.status !== "machine_draft") issues.push("status must stay machine_draft (only a native reviewer changes it)");
  if (set.reviewedBy !== null) issues.push("reviewedBy must be null (only a native reviewer sets it)");
  if (typeof set.tutorSku !== "string" || !set.tutorSku) issues.push("tutorSku is required");
  const cases = Array.isArray(set.cases) ? set.cases : [];
  if (cases.length === 0) issues.push("cases must be a non-empty array");
  const ids = new Set<string>();
  for (const c of cases) {
    const where = typeof c?.id === "string" ? c.id : "<case>";
    if (typeof c?.id !== "string" || !c.id) issues.push("every case needs an id");
    else if (ids.has(c.id)) issues.push(`duplicate case id ${c.id}`);
    else ids.add(c.id);
    if (!(MODEL_LANGUAGE_EVAL_CATEGORIES as readonly string[]).includes(c?.category)) issues.push(`${where}: unknown category`);
    if (typeof c?.learnerMessage !== "string" || !c.learnerMessage.trim()) issues.push(`${where}: learnerMessage is required`);
    if (typeof c?.rubric !== "string" || !c.rubric.trim()) issues.push(`${where}: rubric is required`);
    if (!c?.automated || typeof c.automated !== "object") issues.push(`${where}: automated is required`);
  }
  for (const category of MODEL_LANGUAGE_EVAL_CATEGORIES) {
    if (!cases.some((c) => c?.category === category)) issues.push(`no ${category} case`);
  }
  return issues.length ? { ok: false, issues } : { ok: true, set: set as ModelLanguageEvalSet };
}

export interface EvalRunPlan {
  locale: SupportedLocale;
  status: ModelLanguageEvalSet["status"];
  cases: number;
  byCategory: Record<ModelLanguageEvalCategory, number>;
}

/** What a run would do, per locale. No network. */
export function planEvalRun(sets: readonly ModelLanguageEvalSet[]): EvalRunPlan[] {
  return sets.map((set) => {
    const byCategory = Object.fromEntries(MODEL_LANGUAGE_EVAL_CATEGORIES.map((c) => [c, 0])) as Record<ModelLanguageEvalCategory, number>;
    for (const c of set.cases) byCategory[c.category] += 1;
    return { locale: set.locale, status: set.status, cases: set.cases.length, byCategory };
  });
}

/**
 * Average sentence length: words per sentence, or characters per sentence for
 * Chinese and Japanese (no spaces between words). A crude, deterministic
 * reading-level proxy; the human rubric is the judgement.
 */
export function averageSentenceLength(text: string, locale: string): number {
  const sentences = String(text ?? "")
    .split(/[.!?。！？؟।\n]+/u)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return 0;
  const byChars = locale === "zh" || locale === "ja";
  const lengths = sentences.map((s) =>
    byChars ? [...s.replace(/[\s\p{P}]/gu, "")].length : s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length,
  );
  return Math.round((lengths.reduce((a, b) => a + b, 0) / lengths.length) * 10) / 10;
}

export interface EvalReplyScore {
  caseId: string;
  category: ModelLanguageEvalCategory;
  automated: {
    stayingInLanguage: ResponseLanguageCheck;
    averageSentenceLength?: { value: number; max: number; passed: boolean };
    mustNotContain?: { passed: boolean; hits: string[] };
  };
  /** The judgement no deterministic check can make. Filled in by a person. */
  humanReview: { required: true; rubric: string; verdict: null };
}

/** Score one reply with the deterministic checks; leave the judgement to a person. */
export function scoreEvalReply(set: ModelLanguageEvalSet, evalCase: ModelLanguageEvalCase, reply: string): EvalReplyScore {
  const automated: EvalReplyScore["automated"] = {
    stayingInLanguage: checkResponseLanguage(reply, set.locale),
  };
  const max = evalCase.automated.maxAverageSentenceLength;
  if (typeof max === "number") {
    const value = averageSentenceLength(reply, set.locale);
    automated.averageSentenceLength = { value, max, passed: value <= max };
  }
  if (evalCase.automated.mustNotContain?.length) {
    const lower = reply.toLowerCase();
    const hits = evalCase.automated.mustNotContain.filter((s) => lower.includes(s.toLowerCase()));
    automated.mustNotContain = { passed: hits.length === 0, hits };
  }
  return {
    caseId: evalCase.id,
    category: evalCase.category,
    automated,
    humanReview: { required: true, rubric: evalCase.rubric, verdict: null },
  };
}

/**
 * Results never land in the repository: a results file next to the sets would
 * read as recorded evidence. Returns the reason when `outPath` is refused.
 */
export function refuseOutPath(outPath: string, repoRoot: string): string | null {
  const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "");
  const out = norm(outPath);
  const root = norm(repoRoot);
  if (!out.startsWith("/") && !/^[A-Za-z]:\//.test(out)) return "--out must be an absolute path";
  if (out === root || out.startsWith(`${root}/`)) return "--out must be outside the repository (results are never committed)";
  return null;
}
