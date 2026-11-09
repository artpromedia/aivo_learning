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
import { ModelUnavailableError, type ModelClient } from "../domain/agent/orchestrator.js";
import { modelTurnResultSchema } from "@aivo/iep-contracts/schema";
import type { ModelTurnRequest, ModelTurnResult } from "@aivo/iep-contracts";

const IS_PROD = process.env.NODE_ENV === "production";
const AI_SVC_URL = process.env.AI_SVC_URL ?? "http://localhost:3004";
const INTERNAL_AI_TOKEN = process.env.INTERNAL_AI_TOKEN || (IS_PROD ? "" : "dev-tutor-svc-internal");
if (IS_PROD && !INTERNAL_AI_TOKEN) {
  throw new Error("iep-svc: INTERNAL_AI_TOKEN must be set in production (shared secret with ai-svc iep-agent routes).");
}
const TURN_TIMEOUT_MS = parseInt(process.env.IEP_AGENT_TURN_TIMEOUT_MS || "12000", 10);

export function buildAiSvcModelClient(fetchImpl: typeof fetch = fetch): ModelClient {
  return {
    async turn(request: ModelTurnRequest): Promise<ModelTurnResult> {
      let res: Response;
      try {
        res = await fetchImpl(`${AI_SVC_URL}/api/ai/iep-agent/turn`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Internal-Auth": INTERNAL_AI_TOKEN },
          body: JSON.stringify(request),
          signal: AbortSignal.timeout(TURN_TIMEOUT_MS),
        });
      } catch (err) {
        throw new ModelUnavailableError(`network:${err instanceof Error ? err.name : "unknown"}`);
      }
      if (res.status === 502) throw new ModelUnavailableError("invalid-output");
      if (res.status === 429) throw new ModelUnavailableError("quota-exhausted");
      if (!res.ok) throw new ModelUnavailableError(`http-${res.status}`);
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
