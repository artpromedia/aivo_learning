/**
 * CR-B — the scoped practice runner for the Pixel coding workspace.
 *
 *   POST /api/learning/lesson-shell/:sessionId/practice-run
 *     { stepId, binding, code, runToken, revision?, language? }
 *
 * A learner runs the program in their editor and reads what it printed. It
 * is practice and nothing else:
 *
 *   - NEVER ASSESSED. The handler writes no attempt, no verdict, no item
 *     response, no item statistic, no mastery and no stars, and it emits no
 *     shell event. The only row it touches is the rate-limit counter. The
 *     session row is read, never locked and never written.
 *   - NO PRIVATE TESTS. The item's declared test cases are never selected
 *     on this path: the one thing read from the item's server-side key is
 *     the name of its language, projected in SQL. The runner is sent the
 *     program and the input the served task already shows the learner, with
 *     no test case and no expectation, so the response has no pass/fail and
 *     no expected output to infer a hidden case from.
 *   - NOT A RECEIPT. The result has no receipt id and no receipt digest. An
 *     assessed submission still goes through `POST …/answer`, which obtains
 *     its own receipt from the runner for the program it was sent; nothing
 *     returned here can be presented to it.
 *   - BOUND TO ONE PROGRAM. The response echoes the caller's `runToken` and
 *     `revision` and carries the digest of the exact source that ran, so a
 *     client drops a late result for an older edit. Every refusal after the
 *     body is read carries the `runToken` too.
 *
 * Authorization, the cursor check and the task binding are the draft
 * route's: the session's learner (or an adult who may write for them), the
 * current step only, and the item version and plan the step is served
 * under now.
 *
 * Execution reuses the assessed runner (tutor-svc's sandboxed subprocess
 * runner) and its limits; see `code-run-client.ts`. When no runner is
 * configured, or it refuses or cannot be reached, the answer is a typed 503
 * and the client keeps its unscored "predict the output" activity.
 *
 * The program and its output are learner content: no log line here carries
 * them, the run token or a digest. Ids, sizes, the status and durations only.
 */
import { and, eq, sql } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import { domainItems, lessonSessions } from "@aivo/db";
import { learnerWorkBindingSchema, type LearnerWorkBinding, type LessonShellState, type Step } from "@aivo/lesson-shell";
import { consumeLocalRateLimit, consumeRateLimit, rateLimitHeaders, type RateLimitDecision } from "@aivo/rate-limit";
import { CODE_RUN_MAX_SOURCE_CHARS, CODE_RUN_MAX_STDIN_CHARS, codeRunSourceDigest, isCodeRunLanguage, type CodeRunLanguage } from "@aivo/security";
import { learningRouteLog } from "../lib/route-log.js";
import { readDiscoveryRelease, sessionMatchesRelease } from "./discovery-release.js";
import { requireLearnerAccess } from "../lib/tenant.js";
import { defaultCodeRunnerClient, type CodeRunnerClient, type PracticeRunOutcome } from "./code-run-client.js";
import { PIXEL_CODE_SCHEMA } from "./domain-scorers.js";
import { checkLearnerWorkBinding, learnerWorkContext } from "./learner-work.js";

/** The assessed runner's source bound (8,192 characters). */
export const PRACTICE_RUN_MAX_SOURCE_CHARS = CODE_RUN_MAX_SOURCE_CHARS;
/**
 * Each stream as returned to the client. The runner already clips each
 * stream at 8,192 bytes and says so; this is the same bound applied again
 * here, so a result is bounded whatever the runner sent.
 */
export const PRACTICE_RUN_MAX_STREAM_CHARS = 8_192;
/** Runs per session, and per learner across sessions, in the window. */
export const PRACTICE_RUN_SESSION_RATE = { scope: "lesson-shell:practice-run:session", burst: 20, windowSeconds: 60 } as const;
export const PRACTICE_RUN_LEARNER_RATE = { scope: "lesson-shell:practice-run:learner", burst: 120, windowSeconds: 600 } as const;

export interface PracticeRunRequest {
  stepId: string;
  binding: LearnerWorkBinding;
  /** The program as it stands in the editor. Its size is checked apart (413). */
  code: string;
  /** The caller's own id for this run, echoed back unchanged. */
  runToken: string;
  /** The caller's editor revision for `code`, echoed back unchanged. */
  revision?: number;
  /** Used only when the task itself declares no language. */
  language?: CodeRunLanguage;
}

const REQUEST_KEYS = new Set(["stepId", "binding", "code", "runToken", "revision", "language"]);
const RUN_TOKEN = /^[A-Za-z0-9._:-]{1,128}$/;

type Issue = { path: Array<string | number>; message: string };

/**
 * Strict request read (unknown keys are refused, as on the draft route).
 * Issues name a path and a rule and never repeat the value that was refused.
 */
export function parsePracticeRunRequest(raw: unknown): { ok: true; data: PracticeRunRequest } | { ok: false; issues: Issue[] } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, issues: [{ path: [], message: "body must be an object" }] };
  const body = raw as Record<string, unknown>;
  const issues: Issue[] = [];
  if (Object.keys(body).some((key) => !REQUEST_KEYS.has(key))) issues.push({ path: [], message: "unrecognized key" });
  if (typeof body.stepId !== "string" || body.stepId.length === 0 || body.stepId.length > 200) issues.push({ path: ["stepId"], message: "stepId is a string of 1 to 200 characters" });
  const binding = learnerWorkBindingSchema.safeParse(body.binding);
  if (!binding.success) for (const i of binding.error.issues) issues.push({ path: ["binding", ...i.path], message: i.message });
  if (typeof body.code !== "string") issues.push({ path: ["code"], message: "code is a string" });
  if (typeof body.runToken !== "string" || !RUN_TOKEN.test(body.runToken)) issues.push({ path: ["runToken"], message: "runToken is 1 to 128 characters of A-Z a-z 0-9 . _ : -" });
  if (body.revision !== undefined && (typeof body.revision !== "number" || !Number.isInteger(body.revision) || body.revision < 0)) {
    issues.push({ path: ["revision"], message: "revision is a non-negative integer" });
  }
  if (body.language !== undefined && !isCodeRunLanguage(body.language)) issues.push({ path: ["language"], message: "language is python or javascript" });
  if (issues.length > 0 || !binding.success) return { ok: false, issues };
  return {
    ok: true,
    data: {
      stepId: body.stepId as string,
      binding: binding.data,
      code: body.code as string,
      runToken: body.runToken as string,
      ...(body.revision !== undefined ? { revision: body.revision as number } : {}),
      ...(body.language !== undefined ? { language: body.language as CodeRunLanguage } : {}),
    },
  };
}

export type PracticeRunStatus = "ok" | "error" | "timeout";

interface ShellView {
  lesson: { steps: Step[] };
  state: LessonShellState;
}

const shellOf = (row: { sessionData: unknown }): ShellView | null =>
  ((row.sessionData as { lessonShell?: ShellView } | null)?.lessonShell ?? null);

/**
 * The example input the served task shows the learner. The PIXEL-CODE@v1
 * payload a client renders is `{ program?, goal?, execution? }`: it shows a
 * program and what it printed, and no input. So a practice run is given
 * none. If the payload contract gains a visible input, this is the one
 * place that reads it; it must never be read from the item's key.
 */
function visibleExampleInput(_step: Step): string | null {
  return null;
}

/** Keep at most `max` UTF-16 units, never half of a surrogate pair. */
function clipStream(text: string, max: number): { text: string; clipped: boolean } {
  if (text.length <= max) return { text, clipped: false };
  let end = max;
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return { text: text.slice(0, end), clipped: true };
}

interface RunnerResult {
  language: CodeRunLanguage;
  sourceDigest: string;
  runnerVersion: string;
  stdout: string;
  stderr: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
  timedOut: boolean;
  exitCode: number | null;
  durationMs: number | null;
}

/**
 * Read a runner result strictly and bind it to the program that was sent:
 * a result for other source, another language or another learner, session
 * or step is refused, like an assessed receipt bound to another task.
 */
function readRunnerResult(
  raw: unknown,
  expected: { language: CodeRunLanguage; sourceDigest: string; scope: { tenantId: string; learnerId: string; sessionId: string; stepId: string } },
): RunnerResult | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.language !== expected.language || r.sourceDigest !== expected.sourceDigest) return null;
  const scope = r.scope as Record<string, unknown> | null | undefined;
  if (
    !scope ||
    scope.tenantId !== expected.scope.tenantId ||
    scope.learnerId !== expected.scope.learnerId ||
    scope.sessionId !== expected.scope.sessionId ||
    scope.stepId !== expected.scope.stepId
  ) {
    return null;
  }
  if (typeof r.stdout !== "string" || typeof r.stderr !== "string") return null;
  if (typeof r.timedOut !== "boolean") return null;
  if (r.exitCode !== null && (typeof r.exitCode !== "number" || !Number.isInteger(r.exitCode))) return null;
  if (typeof r.runnerVersion !== "string" || r.runnerVersion.length === 0 || r.runnerVersion.length > 80) return null;
  return {
    language: expected.language,
    sourceDigest: expected.sourceDigest,
    runnerVersion: r.runnerVersion,
    stdout: r.stdout,
    stderr: r.stderr,
    stdoutTruncated: r.stdoutTruncated === true,
    stderrTruncated: r.stderrTruncated === true,
    timedOut: r.timedOut,
    exitCode: r.exitCode as number | null,
    durationMs: typeof r.durationMs === "number" && Number.isFinite(r.durationMs) && r.durationMs >= 0 ? Math.round(r.durationMs) : null,
  };
}

const UNAVAILABLE_REASONS = {
  code_runner_not_configured: "not_configured",
  code_runner_unavailable: "runner_unavailable",
  code_runner_unreachable: "runner_unreachable",
  code_runner_rejected: "runner_rejected",
} as const;
type UnavailableReason = (typeof UNAVAILABLE_REASONS)[keyof typeof UNAVAILABLE_REASONS] | "runner_result_invalid";

/**
 * One request against the distributed bucket. When the bucket itself cannot
 * be reached the request is metered by this replica's own bucket instead,
 * so a database blip never opens the runner to an unmetered loop.
 */
async function consume(db: any, opts: { scope: string; burst: number; windowSeconds: number; subject: string }): Promise<RateLimitDecision> {
  try {
    return await consumeRateLimit(db, opts);
  } catch {
    return consumeLocalRateLimit(opts);
  }
}

export interface PracticeRunDeps {
  /** The runner client (tests); default: the process-wide client the answer route uses. */
  codeRunner?: CodeRunnerClient;
}

export async function handlePracticeRun(db: any, request: FastifyRequest, reply: FastifyReply, deps: PracticeRunDeps = {}): Promise<unknown> {
  const { sessionId } = request.params as { sessionId: string };
  const parsed = parsePracticeRunRequest(request.body);
  if (!parsed.ok) return reply.code(400).send({ error: "invalid_practice_run", code: "invalid_practice_run", issues: parsed.issues });
  const body = parsed.data;
  const tie = { runToken: body.runToken, revision: body.revision ?? null };
  if (body.code.length > PRACTICE_RUN_MAX_SOURCE_CHARS) {
    return reply.code(413).send({ error: "source_too_large", code: "source_too_large", retryable: false, maxChars: PRACTICE_RUN_MAX_SOURCE_CHARS, ...tie });
  }
  if (body.code.trim() === "") {
    return reply.code(400).send({ error: "invalid_practice_run", code: "invalid_practice_run", issues: [{ path: ["code"], message: "code is empty" }], ...tie });
  }

  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  if (!row) return reply.code(404).send({ error: "Session not found" });
  const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
  if (!access) return;
  if (!sessionMatchesRelease(await readDiscoveryRelease(db, access.tenantId, row.learnerId), row)) {
    return reply.code(409).send({ error: "discovery_release_changed", state: "missing_brain" });
  }
  const shell = shellOf(row);
  if (!shell) return reply.code(409).send({ error: "not_a_lesson_shell_session", ...tie });

  const state = shell.state;
  const step = shell.lesson.steps[state.stepIndex];
  if (state.completedAt || !step) return reply.code(409).send({ error: "lesson_completed", ...tie });
  if (step.id !== body.stepId) return reply.code(409).send({ error: "stale_cursor", retryable: false, cursorStepId: step.id, ...tie });
  const notAvailable = (reason: "not_a_code_step" | "item_unavailable" | "language_undeclared") =>
    reply.code(409).send({ error: "practice_run_not_available_for_step", code: "practice_run_not_available_for_step", retryable: false, reason, stepId: step.id, ...tie });
  if (step.domainTask?.schema !== PIXEL_CODE_SCHEMA) return notAvailable("not_a_code_step");
  const staleBinding = checkLearnerWorkBinding(
    learnerWorkContext({ sessionId, tenantId: access.tenantId, learnerId: row.learnerId, step, state }),
    body.binding,
  );
  if (staleBinding) return reply.code(staleBinding.status).send({ ...staleBinding.body, ...tie });

  // The language the assessed run uses, so practice runs the same runtime.
  // The key's `tests` are not selected: only the language name leaves the row.
  let declared: unknown = null;
  const ref = step.domainTask.itemRef;
  if (ref) {
    const [item] = await db
      .select({ schema: domainItems.schema, language: sql<string | null>`${domainItems.answerKey} ->> 'language'` })
      .from(domainItems)
      .where(and(eq(domainItems.itemKey, ref.itemKey), eq(domainItems.version, ref.version)))
      .limit(1);
    if (!item || item.schema !== PIXEL_CODE_SCHEMA) return notAvailable("item_unavailable");
    declared = item.language;
  }
  const language: CodeRunLanguage | null = isCodeRunLanguage(declared) ? declared : body.language ?? null;
  if (!language) return notAvailable("language_undeclared");

  for (const limit of [
    { ...PRACTICE_RUN_SESSION_RATE, subject: sessionId },
    { ...PRACTICE_RUN_LEARNER_RATE, subject: row.learnerId as string },
  ]) {
    const decision = await consume(db, limit);
    if (!decision.allowed) {
      for (const [k, v] of Object.entries(rateLimitHeaders(decision))) reply.header(k, v);
      return reply.code(429).send({
        error: "practice_run_rate_limited",
        code: "practice_run_rate_limited",
        retryable: true,
        retryAfterSeconds: decision.retryAfterSeconds,
        ...tie,
      });
    }
  }

  const sourceDigest = codeRunSourceDigest(body.code);
  const exampleInput = visibleExampleInput(step);
  const stdin = (exampleInput ?? "").slice(0, CODE_RUN_MAX_STDIN_CHARS);
  const scope = { tenantId: access.tenantId, learnerId: row.learnerId as string, sessionId, stepId: step.id };
  const logBase = { sessionId, stepId: step.id, tenantId: access.tenantId, learnerId: row.learnerId, language, sourceChars: body.code.length };
  const startedAt = Date.now();

  const unavailable = (reason: UnavailableReason, retryable: boolean) => {
    learningRouteLog.logger.warn(
      { event: "practice_run.unavailable", ...logBase, reason, retryable, elapsedMs: Date.now() - startedAt },
      "practice run not executed (ids, sizes and the reason only; no program text)",
    );
    return reply.code(503).send({
      error: "practice_runner_unavailable",
      code: "practice_runner_unavailable",
      retryable,
      reason,
      sourceDigest,
      ...tie,
    });
  };

  const runner = deps.codeRunner ?? defaultCodeRunnerClient();
  if (!runner.practice) return unavailable("not_configured", false);
  let outcome: PracticeRunOutcome;
  try {
    outcome = await runner.practice({ language, source: body.code, stdin, scope });
  } catch {
    outcome = { ok: false, code: "code_runner_unreachable", retryable: true };
  }
  if (!outcome.ok) return unavailable(UNAVAILABLE_REASONS[outcome.code], outcome.retryable === true);
  const result = readRunnerResult(outcome.result, { language, sourceDigest, scope });
  if (!result) return unavailable("runner_result_invalid", false);

  const stdout = clipStream(result.stdout, PRACTICE_RUN_MAX_STREAM_CHARS);
  const stderr = clipStream(result.stderr, PRACTICE_RUN_MAX_STREAM_CHARS);
  const status: PracticeRunStatus = result.timedOut ? "timeout" : result.exitCode === 0 ? "ok" : "error";
  const stdoutTruncated = result.stdoutTruncated || stdout.clipped;
  const stderrTruncated = result.stderrTruncated || stderr.clipped;
  learningRouteLog.logger.info(
    {
      event: "practice_run.completed",
      ...logBase,
      status,
      exitCode: result.exitCode,
      stdoutChars: stdout.text.length,
      stderrChars: stderr.text.length,
      stdoutTruncated,
      stderrTruncated,
      runDurationMs: result.durationMs,
      elapsedMs: Date.now() - startedAt,
    },
    "practice run finished (ids, sizes, status and durations only; never assessed)",
  );
  return reply.code(200).send({
    ...tie,
    stepId: step.id,
    binding: { itemKey: ref?.itemKey ?? null, itemVersion: ref?.version ?? null, planVersion: body.binding.planVersion },
    sourceDigest,
    language,
    status,
    stdout: stdout.text,
    stderr: stderr.text,
    stdoutTruncated,
    stderrTruncated,
    exitCode: result.exitCode,
    durationMs: result.durationMs,
    exampleInput,
    assessed: false,
    runnerVersion: result.runnerVersion,
  });
}
