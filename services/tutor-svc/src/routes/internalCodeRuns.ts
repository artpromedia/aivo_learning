/**
 * B10 — assessed-code receipts for Pixel (PIXEL-CODE@v1).
 *
 *   POST /api/tutor/internal/code-runs
 *
 * learning-svc owns the item and its SERVER-SIDE answer key (the declared
 * test cases never reach a learner). It sends the learner's program, the
 * declared cases and the task binding here; this route runs every case
 * through the REAL sandboxed runner (agent/domain/code-runner.ts — the same
 * subprocess executor the Pixel agent's run_code tool uses, never a
 * simulation) and returns ONE versioned receipt:
 *
 *   { receiptId, receiptVersion, runnerVersion, language, sourceDigest,
 *     binding, cases: [{ caseId, stdin, expected, actual, stderr, passed,
 *     timedOut, exitCode }], digest }
 *
 * `digest` is deterministic over every input and output (shared
 * @aivo/security assessed-code-receipt contract), so learning-svc verifies
 * the receipt's integrity and binding before it scores — and scores from the
 * recorded outputs itself. Execution output alone is never correctness.
 *
 * Fail-closed: without CODE_RUNNER_MODE=subprocess (or without the
 * interpreter) the route answers 503 `code_runner_unavailable`; it never
 * fabricates a run. Named internal service callers only (the global auth
 * hook maps a valid x-service-token to role "service"); a human bearer token
 * is refused 403 — learners never reach the runner directly.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  CODE_RUN_MAX_SOURCE_CHARS,
  buildCodeRunReceipt,
  expectationOf,
  isCodeRunLanguage,
  normalizeDeclaredCases,
  outputMatches,
  parseCodeRunBinding,
  type CodeRunCaseResult,
} from "@aivo/security";
import { CODE_RUNNER_VERSION, codeRunnerAvailability, runCode } from "../agent/domain/code-runner.js";
import type { DomainToolContext } from "../agent/tools.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

/** Per-case wall clock; the runner's own hard cap (5000 ms) still applies. */
const DEFAULT_CASE_TIME_LIMIT_MS = 2_000;
const MAX_CASE_TIME_LIMIT_MS = 4_000;
const STDERR_EXCERPT_CHARS = 512;

interface RunnerResult {
  error?: string;
  exit_code?: number | null;
  stdout?: string;
  stderr?: string;
  timed_out?: boolean;
}

export type CodeRunsRouteDeps = {
  /** Injectable executor (tests); default: the real sandboxed runner. */
  run?: (args: Record<string, unknown>, ctx: DomainToolContext) => Promise<Record<string, unknown>>;
};

export function registerInternalCodeRunRoutes(app: FastifyInstance, deps: CodeRunsRouteDeps = {}): void {
  const run = deps.run ?? runCode;
  app.post(
    "/api/tutor/internal/code-runs",
    {
      schema: {
        tags: ["internal"],
        operationId: "issueAssessedCodeReceipt",
        summary: "Run declared test cases in the sandboxed runner and issue a versioned receipt (internal)",
        body: LOOSE,
        response: { 200: LOOSE, 403: LOOSE, 422: LOOSE, 503: LOOSE },
      },
    },
    async (request, reply) => {
      const auth = (request as { auth?: { role?: string } }).auth;
      if (auth?.role !== "service") {
        return reply.code(403).send({ error: "assessed code runs are an internal service surface", code: "internal_only" });
      }
      const body = (request.body ?? {}) as Record<string, unknown>;

      const language = body.language;
      if (!isCodeRunLanguage(language)) {
        return reply.code(422).send({ error: "language must be python or javascript", code: "validation", field: "language" });
      }
      const source = body.source;
      if (typeof source !== "string" || source.trim() === "") {
        return reply.code(422).send({ error: "source is required", code: "validation", field: "source" });
      }
      if (source.length > CODE_RUN_MAX_SOURCE_CHARS) {
        return reply.code(422).send({ error: `source too long (max ${CODE_RUN_MAX_SOURCE_CHARS})`, code: "validation", field: "source" });
      }
      const binding = parseCodeRunBinding(body.binding);
      if (!binding) {
        return reply.code(422).send({
          error: "binding { tenantId, learnerId, sessionId, stepId, itemKey, itemVersion } is required",
          code: "validation",
          field: "binding",
        });
      }
      const cases = normalizeDeclaredCases(body.cases);
      if (!cases) {
        return reply.code(422).send({
          error: "cases must be 1-20 unique { caseId, stdin?, expectedStdout | expectedTokens } entries",
          code: "validation",
          field: "cases",
        });
      }
      const limitRaw = body.timeLimitMs;
      const timeLimitMs =
        typeof limitRaw === "number" && Number.isFinite(limitRaw) && limitRaw > 0
          ? Math.min(limitRaw, MAX_CASE_TIME_LIMIT_MS)
          : DEFAULT_CASE_TIME_LIMIT_MS;

      // Fail closed BEFORE any run: no isolation backend → no receipt.
      const availability = codeRunnerAvailability();
      if (!availability.available) {
        return reply.code(503).send({
          error: `code execution unavailable: ${availability.reason}`,
          code: "code_runner_unavailable",
          retryable: false,
        });
      }

      // The runner ignores its context beyond the learner id; the observation
      // is a required field of the tool contract, not of the executor.
      const ctx = { learnerId: binding.learnerId, tenantId: binding.tenantId } as unknown as DomainToolContext;
      const results: CodeRunCaseResult[] = [];
      for (const c of cases) {
        const out = (await run(
          { language, source, stdin: c.stdin, time_limit_ms: timeLimitMs },
          ctx,
        )) as RunnerResult;
        if (typeof out.error === "string") {
          // The runner refused (interpreter missing, scratch dir, spawn
          // failure): that is unavailability, never a failed case.
          return reply.code(503).send({
            error: out.error,
            code: "code_runner_unavailable",
            retryable: /interpreter|scratch|could not start/i.test(out.error),
            caseId: c.caseId,
          });
        }
        const expected = expectationOf(c);
        const actual = typeof out.stdout === "string" ? out.stdout : "";
        const timedOut = out.timed_out === true;
        results.push({
          caseId: c.caseId,
          stdin: c.stdin,
          expected,
          actual,
          stderr: (typeof out.stderr === "string" ? out.stderr : "").slice(0, STDERR_EXCERPT_CHARS),
          passed: !timedOut && outputMatches(expected, actual),
          timedOut,
          exitCode: typeof out.exit_code === "number" ? out.exit_code : null,
        });
      }

      const receipt = buildCodeRunReceipt({
        receiptId: randomUUID(),
        runnerVersion: CODE_RUNNER_VERSION,
        language,
        source,
        binding,
        cases: results,
      });
      request.log.info(
        {
          event: "assessed_code.receipt_issued",
          receiptId: receipt.receiptId,
          language,
          caseCount: results.length,
          passed: results.filter((r) => r.passed).length,
          timedOut: results.filter((r) => r.timedOut).length,
          sessionId: binding.sessionId,
          stepId: binding.stepId,
          itemKey: binding.itemKey,
          itemVersion: binding.itemVersion,
        },
        "assessed code receipt issued (no source or output logged)",
      );
      return reply.code(200).send(receipt);
    },
  );
}
