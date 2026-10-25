/**
 * Typed internal client for the governed Brain generation route in ai-svc
 * (`POST /api/ai/brain/generate`, schema `aivo.brain-generate.v1`) — CC-06.
 *
 * This is the ONLY way the web Brain reaches a model. It replaces the direct
 * hosted-provider SDK construction and the per-student adapter runtime call
 * that used to live in brain/llm.ts (P0-WEB-BRAIN-THIRD-INFERENCE-PATH).
 * Routing — self-hosted-first through the model-serving gateway, hosted
 * cascade as a CENTRAL fallback decision — happens inside ai-svc; this
 * client never selects a provider, never names a vendor model, and never
 * holds a provider credential.
 *
 * What every request carries:
 *   - minimized governed context (the learner's profile card, rendered from
 *     governed learner state upstream) + purpose + surface,
 *   - tenant scope: `X-Tenant-Id` from the SERVER-SIDE auth context
 *     (`ctx.tenantId`, the verified actor's tenant) — never a client-asserted
 *     header — and the body's `tenant_id` (the resource scope) must agree
 *     with it; a mismatch is refused here before any network call. On the
 *     BFF the two usually coincide by construction, so that agreement is a
 *     CONSISTENCY guard, not the authorization. The authorization that
 *     isolates tenants is enforced by ai-svc — learner ∈ tenant verified
 *     against the authoritative learners table before any gateway call
 *     (403 `tenant-scope-violation`, thrown here as TenantScopeViolation)
 *     — on top of the BFF's own actor→learner access check upstream. The
 *     attribution reports what ai-svc enforced (`tenantAuthorization`),
 *   - a request id, the schema version, an optional AIVO model family,
 *   - a timeout (AbortController) and caller cancellation (AbortSignal).
 *
 * What comes back is a discriminated outcome, never a thrown transport
 * error: `served` (text + provider-neutral attribution + usage),
 * `budget_refused` (central 429/402 quota envelope — the caller must NOT
 * retry), or `unavailable` (timeout / unreachable / 5xx / malformed —
 * the caller's deterministic floor answers). Only two conditions throw:
 * a tenant-scope violation (security, never served) and caller-initiated
 * cancellation (the caller does not want a result). No retries, ever —
 * a budget refusal or an outage must not become a retry storm.
 *
 * Receipt contract, enforced HERE as well as in ai-svc (neither side assumes
 * it of the other): a 200 whose attribution has no central receipt id is
 * `unavailable` (malformed_response / receipt), never `served`. The hashes
 * in the attribution are KEYED digests computed inside ai-svc (an operator
 * with the receipt key can correlate them; the web cannot invert them), and
 * a hosted answer carries NO version hash at all — its only material would
 * be a vendor model id, of which the web never holds even a digest.
 */
import { randomUUID } from "node:crypto";

export const BRAIN_GENERATE_SCHEMA_VERSION = "aivo.brain-generate.v1";
export const BRAIN_GENERATE_PATH = "/api/ai/brain/generate";
export const BRAIN_SURFACE = "web-brain" as const;
export const DEFAULT_PROMPT_VERSION = "web-brain/v1";
export const DEFAULT_TIMEOUT_MS = 20_000;
export const MIN_TIMEOUT_MS = 1_000;
export const MAX_TIMEOUT_MS = 120_000;
/** Closed purpose vocabulary — mirrors ai-svc routes/brain_generate.py PURPOSES. */
export const BRAIN_PURPOSES = ["tutor_turn", "iep_draft", "iep_notice", "brain_generic"] as const;
export type BrainPurpose = (typeof BRAIN_PURPOSES)[number];
/** Non-production default shared with ai-svc's own dev default (routes/*.py). */
const DEV_INTERNAL_AI_TOKEN = "dev-tutor-svc-internal";

export type GenerationRoute = "self-hosted" | "hosted-fallback";
export const FALLBACK_CLASSES = [
  "none",
  "self_hosted_unavailable",
  "self_hosted_unconfigured",
  "breaker",
  "provider_error",
  "unknown",
] as const;
export type FallbackClass = (typeof FALLBACK_CLASSES)[number];
/**
 * What ai-svc enforced for the answer's tenant scope (closed; mirrors
 * routes/brain_generate.py TENANT_AUTHORIZATIONS):
 *   - `verified-learner-scope`: learner ∈ tenant verified against the
 *     authoritative learners table before the gateway call;
 *   - `caller-asserted`: a learner-less request — nothing to verify; the
 *     tenant is the BFF's assertion under the internal credential.
 * An answer never claims more than was enforced.
 */
export const TENANT_AUTHORIZATIONS = ["verified-learner-scope", "caller-asserted"] as const;
export type TenantAuthorization = (typeof TENANT_AUTHORIZATIONS)[number];

/** The central routing receipt, exactly as ai-svc returns it (camelCased). No provider internals. */
export interface CentralAttribution {
  /** Central routing receipt id — REQUIRED. A 200 without one is refused (`unavailable`), never served. */
  receiptId: string;
  requestId: string;
  schemaVersion: string;
  promptVersion: string | null;
  route: GenerationRoute;
  /** An AIVO family id (`aivo-…`) for a self-hosted answer, else the opaque `hosted` label. */
  modelFamily: string;
  /** Keyed digest binding a SELF-HOSTED answer to its artifact; null for a hosted answer. */
  modelVersionHash: string | null;
  fallbackClass: FallbackClass;
  fallbackReasonHash: string | null;
  attempts: number;
  cacheHit: boolean;
  servingStage: string | null;
  /** What ai-svc enforced for the tenant scope. Absent/unknown on the wire is floored to `caller-asserted`, never upgraded. */
  tenantAuthorization: TenantAuthorization;
}

export interface BrainUsage {
  promptTokens: number;
  completionTokens: number;
  costCents: number;
}

export interface BrainGenerateRequest {
  purpose: BrainPurpose;
  /** Tenant scope of the resource generated for. Must equal the auth context's tenant — checked before any network call. */
  tenantId: string;
  /** The learner generated for. ai-svc verifies learner ∈ tenant against the authoritative table; learner-bound purposes require it. */
  learnerId?: string;
  /** Persona / task system prompt (volatile per turn). */
  system: string;
  /** Per-turn user prompt. */
  prompt: string;
  /** Minimized governed learner context (stable, cacheable prefix). */
  governedContext?: string;
  maxTokens?: number;
  timeoutMs?: number;
  requestId?: string;
  promptVersion?: string;
  /** AIVO family preference (`aivo-…`). Hosted selection is never a caller decision. */
  modelFamily?: string;
  /**
   * Whether an ACTIVE guardian permission scoped to third-party AI exists for
   * this learner (`hasThirdPartyAiConsent`). The grant lives in THIS app's
   * compliance tables, which ai-svc cannot read, so it travels as an explicit
   * assertion and ai-svc records it as caller-asserted.
   *
   * Fails closed on both sides: omitted or false on a learner-bound purpose
   * means ai-svc will not let the request reach a hosted provider, and
   * answers `consent_required` if the self-hosted pools cannot serve it.
   * Callers must pass the REAL value — never a literal `true`.
   */
  thirdPartyAiConsent?: boolean;
  /** Caller cancellation — propagated to the HTTP request. */
  signal?: AbortSignal;
}

/**
 * Server-side authorization context: the VERIFIED ACTOR's tenant (session /
 * actor), never a client header and never derived from the request itself.
 * Compared with the request's `tenantId` before any network call. Callers
 * should source it independently of the request scope (e.g. the actor's
 * tenant vs. the resource row's tenant) so the comparison can actually
 * fail; when a caller has only one tenant value the check is a consistency
 * guard and the real isolation is ai-svc's learner ∈ tenant verification.
 */
export interface AuthContext {
  tenantId: string;
}

export type UnavailableReason =
  | "unconfigured"
  | "missing_tenant_context"
  | "timeout"
  | "unreachable"
  | "http_5xx"
  | "http_4xx"
  | "malformed_response"
  | "schema_mismatch";

export type BrainGenerateOutcome =
  | {
      kind: "served";
      requestId: string;
      text: string;
      attribution: CentralAttribution;
      usage: BrainUsage;
      latencyMs: number;
    }
  | {
      kind: "budget_refused";
      requestId: string;
      tenantId: string;
      spendCents: number;
      capCents: number;
      message: string;
      status: number;
    }
  | {
      /**
       * The answer would have required a third-party transfer this learner
       * has no permission for. NOTHING was sent. Distinct from `unavailable`
       * on purpose: the surface asks a grown-up for permission rather than
       * showing a failure, and a retry without a grant changes nothing.
       */
      kind: "consent_required";
      requestId: string;
      permission: "third_party_ai";
      message: string;
      status: number;
      latencyMs: number;
    }
  | {
      kind: "unavailable";
      requestId: string;
      reason: UnavailableReason;
      status?: number;
      latencyMs: number;
      /** Non-secret diagnostic (error class / http status), never response text. */
      detail?: string;
    };

/** A request whose tenant does not match the caller's authorized tenant. Never served. */
export class TenantScopeViolation extends Error {
  readonly code = "tenant-scope-violation" as const;
  readonly requestId: string;
  constructor(message: string, requestId: string) {
    super(message);
    this.name = "TenantScopeViolation";
    this.requestId = requestId;
  }
}

/** The caller cancelled (AbortSignal). No result exists and none is fabricated. */
export class GenerationAborted extends Error {
  readonly code = "generation-aborted" as const;
  readonly requestId: string;
  constructor(requestId: string) {
    super(`brain generation ${requestId} aborted by the caller`);
    this.name = "GenerationAborted";
    this.requestId = requestId;
  }
}

export interface ClientDeps {
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  now?: () => number;
  newRequestId?: () => string;
}

export interface AiSvcConfig {
  baseUrl: string;
  token: string;
  modelFamily: string | null;
  defaultTimeoutMs: number;
}

export function clampTimeoutMs(value: number | undefined, fallback = DEFAULT_TIMEOUT_MS): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, Math.floor(n)));
}

/**
 * Resolve the ai-svc connection from the environment. Fails CLOSED: no base
 * URL, or no credential in production, means "unconfigured" — the client
 * never sends an unauthenticated request and never guesses an endpoint.
 * A non-AIVO `AI_SVC_BRAIN_MODEL_FAMILY` is ignored with a warning: hosted
 * provider selection is not an app-level decision.
 */
export function resolveAiSvcConfig(env: Record<string, string | undefined> = process.env): AiSvcConfig | null {
  const baseUrl = (env.AI_SVC_URL ?? "").trim().replace(/\/+$/, "");
  if (!baseUrl) return null;
  const token =
    (env.AI_SVC_TOKEN ?? "").trim() ||
    (env.INTERNAL_AI_TOKEN ?? "").trim() ||
    (env.NODE_ENV === "production" ? "" : DEV_INTERNAL_AI_TOKEN);
  if (!token) return null;
  const rawFamily = (env.AI_SVC_BRAIN_MODEL_FAMILY ?? "").trim();
  let modelFamily: string | null = null;
  if (rawFamily) {
    if (rawFamily.startsWith("aivo-")) modelFamily = rawFamily;
    else console.warn("[brain/aiSvcClient] AI_SVC_BRAIN_MODEL_FAMILY is not an AIVO family id; ignoring (hosted selection is central)");
  }
  const rawTimeout = Number(env.AI_SVC_BRAIN_TIMEOUT_MS);
  const defaultTimeoutMs = clampTimeoutMs(Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : undefined);
  return { baseUrl, token, modelFamily, defaultTimeoutMs };
}

export function aiSvcConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return resolveAiSvcConfig(env) !== null;
}

/** Wire body for the route (snake_case). Pure + exported so the contract is unit-testable. */
export function buildBrainGenerateBody(
  req: BrainGenerateRequest,
  requestId: string,
  config: Pick<AiSvcConfig, "modelFamily" | "defaultTimeoutMs">,
): Record<string, unknown> {
  const modelFamily = req.modelFamily ?? config.modelFamily;
  return {
    schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
    request_id: requestId,
    purpose: req.purpose,
    surface: BRAIN_SURFACE,
    tenant_id: req.tenantId,
    learner_id: req.learnerId ?? null,
    model_family: modelFamily && modelFamily.startsWith("aivo-") ? modelFamily : null,
    system: req.system,
    prompt: req.prompt,
    governed_context: req.governedContext?.trim() ? req.governedContext : null,
    max_tokens: Math.max(1, Math.floor(req.maxTokens ?? 600)),
    timeout_ms: clampTimeoutMs(req.timeoutMs, config.defaultTimeoutMs),
    prompt_version: req.promptVersion ?? DEFAULT_PROMPT_VERSION,
    // `=== true` so an undefined caller asserts nothing. Sending `false` (not
    // omitting) keeps the assertion explicit on the wire, which is what the
    // receipt records.
    third_party_ai_consent: req.thirdPartyAiConsent === true,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Validate + camelCase the attribution block. Returns null on any shape violation (never guesses). */
export function parseAttribution(raw: unknown): CentralAttribution | null {
  if (!isRecord(raw)) return null;
  const route = raw.route;
  if (route !== "self-hosted" && route !== "hosted-fallback") return null;
  const fallbackClass = raw.fallback_class;
  if (typeof fallbackClass !== "string" || !(FALLBACK_CLASSES as readonly string[]).includes(fallbackClass)) return null;
  if (typeof raw.request_id !== "string" || typeof raw.schema_version !== "string") return null;
  if (typeof raw.model_family !== "string" || !raw.model_family) return null;
  // Every served answer carries a central receipt — a missing/empty id is a contract violation, not a null.
  const receiptId = raw.receipt_id;
  if (typeof receiptId !== "string" || !receiptId) return null;
  // Version hash: a self-hosted answer MUST carry one (keyed; binds the AIVO artifact); a hosted answer
  // MUST NOT (its only material would be a vendor model id — the web never holds even a digest of it).
  const versionHash = raw.model_version_hash;
  if (route === "self-hosted" && (typeof versionHash !== "string" || !versionHash)) return null;
  if (route === "hosted-fallback" && versionHash !== null && versionHash !== undefined) return null;
  const reasonHash = raw.fallback_reason_hash;
  if (reasonHash !== null && reasonHash !== undefined && typeof reasonHash !== "string") return null;
  // A self-hosted answer must carry an AIVO family id; a hosted one must be opaque.
  if (route === "self-hosted" && !raw.model_family.startsWith("aivo-")) return null;
  if (route === "hosted-fallback" && raw.model_family !== "hosted") return null;
  // Tenant authorization: only the verified kind is ever taken at face value; anything else
  // (absent, unknown, or the explicit caller-asserted label) is the honest floor.
  const tenantAuthorization: TenantAuthorization =
    raw.tenant_authorization === "verified-learner-scope" ? "verified-learner-scope" : "caller-asserted";
  return {
    receiptId,
    requestId: raw.request_id,
    schemaVersion: raw.schema_version,
    promptVersion: typeof raw.prompt_version === "string" ? raw.prompt_version : null,
    route,
    modelFamily: raw.model_family,
    modelVersionHash: typeof versionHash === "string" ? versionHash : null,
    fallbackClass: fallbackClass as FallbackClass,
    fallbackReasonHash: typeof reasonHash === "string" && reasonHash ? reasonHash : null,
    attempts: typeof raw.attempts === "number" && raw.attempts >= 0 ? Math.floor(raw.attempts) : 0,
    cacheHit: raw.cache_hit === true,
    servingStage: typeof raw.serving_stage === "string" && raw.serving_stage ? raw.serving_stage : null,
    tenantAuthorization,
  };
}

function parseUsage(raw: unknown): BrainUsage {
  const r = isRecord(raw) ? raw : {};
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return { promptTokens: n(r.prompt_tokens), completionTokens: n(r.completion_tokens), costCents: n(r.cost_cents) };
}

/**
 * Error reader for BOTH shapes ai-svc emits: the ApiErrorEnvelope
 * `{ error: { code, message, retryable, details } }` (api_error) and the bare
 * `{ code, message, retryable }` dict ai_svc.auth's refusals use (the envelope
 * handler passes dict details through unchanged). A tenant-scope refusal must
 * be recognised in either shape — it is never allowed to degrade into text.
 */
export function readEnvelope(raw: unknown): { code: string; message: string; details: Record<string, unknown> } | null {
  if (!isRecord(raw)) return null;
  const e = isRecord(raw.error) ? raw.error : typeof raw.code === "string" ? raw : null;
  if (!e) return null;
  return {
    code: typeof e.code === "string" ? e.code : "",
    message: typeof e.message === "string" ? e.message : "",
    details: isRecord(e.details) ? e.details : {},
  };
}

async function readJson(res: Response): Promise<unknown | undefined> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

/**
 * One governed generation. Never retries. Never throws for transport or
 * gateway problems (those are `unavailable` outcomes so the caller's
 * deterministic floor can answer); throws only TenantScopeViolation and
 * GenerationAborted.
 */
export async function brainGenerate(
  req: BrainGenerateRequest,
  ctx: AuthContext,
  deps: ClientDeps = {},
): Promise<BrainGenerateOutcome> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? Date.now;
  const requestId = req.requestId ?? (deps.newRequestId ?? randomUUID)();

  // Tenant scope — fail closed BEFORE any network call: no auth context means no request; a
  // request whose resource tenant is not the actor's tenant is a violation, never served.
  if (!ctx.tenantId) {
    return { kind: "unavailable", requestId, reason: "missing_tenant_context", latencyMs: 0 };
  }
  if (req.tenantId !== ctx.tenantId) {
    throw new TenantScopeViolation(
      `brain generation ${requestId} names a tenant that is not the caller's authorized tenant`,
      requestId,
    );
  }
  if (req.signal?.aborted) throw new GenerationAborted(requestId);

  const config = resolveAiSvcConfig(env);
  if (!config) return { kind: "unavailable", requestId, reason: "unconfigured", latencyMs: 0 };

  const body = buildBrainGenerateBody(req, requestId, config);
  const timeoutMs = body.timeout_ms as number;

  // Cancellation + timeout share one controller; we remember WHICH fired so
  // a timeout is attributed honestly and a caller abort is never served.
  const controller = new AbortController();
  let timedOut = false;
  let callerAborted = false;
  const onCallerAbort = () => {
    callerAborted = true;
    controller.abort();
  };
  req.signal?.addEventListener("abort", onCallerAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const doFetch = deps.fetchImpl ?? fetch;
  const t0 = now();
  let res: Response;
  try {
    res = await doFetch(`${config.baseUrl}${BRAIN_GENERATE_PATH}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "x-internal-auth": config.token,
        "x-internal-service": "web-bff",
        "x-tenant-id": ctx.tenantId,
        "x-request-id": requestId,
        "x-aivo-schema-version": BRAIN_GENERATE_SCHEMA_VERSION,
        // B08: ai-svc reads the learner's ai_personalization consent from the
        // ledger for this id (third_party_ai_consent is ignored there).
        ...(req.learnerId ? { "x-aivo-learner-id": req.learnerId } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    req.signal?.removeEventListener("abort", onCallerAbort);
    if (callerAborted) throw new GenerationAborted(requestId);
    const latencyMs = now() - t0;
    if (timedOut) return { kind: "unavailable", requestId, reason: "timeout", latencyMs, detail: `client_timeout_${timeoutMs}ms` };
    const detail = err instanceof Error ? err.name : "unknown";
    return { kind: "unavailable", requestId, reason: "unreachable", latencyMs, detail };
  }
  clearTimeout(timer);
  req.signal?.removeEventListener("abort", onCallerAbort);
  const latencyMs = now() - t0;
  if (callerAborted) throw new GenerationAborted(requestId);

  const status = res.status;
  if (status === 200) {
    const json = await readJson(res);
    if (!isRecord(json)) return { kind: "unavailable", requestId, reason: "malformed_response", status, latencyMs };
    if (json.schema_version !== BRAIN_GENERATE_SCHEMA_VERSION || json.request_id !== requestId) {
      return { kind: "unavailable", requestId, reason: "schema_mismatch", status, latencyMs };
    }
    // Fail closed on a receipt-less answer FIRST: "every generation has a central routing receipt" is
    // enforced at this boundary as well as in ai-svc, not assumed of either side.
    const att = json.attribution;
    if (!isRecord(att) || typeof att.receipt_id !== "string" || !att.receipt_id) {
      return { kind: "unavailable", requestId, reason: "malformed_response", status, latencyMs, detail: "receipt" };
    }
    const attribution = parseAttribution(att);
    if (!attribution || typeof json.text !== "string") {
      return { kind: "unavailable", requestId, reason: "malformed_response", status, latencyMs, detail: "attribution" };
    }
    return { kind: "served", requestId, text: json.text, attribution, usage: parseUsage(json.usage), latencyMs };
  }

  const envelope = readEnvelope(await readJson(res));
  // The API error vocabulary is closed (aivo-intelligence-contracts), so the
  // refusal arrives as `forbidden` and names itself in details — matched on
  // the permission, never on the message text.
  if (status === 403 && envelope?.details?.permission === "third_party_ai") {
    // Not an error and not a scope violation: the transfer was refused
    // because nobody has granted it yet, and nothing left this system. The
    // caller renders a permission request, not a failure.
    return {
      kind: "consent_required",
      requestId,
      permission: "third_party_ai",
      message: envelope?.message || "third-party AI permission is required",
      status,
      latencyMs,
    };
  }
  if (status === 429 || status === 402) {
    if (envelope?.code === "quota-exhausted" || status === 402) {
      const d = envelope?.details ?? {};
      const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
      return {
        kind: "budget_refused",
        requestId,
        tenantId: typeof d.tenantId === "string" && d.tenantId ? d.tenantId : ctx.tenantId,
        spendCents: n(d.spendCents),
        capCents: n(d.capCents),
        message: envelope?.message || "central LLM budget refused the request",
        status,
      };
    }
    // A plain rate limit: unavailable, and NOT retried here.
    return { kind: "unavailable", requestId, reason: "http_4xx", status, latencyMs, detail: envelope?.code || "rate-limited" };
  }
  if (status === 403 && envelope?.code === "tenant-scope-violation") {
    throw new TenantScopeViolation(`ai-svc refused brain generation ${requestId}: tenant scope violation`, requestId);
  }
  if (status === 504) return { kind: "unavailable", requestId, reason: "timeout", status, latencyMs, detail: "gateway_timeout" };
  if (status >= 500) return { kind: "unavailable", requestId, reason: "http_5xx", status, latencyMs, detail: envelope?.code };
  return { kind: "unavailable", requestId, reason: "http_4xx", status, latencyMs, detail: envelope?.code };
}
