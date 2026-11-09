/**
 * The ai-svc gateway provider: the platform's governed generation route,
 * `POST /api/ai/brain/generate` (schema `aivo.brain-generate.v1`,
 * services/ai-svc/src/ai_svc/routes/brain_generate.py), with the field rules
 * of its two existing clients (apps/web/src/server/brain/aiSvcClient.ts and
 * services/brain-svc/src/brain_svc/services/ai_svc_client.py):
 *
 * - wire purpose `brain_generic` (learner-less), the pipeline's own purpose
 *   in `prompt_version`, as brain-svc does;
 * - `learner_id: null`, `governed_context: null`,
 *   `third_party_ai_consent: false`: no learner, no learner context;
 * - `tenant_id` and `X-Tenant-Id`: the operator's isolated budget tenant
 *   (brain-svc's OperatorGrant posture), never a learner tenant;
 * - `model_family: null`: the central router decides; a caller never names
 *   a vendor model;
 * - the whole instruction in `prompt`, because a self-hosted model never
 *   sees `system` (brain_generate.py, KNOWN LIMITATION).
 *
 * The provider never retries. Anything but a served answer with a central
 * receipt is `ProviderUnavailable`, and those fields fail.
 *
 * ai-svc admits this caller as the `content-pipeline` surface (decided by
 * the owner; design note, decision 8). On that surface ai-svc routes the
 * request as synthetic, program-authored traffic (the serving plane is told
 * `trafficDataClass: synthetic`), and refuses a learner id, learner
 * context, a consent assertion, a learner-bound purpose or a pinned model
 * family before any gateway call. The body built here never sends any of
 * them (`assertGatewayBody`).
 *
 * A live run is still refused unless `gatewayPreflight` passes: an explicit
 * `--live`, AI_SVC_URL, a real token, a budget tenant, a unit limit, and an
 * ai-svc contract (read from this checkout) that admits the surface.
 */
import { randomUUID } from "node:crypto";
import { ProviderUnavailable, type ProviderResult, type ProviderUsage, type TranslationProvider } from "./provider.js";
import { buildBackTranslatePrompt, buildDraftPrompt, parseProviderJson, type BackTranslateRequest, type DraftRequest } from "./request.js";

export const GATEWAY_PROVIDER_ID = "ai-svc-gateway";
export const GATEWAY_SCHEMA_VERSION = "aivo.brain-generate.v1";
export const GATEWAY_PATH = "/api/ai/brain/generate";
export const GATEWAY_PURPOSE = "brain_generic";
/** The caller label ai-svc admits for this pipeline (brain_generate.py SURFACES, CONTENT_SURFACES). */
export const GATEWAY_SURFACE = "content-pipeline";
export const DRAFT_PROMPT_VERSION = "content-translate/v1";
export const BACK_TRANSLATE_PROMPT_VERSION = "content-back-translate/v1";
/** Twin literals of brain_generate.py (MAX_PROMPT_CHARS, MAX_SYSTEM_CHARS, MAX_TOKENS_CEILING, MAX_TIMEOUT_MS). */
export const GATEWAY_CAPS = { maxPromptChars: 32_000, maxSystemChars: 16_000, maxTokens: 4_096, maxTimeoutMs: 120_000 } as const;
/** The ai-svc source the preflight reads, relative to the repository root. */
export const GATEWAY_CONTRACT_PATH = "services/ai-svc/src/ai_svc/routes/brain_generate.py";

const SYSTEM_PROMPT = "You translate children's learning content. Follow the rules in the user message exactly and answer with JSON only.";
const TOKEN_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export interface GatewayConfig {
  baseUrl: string;
  token: string;
  budgetTenantId: string;
  timeoutMs: number;
  /** Reject a hosted-fallback answer (`route_not_allowed`). */
  selfHostedOnly: boolean;
}

export interface GatewayContract {
  schemaVersion: string | null;
  purposes: string[];
  surfaces: string[];
  surfaceLiteral: string[];
  /** Surfaces ai-svc routes as synthetic and closes to learner data. */
  contentSurfaces: string[];
}

function quoted(list: string | undefined): string[] {
  return [...(list ?? "").matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}

/** Read the twin literals from ai-svc's brain_generate.py source text. */
export function readGatewayContract(source: string): GatewayContract {
  return {
    schemaVersion: /^SCHEMA_VERSION\s*=\s*"([^"]+)"/m.exec(source)?.[1] ?? null,
    purposes: quoted(/^PURPOSES\s*=\s*\(([^)]*)\)/m.exec(source)?.[1]),
    surfaces: quoted(/^SURFACES\s*=\s*\(([^)]*)\)/m.exec(source)?.[1]),
    surfaceLiteral: quoted(/^\s+surface:\s*Literal\[([^\]]*)\]/m.exec(source)?.[1]),
    contentSurfaces: quoted(/^CONTENT_SURFACES\s*=\s*\(([^)]*)\)/m.exec(source)?.[1]),
  };
}

export type Preflight = { ok: true; config: GatewayConfig } | { ok: false; reasons: string[] };

/**
 * Whether a live run may start. Each condition is required; every unmet one
 * is listed. Values are never echoed (only variable names).
 */
export function gatewayPreflight(args: {
  live: boolean;
  env: Record<string, string | undefined>;
  limitUnits: number | null | undefined;
  contractSource: string | null;
  selfHostedOnly?: boolean;
  timeoutMs?: number;
}): Preflight {
  const reasons: string[] = [];
  if (!args.live) reasons.push("--live was not given: without it the pipeline uses the fake provider");
  const baseUrl = (args.env.AI_SVC_URL ?? "").trim().replace(/\/+$/, "");
  if (!baseUrl) reasons.push("AI_SVC_URL is not set (there is no default for a live run)");
  const token = (args.env.AI_SVC_TOKEN ?? "").trim() || (args.env.INTERNAL_AI_TOKEN ?? "").trim();
  if (!token) reasons.push("INTERNAL_AI_TOKEN (or AI_SVC_TOKEN) is not set; the development token is never used for a live run");
  const tenant = (args.env.AIVO_CONTENT_TRANSLATE_BUDGET_TENANT ?? "").trim();
  if (!tenant) reasons.push("AIVO_CONTENT_TRANSLATE_BUDGET_TENANT is not set (the isolated operator budget tenant)");
  else if (!TOKEN_PATTERN.test(tenant)) reasons.push("AIVO_CONTENT_TRANSLATE_BUDGET_TENANT must match [A-Za-z0-9._:-]{1,128}");
  if (!(typeof args.limitUnits === "number" && Number.isInteger(args.limitUnits) && args.limitUnits > 0)) {
    reasons.push("--limit <units> is required for a live run");
  }
  if (args.contractSource === null) {
    reasons.push(`${GATEWAY_CONTRACT_PATH} was not found: run from a repository checkout`);
  } else {
    const contract = readGatewayContract(args.contractSource);
    if (contract.schemaVersion !== GATEWAY_SCHEMA_VERSION) reasons.push(`ai-svc's schema version is ${contract.schemaVersion ?? "unknown"}, not ${GATEWAY_SCHEMA_VERSION}`);
    if (!contract.purposes.includes(GATEWAY_PURPOSE)) reasons.push(`ai-svc's PURPOSES does not admit ${GATEWAY_PURPOSE}`);
    if (!contract.surfaces.includes(GATEWAY_SURFACE) || !contract.surfaceLiteral.includes(GATEWAY_SURFACE)) {
      reasons.push(`ai-svc's brain-generate contract does not admit the surface "${GATEWAY_SURFACE}" (SURFACES and BrainGenerateRequest.surface); this checkout's ai-svc is older than docs/i18n/kt2-translation-pipeline-design.md decision 8`);
    } else if (!contract.contentSurfaces.includes(GATEWAY_SURFACE)) {
      reasons.push(`ai-svc admits "${GATEWAY_SURFACE}" but not as a content surface (CONTENT_SURFACES): its traffic would not be routed as synthetic or closed to learner data`);
    }
  }
  if (reasons.length > 0) return { ok: false, reasons };
  const timeoutMs = Math.max(1_000, Math.min(GATEWAY_CAPS.maxTimeoutMs, Math.floor(args.timeoutMs ?? 60_000)));
  return { ok: true, config: { baseUrl, token, budgetTenantId: tenant, timeoutMs, selfHostedOnly: args.selfHostedOnly === true } };
}

const BODY_KEYS = [
  "schema_version", "request_id", "purpose", "surface", "tenant_id", "learner_id", "model_family", "system", "prompt",
  "governed_context", "max_tokens", "timeout_ms", "prompt_version", "third_party_ai_consent",
] as const;

/** The wire body. Pure, so the contract is testable. */
export function buildGatewayBody(args: {
  requestId: string;
  tenantId: string;
  prompt: string;
  promptVersion: string;
  maxTokens: number;
  timeoutMs: number;
}): Record<(typeof BODY_KEYS)[number], unknown> {
  return {
    schema_version: GATEWAY_SCHEMA_VERSION,
    request_id: args.requestId,
    purpose: GATEWAY_PURPOSE,
    surface: GATEWAY_SURFACE,
    tenant_id: args.tenantId,
    learner_id: null,
    model_family: null,
    system: SYSTEM_PROMPT,
    prompt: args.prompt,
    governed_context: null,
    max_tokens: Math.max(1, Math.min(GATEWAY_CAPS.maxTokens, Math.floor(args.maxTokens))),
    timeout_ms: args.timeoutMs,
    prompt_version: args.promptVersion,
    third_party_ai_consent: false,
  };
}

/** Throws unless `body` is exactly the shape above, with no learner and no learner context. */
export function assertGatewayBody(body: Record<string, unknown>): void {
  const keys = Object.keys(body);
  const extra = keys.filter((k) => !(BODY_KEYS as readonly string[]).includes(k));
  if (extra.length > 0 || keys.length !== BODY_KEYS.length) throw new Error(`gateway body has unexpected keys: ${extra.join(", ") || "(missing keys)"}`);
  if (body.learner_id !== null) throw new Error("gateway body must not name a learner");
  if (body.governed_context !== null) throw new Error("gateway body must not carry learner context");
  if (body.third_party_ai_consent !== false) throw new Error("gateway body asserts no learner consent");
  if (body.purpose !== GATEWAY_PURPOSE || body.surface !== GATEWAY_SURFACE) throw new Error("gateway body purpose or surface is wrong");
  if (body.model_family !== null) throw new Error("gateway body must not choose a model");
  if (typeof body.prompt !== "string" || body.prompt.length > GATEWAY_CAPS.maxPromptChars) throw new Error("gateway prompt is missing or over the cap");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function usageOf(raw: unknown): ProviderUsage {
  const r = isRecord(raw) ? raw : {};
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return { promptTokens: n(r.prompt_tokens), completionTokens: n(r.completion_tokens), costCents: n(r.cost_cents) };
}

/** A completion budget for a chunk: about 1.2 tokens per English character, plus room for JSON. */
function maxTokensFor(chars: number): number {
  return Math.max(256, Math.min(GATEWAY_CAPS.maxTokens, 200 + Math.ceil(chars * 1.2)));
}

export function createGatewayProvider(
  config: GatewayConfig,
  deps: { fetchImpl?: typeof fetch; newRequestId?: () => string } = {},
): TranslationProvider {
  const doFetch = deps.fetchImpl ?? fetch;
  const newId = deps.newRequestId ?? (() => `ctr-${randomUUID()}`);

  async function call(prompt: string, promptVersion: string, paths: string[], chars: number): Promise<ProviderResult> {
    const requestId = newId();
    const body = buildGatewayBody({ requestId, tenantId: config.budgetTenantId, prompt, promptVersion, maxTokens: maxTokensFor(chars), timeoutMs: config.timeoutMs });
    assertGatewayBody(body);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs + 5_000);
    let res: Response;
    try {
      res = await doFetch(`${config.baseUrl}${GATEWAY_PATH}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "x-internal-auth": config.token,
          "x-internal-service": "content-translate",
          "x-tenant-id": config.budgetTenantId,
          "x-request-id": requestId,
          "x-aivo-schema-version": GATEWAY_SCHEMA_VERSION,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      throw new ProviderUnavailable("provider_unavailable", `gateway unreachable (${error instanceof Error ? error.name : "error"})`);
    } finally {
      clearTimeout(timer);
    }
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      json = undefined;
    }
    if (res.status !== 200) {
      const envelope = isRecord(json) ? (isRecord(json.error) ? json.error : isRecord(json.detail) && isRecord(json.detail.error) ? json.detail.error : json) : {};
      const code = isRecord(envelope) && typeof envelope.code === "string" ? envelope.code : "";
      // A 4xx (budget refusal, credentials, contract) would repeat on every
      // call, so it stops the run; never retried here either way.
      const stop = res.status >= 400 && res.status < 500;
      throw new ProviderUnavailable("provider_unavailable", `gateway answered ${res.status}${code ? ` ${code}` : ""}`, undefined, null, stop);
    }
    if (!isRecord(json) || json.schema_version !== GATEWAY_SCHEMA_VERSION || json.request_id !== requestId || typeof json.text !== "string") {
      throw new ProviderUnavailable("provider_unavailable", "gateway answer does not match the contract");
    }
    const attribution = isRecord(json.attribution) ? json.attribution : null;
    const receiptId = attribution && typeof attribution.receipt_id === "string" && attribution.receipt_id ? attribution.receipt_id : null;
    const route = attribution?.route;
    const family = attribution?.model_family;
    if (!receiptId || (route !== "self-hosted" && route !== "hosted-fallback") || typeof family !== "string" || !family) {
      throw new ProviderUnavailable("provider_unavailable", "gateway answer has no central routing receipt");
    }
    const usage = usageOf(json.usage);
    if (config.selfHostedOnly && route === "hosted-fallback") {
      throw new ProviderUnavailable("route_not_allowed", "the gateway answered from the hosted fallback and --self-hosted-only is set", usage, receiptId);
    }
    return { texts: parseProviderJson(json.text, paths), provider: `ai-svc:${route}`, model: family, route, receiptId, usage };
  }

  return {
    id: GATEWAY_PROVIDER_ID,
    live: true,
    draft(request: DraftRequest) {
      const chars = request.fields.reduce((n, f) => n + f.text.length, 0);
      return call(buildDraftPrompt(request), DRAFT_PROMPT_VERSION, request.fields.map((f) => f.path), chars);
    },
    backTranslate(request: BackTranslateRequest) {
      const chars = request.fields.reduce((n, f) => n + f.text.length, 0);
      return call(buildBackTranslatePrompt(request), BACK_TRANSLATE_PROMPT_VERSION, request.fields.map((f) => f.path), chars);
    },
  };
}
