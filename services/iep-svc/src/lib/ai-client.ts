/**
 * Stateless ai-svc IEP Agent model client (`POST /api/ai/iep-agent/turn`).
 *
 * Shared internal-auth convention with every other AIVO service that calls
 * ai-svc (assessment-svc `lib/ai-svc-auth.ts`, tutor-svc `routes/chat.ts`, …):
 * `X-Internal-Auth: INTERNAL_AI_TOKEN`, a dev fallback outside production,
 * fatal boot error in production if unset. Any network failure, non-2xx
 * status, or an invalid-output 502 from ai-svc throws `ModelUnavailableError`
 * so the orchestrator's deterministic fallback takes over — this client
 * NEVER retries and NEVER fabricates a result.
 *
 * No model identifier is hardcoded here: `IEP_AGENT_MODEL` names the
 * REQUESTED model (stamped into the outgoing envelope only); the model
 * actually served is whatever ai-svc's response reports — and that report
 * is VALIDATED here (`modelTurnResultSchema`), so a result missing its
 * served-identity fields (or any field) fails closed into the orchestrator's
 * deterministic/model-unavailable path instead of being persisted with a
 * fabricated identity (F07-B).
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { ModelUnavailableError, type ModelClient } from "../domain/agent/orchestrator.js";
import { modelTurnResultSchema } from "@aivo/iep-contracts/schema";
import type { ModelTurnRequest, ModelTurnResult } from "@aivo/iep-contracts";

const IS_PROD = process.env.NODE_ENV === "production";
const AI_SVC_URL = process.env.AI_SVC_URL ?? "http://localhost:3004";
const INTERNAL_AI_TOKEN = internalSenderSecret("INTERNAL_AI_TOKEN");
if (IS_PROD && !INTERNAL_AI_TOKEN) {
  throw new Error("iep-svc: INTERNAL_AI_TOKEN must be set in production (shared secret with ai-svc iep-agent routes).");
}
const TURN_TIMEOUT_MS = parseInt(process.env.IEP_AGENT_TURN_TIMEOUT_MS || "12000", 10);

/**
 * The caller's time budget, sent with the request. ai-svc runs the whole
 * turn (both attempts) inside it and cancels the in-flight model call when
 * it runs out — so ONE knob (`IEP_AGENT_TURN_TIMEOUT_MS`) bounds both sides,
 * and no generation continues for a turn this service already answered
 * deterministically. Before this header ai-svc knew nothing of the 12 s
 * budget and could keep generating toward its own 30 s hop limit.
 */
export const DEADLINE_HEADER = "X-Aivo-Deadline-Ms";

/**
 * Codes ai-svc reports for a turn it did not serve. Carried through verbatim
 * as the `ModelUnavailableError` code so the reason is recorded as what it
 * is: a request the owned plane cannot take, a turn queued for human review,
 * no owned deployment available, a dependency outage, or the time budget.
 */
const KNOWN_UNSERVED_CODES: ReadonlySet<string> = new Set([
  "owned-plane-input-exceeded",
  "owned-plane-output-exceeded",
  "review-queued",
  "self_hosted_unavailable",
  "dependency-unavailable",
  "deadline-exceeded",
]);

/** The stable code in an ai-svc error body (`detail.error.code`), if it is one this client knows. */
async function unservedCode(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as { detail?: { error?: { code?: unknown } } };
    const code = body?.detail?.error?.code;
    return typeof code === "string" && KNOWN_UNSERVED_CODES.has(code) ? code : null;
  } catch {
    return null;
  }
}

export function buildAiSvcModelClient(fetchImpl: typeof fetch = fetch): ModelClient {
  return {
    async turn(request: ModelTurnRequest): Promise<ModelTurnResult> {
      let res: Response;
      try {
        res = await fetchImpl(`${AI_SVC_URL}/api/ai/iep-agent/turn`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN, [DEADLINE_HEADER]: String(TURN_TIMEOUT_MS) },
          body: JSON.stringify(request),
          signal: AbortSignal.timeout(TURN_TIMEOUT_MS),
        });
      } catch (err) {
        // The local abort IS the deadline; anything else is the network.
        const name = err instanceof Error ? err.name : "unknown";
        throw new ModelUnavailableError(name === "TimeoutError" || name === "AbortError" ? "deadline-exceeded" : `network:${name}`);
      }
      if (res.status === 502) throw new ModelUnavailableError("invalid-output");
      if (res.status === 429) throw new ModelUnavailableError("quota-exhausted");
      if (!res.ok) throw new ModelUnavailableError((await unservedCode(res)) ?? `http-${res.status}`);
      let raw: unknown;
      try {
        raw = await res.json();
      } catch {
        throw new ModelUnavailableError("invalid-json");
      }
      // Fail closed on shape: a 200 whose body is missing ANY contract field
      // — the served-identity fields included (they are required, min length
      // 1) — is treated as an outage, never silently accepted. Repair is
      // ai-svc's job; this side's bound is refuse-and-degrade.
      const parsed = modelTurnResultSchema.safeParse(raw);
      if (!parsed.success) throw new ModelUnavailableError("invalid-result-shape");
      return parsed.data as ModelTurnResult;
    },
  };
}
