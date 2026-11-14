/**
 * B10 — the VERSIONED assessed-code receipt shared by tutor-svc (which runs
 * the learner's program in the sandboxed runner and issues the receipt) and
 * learning-svc (which scores a PIXEL-CODE item from it).
 *
 * Execution output alone is never correctness. The receipt records, for
 * every DECLARED test case, what the program was given and what it did; the
 * scorer compares the recorded `actual` output with the item's server-side
 * expectation itself (it never trusts the runner's `passed` flag alone), and
 * the receipt is bound to the (tenant, learner, session, step, item key,
 * item version) it was issued for, so it cannot be replayed against another
 * task.
 *
 * `digest` is a deterministic SHA-256 over every input and output in a fixed
 * field order (never object-key order), so both sides compute the same value
 * for the same receipt and a tampered field changes it. The receipt travels
 * only over the authenticated internal service channel; the digest is an
 * INTEGRITY check, not a signature.
 */
import { createHash } from "node:crypto";

export const CODE_RUN_RECEIPT_VERSION = "code-run-receipt@v1";

export const CODE_RUN_LANGUAGES = ["python", "javascript"] as const;
export type CodeRunLanguage = (typeof CODE_RUN_LANGUAGES)[number];

/** Bounds mirrored from the tutor-svc runner (source 8192 / stdin 2048). */
export const CODE_RUN_MAX_SOURCE_CHARS = 8_192;
export const CODE_RUN_MAX_STDIN_CHARS = 2_048;
export const CODE_RUN_MAX_CASES = 20;
export const CODE_RUN_MAX_EXPECTED_CHARS = 8_192;
export const CODE_RUN_MAX_CASE_ID_CHARS = 64;

export interface CodeRunBinding {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  stepId: string;
  itemKey: string;
  itemVersion: number;
}

/** A test case as the item's server-side answer key declares it. */
export interface CodeRunDeclaredCase {
  caseId: string;
  stdin: string;
  expectedStdout?: string;
  expectedTokens?: string[];
}

export type CodeRunExpectation =
  | { kind: "stdout"; value: string }
  | { kind: "tokens"; value: string[] };

export interface CodeRunCaseResult {
  caseId: string;
  stdin: string;
  expected: CodeRunExpectation;
  /** Program stdout, clipped by the runner. */
  actual: string;
  /** Program stderr excerpt (first 512 chars), for the learner's feedback only. */
  stderr: string;
  passed: boolean;
  timedOut: boolean;
  exitCode: number | null;
}

export interface CodeRunReceipt {
  receiptId: string;
  receiptVersion: typeof CODE_RUN_RECEIPT_VERSION;
  runnerVersion: string;
  language: CodeRunLanguage;
  /** sha256 of the exact program source that ran. */
  sourceDigest: string;
  binding: CodeRunBinding;
  cases: CodeRunCaseResult[];
  digest: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const nonEmptyString = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function codeRunSourceDigest(source: string): string {
  return sha256Hex(source);
}

export function isCodeRunLanguage(v: unknown): v is CodeRunLanguage {
  return typeof v === "string" && (CODE_RUN_LANGUAGES as readonly string[]).includes(v);
}

/**
 * Validate one declared case. Exactly one of expectedStdout / expectedTokens
 * must be present; stdin defaults to "". Null when the shape is unusable.
 */
export function normalizeDeclaredCase(raw: unknown): CodeRunDeclaredCase | null {
  if (!isRecord(raw)) return null;
  if (!nonEmptyString(raw.caseId, CODE_RUN_MAX_CASE_ID_CHARS)) return null;
  const stdin = raw.stdin === undefined || raw.stdin === null ? "" : raw.stdin;
  if (typeof stdin !== "string" || stdin.length > CODE_RUN_MAX_STDIN_CHARS) return null;
  const hasStdout = raw.expectedStdout !== undefined && raw.expectedStdout !== null;
  const hasTokens = raw.expectedTokens !== undefined && raw.expectedTokens !== null;
  if (hasStdout === hasTokens) return null;
  if (hasStdout) {
    if (typeof raw.expectedStdout !== "string" || raw.expectedStdout.length > CODE_RUN_MAX_EXPECTED_CHARS) return null;
    return { caseId: raw.caseId, stdin, expectedStdout: raw.expectedStdout };
  }
  const tokens = raw.expectedTokens;
  if (!Array.isArray(tokens) || tokens.length === 0 || tokens.length > 256) return null;
  if (!tokens.every((t) => typeof t === "string" && t.length > 0 && t.length <= 256)) return null;
  return { caseId: raw.caseId, stdin, expectedTokens: tokens as string[] };
}

/** Validate a declared case list: non-empty, bounded, unique case ids. */
export function normalizeDeclaredCases(raw: unknown): CodeRunDeclaredCase[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > CODE_RUN_MAX_CASES) return null;
  const out: CodeRunDeclaredCase[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const c = normalizeDeclaredCase(r);
    if (!c || seen.has(c.caseId)) return null;
    seen.add(c.caseId);
    out.push(c);
  }
  return out;
}

export function expectationOf(c: CodeRunDeclaredCase): CodeRunExpectation {
  return c.expectedTokens ? { kind: "tokens", value: c.expectedTokens } : { kind: "stdout", value: c.expectedStdout ?? "" };
}

/** Line-wise normalization: CRLF → LF, trailing whitespace per line and trailing blank lines dropped. */
export function normalizeStdout(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n+$/g, "");
}

export function tokenizeOutput(text: string): string[] {
  return text.split(/\s+/).filter((t) => t.length > 0);
}

/** The ONE comparison rule both services apply to a case's recorded output. */
export function outputMatches(expected: CodeRunExpectation, actual: string): boolean {
  if (expected.kind === "stdout") return normalizeStdout(actual) === normalizeStdout(expected.value);
  const got = tokenizeOutput(actual);
  return got.length === expected.value.length && got.every((t, i) => t === expected.value[i]);
}

function expectationEquals(a: CodeRunExpectation, b: CodeRunExpectation): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "stdout") return a.value === (b as { value: string }).value;
  const bv = (b as { value: string[] }).value;
  return a.value.length === bv.length && a.value.every((t, i) => t === bv[i]);
}

/** True when the receipt case records the expectation the declared case carries. */
export function caseMatchesDeclaration(result: CodeRunCaseResult, declared: CodeRunDeclaredCase): boolean {
  return result.caseId === declared.caseId && result.stdin === declared.stdin && expectationEquals(result.expected, expectationOf(declared));
}

function canonicalReceiptFields(r: Omit<CodeRunReceipt, "digest">): unknown[] {
  return [
    r.receiptVersion,
    r.receiptId,
    r.runnerVersion,
    r.language,
    r.sourceDigest,
    [r.binding.tenantId, r.binding.learnerId, r.binding.sessionId, r.binding.stepId, r.binding.itemKey, r.binding.itemVersion],
    r.cases.map((c) => [c.caseId, c.stdin, c.expected.kind, c.expected.value, c.actual, c.stderr, c.passed, c.timedOut, c.exitCode]),
  ];
}

export function computeCodeRunReceiptDigest(r: Omit<CodeRunReceipt, "digest">): string {
  return sha256Hex(JSON.stringify(canonicalReceiptFields(r)));
}

export function buildCodeRunReceipt(input: {
  receiptId: string;
  runnerVersion: string;
  language: CodeRunLanguage;
  source: string;
  binding: CodeRunBinding;
  cases: CodeRunCaseResult[];
}): CodeRunReceipt {
  const body: Omit<CodeRunReceipt, "digest"> = {
    receiptId: input.receiptId,
    receiptVersion: CODE_RUN_RECEIPT_VERSION,
    runnerVersion: input.runnerVersion,
    language: input.language,
    sourceDigest: codeRunSourceDigest(input.source),
    binding: { ...input.binding },
    cases: input.cases.map((c) => ({ ...c, expected: { ...c.expected } as CodeRunExpectation })),
  };
  return { ...body, digest: computeCodeRunReceiptDigest(body) };
}

export function parseCodeRunBinding(raw: unknown): CodeRunBinding | null {
  if (!isRecord(raw)) return null;
  const { tenantId, learnerId, sessionId, stepId, itemKey, itemVersion } = raw;
  if (![tenantId, learnerId, sessionId, stepId, itemKey].every((v) => nonEmptyString(v, 200))) return null;
  if (typeof itemVersion !== "number" || !Number.isInteger(itemVersion) || itemVersion < 0) return null;
  return {
    tenantId: tenantId as string,
    learnerId: learnerId as string,
    sessionId: sessionId as string,
    stepId: stepId as string,
    itemKey: itemKey as string,
    itemVersion,
  };
}

function parseExpectation(raw: unknown): CodeRunExpectation | null {
  if (!isRecord(raw)) return null;
  if (raw.kind === "stdout" && typeof raw.value === "string") return { kind: "stdout", value: raw.value };
  if (raw.kind === "tokens" && Array.isArray(raw.value) && raw.value.every((t) => typeof t === "string")) {
    return { kind: "tokens", value: raw.value as string[] };
  }
  return null;
}

function parseCaseResult(raw: unknown): CodeRunCaseResult | null {
  if (!isRecord(raw)) return null;
  const expected = parseExpectation(raw.expected);
  if (!expected) return null;
  if (!nonEmptyString(raw.caseId, CODE_RUN_MAX_CASE_ID_CHARS)) return null;
  if (typeof raw.stdin !== "string" || typeof raw.actual !== "string" || typeof raw.stderr !== "string") return null;
  if (typeof raw.passed !== "boolean" || typeof raw.timedOut !== "boolean") return null;
  if (raw.exitCode !== null && (typeof raw.exitCode !== "number" || !Number.isInteger(raw.exitCode))) return null;
  return {
    caseId: raw.caseId,
    stdin: raw.stdin,
    expected,
    actual: raw.actual,
    stderr: raw.stderr,
    passed: raw.passed,
    timedOut: raw.timedOut,
    exitCode: raw.exitCode as number | null,
  };
}

/**
 * Shape-validate a receipt AND recompute its digest. Null when the shape is
 * wrong, the version is unknown, or the digest does not match its content.
 */
export function parseCodeRunReceipt(raw: unknown): CodeRunReceipt | null {
  if (!isRecord(raw)) return null;
  if (raw.receiptVersion !== CODE_RUN_RECEIPT_VERSION) return null;
  if (!nonEmptyString(raw.receiptId, 128) || !nonEmptyString(raw.runnerVersion, 80)) return null;
  if (!isCodeRunLanguage(raw.language)) return null;
  if (typeof raw.sourceDigest !== "string" || !/^[0-9a-f]{64}$/.test(raw.sourceDigest)) return null;
  if (typeof raw.digest !== "string" || !/^[0-9a-f]{64}$/.test(raw.digest)) return null;
  const binding = parseCodeRunBinding(raw.binding);
  if (!binding) return null;
  if (!Array.isArray(raw.cases) || raw.cases.length === 0 || raw.cases.length > CODE_RUN_MAX_CASES) return null;
  const cases: CodeRunCaseResult[] = [];
  for (const c of raw.cases) {
    const parsed = parseCaseResult(c);
    if (!parsed) return null;
    cases.push(parsed);
  }
  const body: Omit<CodeRunReceipt, "digest"> = {
    receiptId: raw.receiptId,
    receiptVersion: CODE_RUN_RECEIPT_VERSION,
    runnerVersion: raw.runnerVersion,
    language: raw.language,
    sourceDigest: raw.sourceDigest,
    binding,
    cases,
  };
  if (computeCodeRunReceiptDigest(body) !== raw.digest) return null;
  return { ...body, digest: raw.digest };
}

export function codeRunBindingEquals(a: CodeRunBinding, b: CodeRunBinding): boolean {
  return (
    a.tenantId === b.tenantId &&
    a.learnerId === b.learnerId &&
    a.sessionId === b.sessionId &&
    a.stepId === b.stepId &&
    a.itemKey === b.itemKey &&
    a.itemVersion === b.itemVersion
  );
}

/**
 * Judge a verified receipt against the item's declared cases. The verdict is
 * recomputed from the recorded outputs here — the runner's own `passed`
 * flags are cross-checked, never trusted alone.
 *
 *   all declared cases present, none timed out, every output matches → "correct"
 *   any declared case's recorded output does not match (a definite miss
 *   outranks a timeout elsewhere)                                       → "incorrect"
 *   otherwise any declared case timed out                               → "inconclusive"
 *   a declared case is missing, mis-declared, or a `passed` flag lies   → "malformed"
 */
export function judgeCodeRunReceipt(
  receipt: CodeRunReceipt,
  declared: CodeRunDeclaredCase[],
): "correct" | "incorrect" | "inconclusive" | "malformed" {
  const byId = new Map(receipt.cases.map((c) => [c.caseId, c] as const));
  let anyFailed = false;
  let anyTimedOut = false;
  for (const d of declared) {
    const c = byId.get(d.caseId);
    if (!c || !caseMatchesDeclaration(c, d)) return "malformed";
    if (c.timedOut) {
      if (c.passed) return "malformed";
      anyTimedOut = true;
      continue;
    }
    const matches = outputMatches(c.expected, c.actual);
    if (matches !== c.passed) return "malformed";
    if (!matches) anyFailed = true;
  }
  if (anyFailed) return "incorrect";
  if (anyTimedOut) return "inconclusive";
  return "correct";
}
