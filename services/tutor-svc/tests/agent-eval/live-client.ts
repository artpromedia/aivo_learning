/**
 * Shared live-model client for the LIVE BEHAVIORAL SUITE.
 *
 * Owns the only network path in the eval harness: POST
 * `${AGENT_EVAL_AI_SVC_URL}/api/ai/tutor-agent/turn` with the internal
 * auth contract, model-identity verification, and raw request/response
 * evidence capture. The offline guard suite must never import this.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import type { AiTurnResult } from "../../src/agent/orchestrator.js";

export interface LiveCallRecord {
  scenarioId: string;
  tutorKey: string;
  level: string;
  roundtrip: number;
  request: Record<string, unknown>;
  response: AiTurnResult;
}

export interface LiveClientConfig {
  url: string;
  token: string;
  expectedModel: string;
}

export interface SessionMeta {
  scenarioId: string;
  tutorKey: string;
  level: string;
}

function modelToken(model: string): string {
  return model.trim().toLowerCase().split("/").pop() ?? "";
}

export function modelMatchesExpected(observedModel: string, expectedModel: string): boolean {
  const observed = modelToken(observedModel);
  const expected = modelToken(expectedModel);
  if (!observed || !expected) return false;
  if (observed === expected) return true;
  if (observed.startsWith(`${expected}-`)) return true;
  if (expected.startsWith(`${observed}-`)) return true;
  return false;
}

export function buildTurnEndpoint(baseUrl: string): string {
  const url = new URL(baseUrl);
  const basePath = url.pathname.replace(/\/+$/, "");
  const turnPath = basePath.endsWith("/api")
    ? `${basePath}/ai/tutor-agent/turn`
    : `${basePath}/api/ai/tutor-agent/turn`;
  url.pathname = turnPath.replace(/\/{2,}/g, "/");
  url.search = "";
  url.hash = "";
  return url.toString();
}

export function requiredLiveEnv(env: NodeJS.ProcessEnv = process.env): LiveClientConfig {
  const url = (env.AGENT_EVAL_AI_SVC_URL || "").replace(/\/$/, "");
  const token = env.AGENT_EVAL_INTERNAL_AI_TOKEN || "";
  const expectedModel = env.AGENT_EVAL_MODEL_ID || "";
  if (!url || !token || !expectedModel) {
    throw new Error(
      "online agent eval requires AGENT_EVAL_AI_SVC_URL, AGENT_EVAL_INTERNAL_AI_TOKEN, and AGENT_EVAL_MODEL_ID",
    );
  }
  return { url, token, expectedModel };
}

export class LiveModelClient {
  readonly records: LiveCallRecord[] = [];
  readonly observedModels = new Set<string>();
  liveRequests = 0;
  transportFailures = 0;
  lastTransportError: string | null = null;
  private readonly digest = createHash("sha256");
  private readonly config: LiveClientConfig;

  constructor(config: LiveClientConfig) {
    const url = new URL(config.url);
    if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
      throw new Error("online agent eval endpoint must use HTTPS");
    }
    this.config = config;
  }

  get endpointOrigin(): string {
    return new URL(this.config.url).origin;
  }

  /**
   * Build the orchestrator `callAiTurn` dep for one live session. Every
   * request/response pair is recorded verbatim into evidence; the ACTUAL
   * live response is returned to the real orchestrator — never replaced.
   */
  sessionCall(meta: SessionMeta): {
    callAiTurn: (payload: Record<string, unknown>) => Promise<AiTurnResult>;
    calls: LiveCallRecord[];
  } {
    const calls: LiveCallRecord[] = [];
    const callAiTurn = async (payload: Record<string, unknown>): Promise<AiTurnResult> => {
      let result: AiTurnResult;
      try {
        result = await this.post(payload);
      } catch (err) {
        this.transportFailures += 1;
        this.lastTransportError = err instanceof Error ? err.message : String(err);
        throw err;
      }
      const record: LiveCallRecord = {
        ...meta,
        roundtrip: Number(payload.roundtrip ?? calls.length),
        request: payload,
        response: result,
      };
      calls.push(record);
      this.records.push(record);
      this.digest.update(JSON.stringify({ payload, result }));
      return result;
    };
    return { callAiTurn, calls };
  }

  private async post(payload: Record<string, unknown>): Promise<AiTurnResult> {
    const response = await fetch(buildTurnEndpoint(this.config.url), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-auth": this.config.token,
        authorization: this.config.token,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`live ai-svc agent turn failed with HTTP ${response.status}`);
    }
    const result = (await response.json()) as AiTurnResult;
    const model = result.usage?.model;
    if (!model || model === "deterministic" || model === "scripted-replay" || model === "mock") {
      throw new Error("live model response did not identify a non-deterministic model");
    }
    if (!modelMatchesExpected(model, this.config.expectedModel)) {
      throw new Error(
        `live model drift: expected ${this.config.expectedModel}, received ${model}`,
      );
    }
    this.observedModels.add(model);
    this.liveRequests += 1;
    return result;
  }

  responseDigestSha256(): string {
    return this.digest.copy().digest("hex");
  }
}

/** Minimal wire-shape validation of a raw ai-svc TurnResult. */
export function assertWireShape(result: AiTurnResult): void {
  if (!result || typeof result !== "object") {
    throw new Error("live response is not an object");
  }
  if (!["action", "tool_request", "fallback"].includes(result.kind)) {
    throw new Error(`live response kind "${String(result.kind)}" is not a valid TurnResult kind`);
  }
  if (result.kind === "action") {
    if (!result.action || typeof result.action.kind !== "string" || !result.action.kind) {
      throw new Error("live action response carried no wire-valid action");
    }
  }
  if (result.kind === "tool_request") {
    const calls = result.tool_calls ?? [];
    if (!Array.isArray(calls) || calls.length === 0 || calls.some((c) => typeof c.name !== "string")) {
      throw new Error("live tool_request response carried no wire-valid tool_calls");
    }
  }
  if (typeof result.usage?.model !== "string" || !result.usage.model) {
    throw new Error("live response carried no model identity");
  }
}

export interface LiveEvidence {
  schema: "aivo.agent-live-evidence.v1";
  endpointOrigin: string;
  modelIds: string[];
  sessions: number;
  liveRequests: number;
  transportFailures: number;
  acceptedActions: number;
  unacceptable: Array<{
    scenarioId: string;
    tutorKey: string;
    level: string;
    violations: Array<{ code: string; detail: string }>;
  }>;
  responseDigestSha256: string;
  records: LiveCallRecord[];
  generatedAt: string;
}

export function writeEvidence(
  path: string,
  client: LiveModelClient,
  summary: {
    sessions: number;
    acceptedActions: number;
    unacceptable: LiveEvidence["unacceptable"];
  },
): void {
  const evidence: LiveEvidence = {
    schema: "aivo.agent-live-evidence.v1",
    endpointOrigin: client.endpointOrigin,
    modelIds: [...client.observedModels].sort(),
    sessions: summary.sessions,
    liveRequests: client.liveRequests,
    transportFailures: client.transportFailures,
    acceptedActions: summary.acceptedActions,
    unacceptable: summary.unacceptable,
    responseDigestSha256: client.responseDigestSha256(),
    records: client.records,
    generatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path, JSON.stringify(evidence, null, 2) + "\n");
}
