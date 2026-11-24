/**
 * B10 — the learning-svc side of the assessed-code receipt path.
 *
 * `CodeRunnerClient.run` sends a PIXEL-CODE submission (the learner's
 * program, the item's SERVER-SIDE declared test cases and the task binding)
 * to tutor-svc's internal, service-authenticated runner route and returns
 * the raw receipt body (verified by the caller with the shared
 * @aivo/security parser — never trusted as-is). Honest-failure contract: an
 * unconfigured TUTOR_SVC_URL, a missing service token, a 503
 * `code_runner_unavailable`, a timeout or any other non-2xx all surface as a
 * typed `ok: false` — the bank layer records those as `inconclusive`, never
 * as a verdict. The default client never throws.
 *
 * CR-B — `CodeRunnerClient.practice` sends an UNASSESSED practice run to the
 * same runner's practice route: the program, the input the learner was shown
 * and the learner/session/step scope. It carries no test cases and no
 * expectation, and what comes back is not a receipt. A client without
 * `practice` (an older stub, a topology without it) reads as "no practice
 * runner configured".
 */
import { callInternalService, hasInternalServiceToken, type CodeRunBinding, type CodeRunDeclaredCase, type CodeRunLanguage } from "@aivo/security";

export interface CodeRunRequest {
  language: CodeRunLanguage;
  source: string;
  binding: CodeRunBinding;
  cases: CodeRunDeclaredCase[];
}

export type CodeRunOutcome =
  | { ok: true; receipt: unknown }
  | {
      ok: false;
      /**
       * code_runner_unavailable — tutor-svc refused (fail-closed runner mode,
       *   interpreter missing) or is not configured in this topology;
       * code_runner_unreachable — network/timeout/5xx;
       * code_runner_rejected — tutor-svc answered 4xx (a contract defect).
       */
      code: "code_runner_unavailable" | "code_runner_unreachable" | "code_runner_rejected";
      detail?: string;
    };

/** Who a practice run is for. Never an item binding: nothing here is scored. */
export interface PracticeRunScope {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  stepId: string;
}

export interface PracticeRunRequest {
  language: CodeRunLanguage;
  source: string;
  /** The example input the served task shows the learner; "" when it shows none. */
  stdin: string;
  scope: PracticeRunScope;
}

export type PracticeRunOutcome =
  | { ok: true; result: unknown }
  | {
      ok: false;
      /**
       * code_runner_not_configured — this topology has no runner address or
       *   no service token;
       * the other three as for an assessed run.
       */
      code: "code_runner_not_configured" | "code_runner_unavailable" | "code_runner_unreachable" | "code_runner_rejected";
      /** Whether the same request may succeed later without a change of configuration. */
      retryable?: boolean;
    };

export interface CodeRunnerClient {
  run(input: CodeRunRequest): Promise<CodeRunOutcome>;
  practice?(input: PracticeRunRequest): Promise<PracticeRunOutcome>;
}

const RUN_TIMEOUT_MS = 20_000;
/** One run, bounded by the runner's own per-run wall clock (2 s, hard cap 5 s). */
const PRACTICE_RUN_TIMEOUT_MS = 10_000;

function tutorBase(env: NodeJS.ProcessEnv = process.env): string | null {
  return (env.TUTOR_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
}

function upstreamRetryable(bodyExcerpt: string | undefined): boolean {
  if (!bodyExcerpt) return false;
  try {
    return (JSON.parse(bodyExcerpt) as { retryable?: unknown } | null)?.retryable === true;
  } catch {
    return false;
  }
}

/** Default HTTP client; `fetchImpl` is the test seam. */
export function httpCodeRunnerClient(options: { fetchImpl?: typeof fetch; env?: NodeJS.ProcessEnv } = {}): CodeRunnerClient {
  return {
    async run(input) {
      const base = tutorBase(options.env);
      if (!base) return { ok: false, code: "code_runner_unavailable", detail: "TUTOR_SVC_URL not configured" };
      if (!hasInternalServiceToken()) return { ok: false, code: "code_runner_unavailable", detail: "internal service token not configured" };
      const res = await callInternalService<unknown>({
        url: `${base}/api/tutor/internal/code-runs`,
        method: "POST",
        serviceName: "learning-svc",
        audience: "tutor-svc",
        tenantId: input.binding.tenantId,
        body: { language: input.language, source: input.source, binding: input.binding, cases: input.cases },
        timeoutMs: RUN_TIMEOUT_MS,
        // Test runs are not idempotent side effects worth repeating; the
        // learner's attempt key already owns replay at the bank layer.
        retries: 0,
        fetchImpl: options.fetchImpl,
      });
      if (res.ok) return { ok: true, receipt: res.data };
      if (res.status === 503) return { ok: false, code: "code_runner_unavailable", detail: res.bodyExcerpt };
      if (res.status !== null && res.status >= 400 && res.status < 500) {
        return { ok: false, code: "code_runner_rejected", detail: res.bodyExcerpt ?? res.error };
      }
      return { ok: false, code: "code_runner_unreachable", detail: res.error };
    },
    async practice(input) {
      const base = tutorBase(options.env);
      if (!base || !hasInternalServiceToken()) return { ok: false, code: "code_runner_not_configured", retryable: false };
      const res = await callInternalService<unknown>({
        url: `${base}/api/tutor/internal/code-practice-runs`,
        method: "POST",
        serviceName: "learning-svc",
        audience: "tutor-svc",
        tenantId: input.scope.tenantId,
        body: { language: input.language, source: input.source, stdin: input.stdin, scope: input.scope },
        timeoutMs: PRACTICE_RUN_TIMEOUT_MS,
        // The learner's own retry is the retry: a second automatic run would
        // double the work for a result the client may already have dropped.
        retries: 0,
        fetchImpl: options.fetchImpl,
      });
      if (res.ok) return { ok: true, result: res.data };
      // The upstream body is never passed on: a 4xx excerpt could echo the
      // learner's program back into a log line or a response.
      // Only the runner's own `retryable` flag is read from a 503 body.
      if (res.status === 503) return { ok: false, code: "code_runner_unavailable", retryable: upstreamRetryable(res.bodyExcerpt) };
      if (res.status !== null && res.status >= 400 && res.status < 500) return { ok: false, code: "code_runner_rejected", retryable: false };
      return { ok: false, code: "code_runner_unreachable", retryable: true };
    },
  };
}

let defaultClient: CodeRunnerClient | null = null;

/** The process-wide client the answer route uses (lazily built; test-overridable). */
export function defaultCodeRunnerClient(): CodeRunnerClient {
  if (!defaultClient) defaultClient = httpCodeRunnerClient();
  return defaultClient;
}

export function setCodeRunnerClientForTests(client: CodeRunnerClient | null): void {
  defaultClient = client;
}
