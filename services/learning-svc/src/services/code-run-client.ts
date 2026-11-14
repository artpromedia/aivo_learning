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

export interface CodeRunnerClient {
  run(input: CodeRunRequest): Promise<CodeRunOutcome>;
}

const RUN_TIMEOUT_MS = 20_000;

function tutorBase(env: NodeJS.ProcessEnv = process.env): string | null {
  return (env.TUTOR_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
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
