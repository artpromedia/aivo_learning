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
  /** Backoff before the single transport retry (tests shrink it). */
  retryDelayMs?: number;
}

export interface SessionMeta {
  scenarioId: string;
  tutorKey: string;
  level: string;
}

function modelToken(model: string): string {
  return model.trim().toLowerCase().split("/").pop() ?? "";
}

/**
 * Model-identity binding for certification. Tolerates exactly two provider
 * formatting differences — a routing prefix ("provider/<id>") and a DATED
 * snapshot suffix ("<id>-YYYYMMDD") — and nothing else. The suffix rule is
 * deliberately date-shaped: a bare startsWith(`${expected}-`) would certify a
 * DIFFERENT model whose id extends the expected one (e.g. expected
 * "claude-sonnet-4" served "claude-sonnet-4-5-…"), silently unbinding the
 * release from the model that was actually evaluated.
 * MIRRORED in scripts/agent-eval.mjs (modelIdMatchesExpected) — change both.
 */
export function modelMatchesExpected(observedModel: string, expectedModel: string): boolean {
  const observed = modelToken(observedModel);
  const expected = modelToken(expectedModel);
  if (!observed || !expected) return false;
  if (observed === expected) return true;
  if (observed.startsWith(`${expected}-`)) {
    return /^\d{8}$/.test(observed.slice(expected.length + 1));
  }
  return false;
}

/** Identities that can never certify a release, matched with the SAME
 *  normalization as modelMatchesExpected so "MOCK", "provider/mock" and
 *  "mock-20260817" cannot slip past an exact-string blocklist. */
export const FORBIDDEN_MODEL_IDS = ["deterministic", "scripted-replay", "mock"] as const;

export function isForbiddenModelId(model: string): boolean {
  return FORBIDDEN_MODEL_IDS.some((banned) => modelMatchesExpected(model, banned));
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

/** ai-svc's closed fallback vocabulary (agent/loop.py): one lower-case word. */
const CLOSED_FALLBACK_REASON = /^[a-z][a-z0-9_]{0,63}$/;
const GATEWAY_ERROR_CLASS = /^gateway_error:([A-Za-z][A-Za-z0-9_]{0,63})(?::|$| )/;
const ROUTING_OUTCOMES = /\[routing_outcomes=([a-z0-9_]{1,64}(?:,[a-z0-9_]{1,64}){0,15})\]$/;

/**
 * Why ai-svc says it answered a turn without a model, reduced to a code that
 * is safe in an uploaded artifact.
 *
 * ai-svc states the reason on the turn itself (`fallback_reason`). It is
 * either one word of a closed vocabulary (`self_hosted_unavailable`,
 * `token_envelope_exhausted`, …) or `gateway_error:<class>:<message>
 * [routing_outcomes=a,b]`. The words, the exception class and the routing
 * outcomes pass through; the message never does (see failureCounts for why),
 * and anything else is `unrecognised`.
 */
export function absentModelReason(result: {
  kind?: unknown;
  fallback_reason?: unknown;
}): string {
  const raw = typeof result.fallback_reason === "string" ? result.fallback_reason.trim() : "";
  if (!raw) return result.kind === "fallback" ? "fallback_without_reason" : "no_fallback_stated";
  if (CLOSED_FALLBACK_REASON.test(raw)) return raw;
  const gateway = GATEWAY_ERROR_CLASS.exec(raw);
  if (!gateway) return "unrecognised";
  const outcomes = ROUTING_OUTCOMES.exec(raw);
  return `gateway_error:${gateway[1]}${outcomes ? `[${outcomes[1]}]` : ""}`;
}

/** A live-call failure the harness itself diagnosed, carrying a stable
 *  evidence-safe code alongside the human-readable message (messages reach
 *  only TAP/log output, where CI secret masking applies). */
class LiveCallError extends Error {
  constructor(
    message: string,
    readonly evalCode: string,
  ) {
    super(message);
  }
}

/**
 * Collapse any live-call failure to a stable, secret-free code for evidence:
 * our own diagnosed codes pass through; timeouts and network errors reduce to
 * their conventional error CODE (ECONNREFUSED, ENOTFOUND, UND_ERR_*…); every
 * other error contributes only its constructor name. Never message text — see
 * failureCounts for why.
 */
function classifyLiveFailure(err: unknown): string {
  if (err instanceof LiveCallError) return err.evalCode;
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") return "timeout";
    const causeCode = (err.cause as { code?: unknown } | undefined)?.code;
    if (typeof causeCode === "string" && /^[A-Z][A-Z0-9_]*$/.test(causeCode)) {
      return `network_${causeCode}`;
    }
    return `error_${err.constructor.name}`;
  }
  return "error_unknown";
}

export class LiveModelClient {
  readonly records: LiveCallRecord[] = [];
  readonly observedModels = new Set<string>();
  /** Every distinct post() failure CODE → occurrence count. Persisted into
   *  evidence (failureSummary) so a 100%-failing CI run is diagnosable from
   *  the artifact alone — the TAP output is truncated in workflow logs.
   *  Codes only, never error messages: the evidence file is uploaded as a CI
   *  artifact where secret masking does not apply, and fetch-layer messages
   *  can embed header values (the internal token, on a malformed secret) or
   *  the secret endpoint's host/IP (in undici cause messages). */
  readonly failureCounts = new Map<string, number>();
  /** Transport-class failures that a single retry RECOVERED (code → count).
   *  Kept separate from failureCounts/transportFailures on purpose: a
   *  retried-and-reached session did reach the real model, so it must not
   *  void the evidence — but the reset still happened, so the artifact must
   *  still show it. */
  readonly retryCounts = new Map<string, number>();
  /** For every `model_identity_absent` call: the reason ai-svc itself gave
   *  for answering without a model (absentModelReason code → count). The
   *  failure code says a model was not reached; this says why, so the
   *  operator knows whether to look at the self-hosted pool, the gateway or
   *  the session's token envelope. */
  readonly absentReasonCounts = new Map<string, number>();
  liveRequests = 0;
  transportFailures = 0;
  transportRetries = 0;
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
        const code = classifyLiveFailure(err);
        this.lastTransportError = code;
        this.failureCounts.set(code, (this.failureCounts.get(code) ?? 0) + 1);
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

  /** Fresh init per attempt — an AbortSignal.timeout is single-use, so a
   *  retry must never reuse the (possibly already-fired) first signal. */
  private requestInit(payload: Record<string, unknown>): RequestInit {
    return {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-auth": this.config.token,
        authorization: "Bearer " + this.config.token,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    };
  }

  /** HTTP statuses that mean the GATEWAY failed to relay the call — an
   *  intermediary's shrug, not an ai-svc answer. 500 is deliberately absent
   *  (an application error IS an answer), as is every 4xx. */
  private static readonly GATEWAY_STATUSES = new Set([502, 503, 504]);

  /**
   * One attempt, ONE retry budget per call, for GATEWAY-CLASS failures only.
   *
   * Three consecutive CI runs each lost exactly one of ~90 live calls with
   * every behavioral verdict clean — network_ECONNRESET on 33535150501 and
   * 33541360384, http_502 on 33542699532 — and each single lost call voided
   * the whole run's evidence. All three are the same infrastructure symptom:
   * the path to ai-svc dropped one relay (a TCP reset before a response, or
   * a 502/503/504 in place of one). So the retry covers exactly that class:
   * thrown transport errors (timeout / network_*) and gateway statuses. It
   * covers nothing that constitutes an ANSWER — 4xx, 500, invalid JSON and
   * model-identity diagnoses stay final — and a systemic outage still fails,
   * because one retry per call cannot turn a 100%-failing endpoint green.
   * The recovered code lands in retryCounts so the evidence artifact still
   * shows it happened.
   */
  private async fetchWithGatewayRetry(
    endpoint: string,
    payload: Record<string, unknown>,
  ): Promise<Response> {
    let retryCode: string;
    try {
      const first = await fetch(endpoint, this.requestInit(payload));
      if (!LiveModelClient.GATEWAY_STATUSES.has(first.status)) return first;
      retryCode = `http_${first.status}`;
    } catch (err) {
      const code = classifyLiveFailure(err);
      if (err instanceof LiveCallError || !(code === "timeout" || code.startsWith("network_"))) {
        throw err;
      }
      retryCode = code;
    }
    this.transportRetries += 1;
    this.retryCounts.set(retryCode, (this.retryCounts.get(retryCode) ?? 0) + 1);
    await new Promise((resolve) => setTimeout(resolve, this.config.retryDelayMs ?? 2000));
    // The second outcome is FINAL either way: a thrown transport error
    // propagates as a terminal failure, and a repeated gateway status falls
    // through to the caller's http_<status> diagnosis.
    return fetch(endpoint, this.requestInit(payload));
  }

  private async post(payload: Record<string, unknown>): Promise<AiTurnResult> {
    const endpoint = buildTurnEndpoint(this.config.url);
    const response = await this.fetchWithGatewayRetry(endpoint, payload);
    if (!response.ok) {
      throw new LiveCallError(
        `live ai-svc agent turn failed with HTTP ${response.status}`,
        `http_${response.status}`,
      );
    }
    let result: AiTurnResult;
    try {
      result = (await response.json()) as AiTurnResult;
    } catch {
      throw new LiveCallError("live response was not valid JSON", "invalid_json");
    }
    // TWO codes, not one. These are opposite faults and they send an operator
    // to opposite places, so collapsing them into "model_identity_unverified"
    // cost a whole CI investigation: 177 identical failures against
    // https://app.aivolearning.com said only that the identity was unverified,
    // never whether a model had been reached at all.
    const model = result.usage?.model;
    if (!model) {
      // No identity whatsoever: the turn was answered WITHOUT reaching a
      // model — provider credentials, quota, or an upstream error that the
      // service degraded past. Look at ai-svc, not at this suite. ai-svc
      // says which on the turn itself; keep it.
      const reason = absentModelReason(result);
      this.absentReasonCounts.set(reason, (this.absentReasonCounts.get(reason) ?? 0) + 1);
      throw new LiveCallError(
        "live response carried no model identity — the turn never reached a model",
        "model_identity_absent",
      );
    }
    if (isForbiddenModelId(model)) {
      // A model WAS reached and it is one that can never certify a release
      // (deterministic / scripted-replay / mock). The service is in a stub
      // mode; that is a configuration answer, not an outage.
      throw new LiveCallError(
        "live response identified a model that can never certify a release",
        "model_identity_forbidden",
      );
    }
    if (!modelMatchesExpected(model, this.config.expectedModel)) {
      throw new LiveCallError(
        `live model drift: expected ${this.config.expectedModel}, received ${model}`,
        "model_drift",
      );
    }
    this.observedModels.add(model);
    this.liveRequests += 1;
    return result;
  }

  responseDigestSha256(): string {
    return this.digest.copy().digest("hex");
  }

  /** Distinct failure codes with counts, most frequent first (top 10). */
  failureSummary(): Array<{ code: string; count: number }> {
    return [...this.failureCounts.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
      .slice(0, 10);
  }

  /** ai-svc's own reasons for the model-less turns, same shape as failureSummary. */
  absentReasonSummary(): Array<{ code: string; count: number }> {
    return [...this.absentReasonCounts.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
      .slice(0, 10);
  }

  /** Transport failures a retry recovered, same shape as failureSummary. */
  retrySummary(): Array<{ code: string; count: number }> {
    return [...this.retryCounts.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
      .slice(0, 10);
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
  /** Transport failures a single bounded retry recovered — the call DID
   *  reach the model, so these never void evidence, but they must stay
   *  visible in the artifact (see LiveModelClient.retryCounts). */
  transportRetries: number;
  retrySummary: Array<{ code: string; count: number }>;
  /** Why calls failed (stable secret-free code → count, top 10) — [] on a
   *  clean run. Without this a fully-failing run is indistinguishable between
   *  an HTTP rejection, a network error, and model-identity drift. */
  failureSummary: Array<{ code: string; count: number }>;
  /** For the `model_identity_absent` failures: the reason ai-svc gave on the
   *  turn for not reaching a model (code → count) — [] when there were none. */
  absentReasonSummary: Array<{ code: string; count: number }>;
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
    transportRetries: client.transportRetries,
    retrySummary: client.retrySummary(),
    failureSummary: client.failureSummary(),
    absentReasonSummary: client.absentReasonSummary(),
    acceptedActions: summary.acceptedActions,
    unacceptable: summary.unacceptable,
    responseDigestSha256: client.responseDigestSha256(),
    records: client.records,
    generatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path, JSON.stringify(evidence, null, 2) + "\n");
}
