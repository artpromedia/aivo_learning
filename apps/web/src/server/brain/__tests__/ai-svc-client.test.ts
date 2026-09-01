/**
 * CC-06 — typed internal client for ai-svc's governed Brain generation route.
 *
 * Pins the wire contract the web Brain relies on (schema version, purpose,
 * surface, tenant authorization from the SERVER-SIDE auth context, request
 * id, model family, timeout, cancellation) and the outcome mapping (served /
 * budget_refused / unavailable; tenant-scope violation and caller abort
 * throw). Everything runs against an injected fetch — never a live call.
 */
import { describe, it, expect, vi } from "vitest";
import {
  BRAIN_GENERATE_PATH,
  BRAIN_GENERATE_SCHEMA_VERSION,
  DEFAULT_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  MIN_TIMEOUT_MS,
  GenerationAborted,
  TenantScopeViolation,
  brainGenerate,
  buildBrainGenerateBody,
  clampTimeoutMs,
  parseAttribution,
  resolveAiSvcConfig,
  aiSvcConfigured,
  type BrainGenerateRequest,
} from "../aiSvcClient";

const ENV = { AI_SVC_URL: "http://ai-svc.internal:8000/", AI_SVC_TOKEN: "internal-ai-token", NODE_ENV: "test" };
const CTX = { tenantId: "tenant-demo" };

function req(over: Partial<BrainGenerateRequest> = {}): BrainGenerateRequest {
  return {
    purpose: "tutor_turn",
    tenantId: "tenant-demo",
    learnerId: "liam",
    system: "PERSONA",
    prompt: "The learner asked: what is a quarter?",
    governedContext: "LEARNER CONTEXT — accommodations: extended time",
    maxTokens: 80,
    requestId: "req-fixed-1",
    ...over,
  };
}

function attributionJson(over: Record<string, unknown> = {}) {
  return {
    receipt_id: "11111111-1111-4111-8111-111111111111",
    request_id: "req-fixed-1",
    schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
    prompt_version: "web-brain/v1",
    route: "self-hosted",
    model_family: "aivo-educore",
    model_version_hash: "sha256:" + "ab".repeat(32),
    fallback_class: "none",
    fallback_reason_hash: null,
    attempts: 1,
    cache_hit: false,
    serving_stage: "canary",
    ...over,
  };
}

function servedJson(over: Record<string, unknown> = {}, attribution: Record<string, unknown> = {}) {
  return {
    schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
    request_id: "req-fixed-1",
    text: "A quarter is one of four equal parts.",
    attribution: attributionJson(attribution),
    usage: { prompt_tokens: 12, completion_tokens: 9, cost_cents: 0 },
    ...over,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** A fetch stub that records calls and answers from a queue of responses / throwers. */
function fetchStub(...answers: (Response | Error | ((init: RequestInit) => Promise<Response>))[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = answers.shift();
    if (next instanceof Error) throw next;
    if (typeof next === "function") return next(init ?? {});
    if (next) return next;
    throw new Error("fetch stub exhausted");
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

/** Resolves only when the request's signal aborts — models a hung upstream that honors abort. */
function hangUntilAbort(init: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init.signal;
    if (!signal) return; // never resolves — the test would time out, which is the failure we want to see
    if (signal.aborted) return reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
  });
}

describe("resolveAiSvcConfig — fail-closed configuration", () => {
  it("is unconfigured without AI_SVC_URL", () => {
    expect(resolveAiSvcConfig({})).toBeNull();
    expect(aiSvcConfigured({ AI_SVC_URL: "   " })).toBe(false);
  });
  it("uses the shared dev token outside production and strips a trailing slash", () => {
    const c = resolveAiSvcConfig({ AI_SVC_URL: "http://ai-svc.test///", NODE_ENV: "test" });
    expect(c).toEqual({ baseUrl: "http://ai-svc.test", token: "dev-tutor-svc-internal", modelFamily: null, defaultTimeoutMs: DEFAULT_TIMEOUT_MS });
  });
  it("refuses to run unauthenticated in production (no token → unconfigured)", () => {
    expect(resolveAiSvcConfig({ AI_SVC_URL: "http://ai-svc.test", NODE_ENV: "production" })).toBeNull();
    expect(resolveAiSvcConfig({ AI_SVC_URL: "http://ai-svc.test", NODE_ENV: "production", INTERNAL_AI_TOKEN: "t" })?.token).toBe("t");
  });
  it("accepts only an AIVO family as the model preference — hosted selection is central", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(resolveAiSvcConfig({ ...ENV, AI_SVC_BRAIN_MODEL_FAMILY: "aivo-educore" })?.modelFamily).toBe("aivo-educore");
    expect(resolveAiSvcConfig({ ...ENV, AI_SVC_BRAIN_MODEL_FAMILY: "claude-opus-4-8" })?.modelFamily).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it("clamps the timeout into the contract's bounds", () => {
    expect(clampTimeoutMs(undefined)).toBe(DEFAULT_TIMEOUT_MS);
    expect(clampTimeoutMs(5)).toBe(MIN_TIMEOUT_MS);
    expect(clampTimeoutMs(10_000_000)).toBe(MAX_TIMEOUT_MS);
    expect(clampTimeoutMs(2_500)).toBe(2_500);
    expect(resolveAiSvcConfig({ ...ENV, AI_SVC_BRAIN_TIMEOUT_MS: "3000" })?.defaultTimeoutMs).toBe(3000);
    expect(resolveAiSvcConfig({ ...ENV, AI_SVC_BRAIN_TIMEOUT_MS: "nope" })?.defaultTimeoutMs).toBe(DEFAULT_TIMEOUT_MS);
  });
});

describe("buildBrainGenerateBody — the wire contract", () => {
  it("carries schema version, purpose, surface, tenant, request id, governed context, family, timeout", () => {
    const body = buildBrainGenerateBody(req(), "req-1", { modelFamily: "aivo-educore", defaultTimeoutMs: 4000 });
    expect(body).toEqual({
      schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
      request_id: "req-1",
      purpose: "tutor_turn",
      surface: "web-brain",
      tenant_id: "tenant-demo",
      learner_id: "liam",
      model_family: "aivo-educore",
      system: "PERSONA",
      prompt: "The learner asked: what is a quarter?",
      governed_context: "LEARNER CONTEXT — accommodations: extended time",
      max_tokens: 80,
      timeout_ms: 4000,
      prompt_version: "web-brain/v1",
    });
  });
  it("never forwards a non-AIVO model family and nulls a blank governed context", () => {
    const body = buildBrainGenerateBody(req({ modelFamily: "gpt-5.5", governedContext: "  " }), "r", { modelFamily: null, defaultTimeoutMs: 1000 });
    expect(body.model_family).toBeNull();
    expect(body.governed_context).toBeNull();
    expect(body.max_tokens).toBe(80);
  });
});

describe("parseAttribution — provider internals cannot leak through the receipt", () => {
  it("accepts a well-formed self-hosted receipt", () => {
    const a = parseAttribution(attributionJson());
    expect(a).toMatchObject({ route: "self-hosted", modelFamily: "aivo-educore", fallbackClass: "none", servingStage: "canary", receiptId: "11111111-1111-4111-8111-111111111111" });
  });
  it("rejects a hosted answer that names a vendor model, and a self-hosted one without an AIVO family", () => {
    expect(parseAttribution(attributionJson({ route: "hosted-fallback", model_family: "anthropic/claude-opus-4-8" }))).toBeNull();
    expect(parseAttribution(attributionJson({ route: "self-hosted", model_family: "hosted" }))).toBeNull();
    expect(parseAttribution(attributionJson({ route: "hosted-fallback", model_family: "hosted", fallback_class: "self_hosted_unavailable", model_version_hash: null }))?.route).toBe("hosted-fallback");
  });
  it("rejects unknown routes / fallback classes / a missing receipt / a wrong version-hash shape", () => {
    expect(parseAttribution(attributionJson({ route: "direct-provider" }))).toBeNull();
    expect(parseAttribution(attributionJson({ fallback_class: "vendor_outage" }))).toBeNull();
    // Every served answer carries a central receipt: null / empty / absent → contract violation, never a null receipt.
    expect(parseAttribution(attributionJson({ receipt_id: null }))).toBeNull();
    expect(parseAttribution(attributionJson({ receipt_id: "" }))).toBeNull();
    const noReceipt: Record<string, unknown> = { ...attributionJson() };
    delete noReceipt.receipt_id;
    expect(parseAttribution(noReceipt)).toBeNull();
    // A self-hosted answer MUST carry a (keyed) version hash; a hosted answer MUST NOT carry one at all.
    expect(parseAttribution(attributionJson({ model_version_hash: "" }))).toBeNull();
    expect(parseAttribution(attributionJson({ model_version_hash: null }))).toBeNull();
    const hosted = { route: "hosted-fallback", model_family: "hosted", fallback_class: "self_hosted_unavailable", serving_stage: null };
    expect(parseAttribution(attributionJson({ ...hosted, model_version_hash: "sha256:" + "ab".repeat(32) }))).toBeNull();
    expect(parseAttribution(attributionJson({ ...hosted, model_version_hash: null }))?.modelVersionHash).toBeNull();
    expect(parseAttribution(null)).toBeNull();
  });
});

describe("brainGenerate — request contract", () => {
  it("POSTs to the governed route with internal auth, the auth-context tenant, request id and schema headers", async () => {
    const { fn, calls } = fetchStub(jsonResponse(200, servedJson()));
    const out = await brainGenerate(req(), CTX, { fetchImpl: fn, env: { ...ENV, AI_SVC_BRAIN_MODEL_FAMILY: "aivo-educore" } });
    expect(out.kind).toBe("served");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`http://ai-svc.internal:8000${BRAIN_GENERATE_PATH}`);
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers["x-internal-auth"]).toBe("internal-ai-token");
    expect(headers["x-tenant-id"]).toBe("tenant-demo");
    expect(headers["x-request-id"]).toBe("req-fixed-1");
    expect(headers["x-aivo-schema-version"]).toBe(BRAIN_GENERATE_SCHEMA_VERSION);
    expect(headers["x-internal-service"]).toBe("web-bff");
    expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain("x-api-key");
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.model_family).toBe("aivo-educore");
    expect(body.tenant_id).toBe("tenant-demo");
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
  });

  it("returns text, attribution and usage on 200", async () => {
    const { fn } = fetchStub(jsonResponse(200, servedJson({ usage: { prompt_tokens: 3, completion_tokens: 4, cost_cents: 2 } })));
    const out = await brainGenerate(req(), CTX, { fetchImpl: fn, env: ENV, now: (() => { let t = 100; return () => (t += 25); })() });
    expect(out.kind).toBe("served");
    if (out.kind !== "served") return;
    expect(out.text).toBe("A quarter is one of four equal parts.");
    expect(out.attribution.route).toBe("self-hosted");
    expect(out.attribution.modelFamily).toBe("aivo-educore");
    expect(out.usage).toEqual({ promptTokens: 3, completionTokens: 4, costCents: 2 });
    expect(out.latencyMs).toBe(25);
    expect(out.requestId).toBe("req-fixed-1");
  });
});

describe("brainGenerate — tenant isolation", () => {
  it("refuses a request whose tenant differs from the auth context BEFORE any network call", async () => {
    const { fn, calls } = fetchStub(jsonResponse(200, servedJson()));
    await expect(brainGenerate(req({ tenantId: "tenant-other" }), CTX, { fetchImpl: fn, env: ENV })).rejects.toBeInstanceOf(TenantScopeViolation);
    expect(calls).toHaveLength(0);
  });
  it("cannot be authorized without an auth-context tenant (no network call, honest outcome)", async () => {
    const { fn, calls } = fetchStub(jsonResponse(200, servedJson()));
    const out = await brainGenerate(req(), { tenantId: "" }, { fetchImpl: fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "missing_tenant_context" });
    expect(calls).toHaveLength(0);
  });
  it("surfaces ai-svc's own tenant-scope refusal as a violation, never as text", async () => {
    const { fn } = fetchStub(jsonResponse(403, { error: { code: "tenant-scope-violation", message: "no", retryable: false } }));
    await expect(brainGenerate(req(), CTX, { fetchImpl: fn, env: ENV })).rejects.toBeInstanceOf(TenantScopeViolation);
  });
});

describe("brainGenerate — refusals and failures are surfaced, never retried", () => {
  it("maps a 429 quota-exhausted envelope to budget_refused with the central figures (one call)", async () => {
    const { fn, calls } = fetchStub(
      jsonResponse(429, { error: { code: "quota-exhausted", message: "cap", retryable: false, details: { tenantId: "tenant-demo", spendCents: 8100, capCents: 8000 } } }),
    );
    const out = await brainGenerate(req(), CTX, { fetchImpl: fn, env: ENV });
    expect(out).toMatchObject({ kind: "budget_refused", tenantId: "tenant-demo", spendCents: 8100, capCents: 8000, status: 429 });
    expect(calls).toHaveLength(1);
  });
  it("treats 402 as a budget refusal too", async () => {
    const { fn } = fetchStub(jsonResponse(402, { error: { code: "quota-exhausted", message: "payment", retryable: false } }));
    const out = await brainGenerate(req(), CTX, { fetchImpl: fn, env: ENV });
    expect(out.kind).toBe("budget_refused");
  });
  it("a plain rate limit is unavailable (not a budget refusal) and still not retried", async () => {
    const { fn, calls } = fetchStub(jsonResponse(429, { error: { code: "rate-limited", message: "slow down", retryable: true } }));
    const out = await brainGenerate(req(), CTX, { fetchImpl: fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "http_4xx", status: 429 });
    expect(calls).toHaveLength(1);
  });
  it("5xx → http_5xx, 504 → timeout, transport error → unreachable", async () => {
    let out = await brainGenerate(req(), CTX, { fetchImpl: fetchStub(jsonResponse(503, { error: { code: "dependency-unavailable", message: "x", retryable: true } })).fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "http_5xx", status: 503 });
    out = await brainGenerate(req(), CTX, { fetchImpl: fetchStub(jsonResponse(504, { error: { code: "dependency-unavailable", message: "x", retryable: true } })).fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "timeout", status: 504 });
    out = await brainGenerate(req(), CTX, { fetchImpl: fetchStub(Object.assign(new Error("ECONNREFUSED"), { name: "TypeError" })).fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "unreachable", detail: "TypeError" });
  });
  it("malformed bodies and schema/request-id mismatches are unavailable, never trusted", async () => {
    let out = await brainGenerate(req(), CTX, { fetchImpl: fetchStub(new Response("not json", { status: 200 })).fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "malformed_response" });
    out = await brainGenerate(req(), CTX, { fetchImpl: fetchStub(jsonResponse(200, servedJson({ schema_version: "aivo.brain-generate.v9" }))).fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "schema_mismatch" });
    out = await brainGenerate(req(), CTX, { fetchImpl: fetchStub(jsonResponse(200, servedJson({ request_id: "someone-elses" }))).fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "schema_mismatch" });
    out = await brainGenerate(req(), CTX, { fetchImpl: fetchStub(jsonResponse(200, servedJson({}, { model_family: "anthropic/claude-opus-4-8", route: "hosted-fallback", model_version_hash: null }))).fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "malformed_response", detail: "attribution" });
  });
  it("a 200 whose attribution carries no central receipt id is unavailable (receipt), never served", async () => {
    for (const receipt of [null, "", undefined]) {
      const { fn } = fetchStub(jsonResponse(200, servedJson({}, { receipt_id: receipt })));
      const out = await brainGenerate(req(), CTX, { fetchImpl: fn, env: ENV });
      expect(out).toMatchObject({ kind: "unavailable", reason: "malformed_response", detail: "receipt", status: 200 });
    }
    const { fn } = fetchStub(jsonResponse(200, servedJson({ attribution: undefined })));
    expect(await brainGenerate(req(), CTX, { fetchImpl: fn, env: ENV })).toMatchObject({ kind: "unavailable", reason: "malformed_response", detail: "receipt" });
  });
  it("is unconfigured without AI_SVC_URL — no network call", async () => {
    const { fn, calls } = fetchStub(jsonResponse(200, servedJson()));
    const out = await brainGenerate(req(), CTX, { fetchImpl: fn, env: {} });
    expect(out).toMatchObject({ kind: "unavailable", reason: "unconfigured" });
    expect(calls).toHaveLength(0);
  });
});

describe("brainGenerate — timeout and cancellation", () => {
  it("aborts a hung upstream at the timeout and reports it honestly", async () => {
    const { fn, calls } = fetchStub(hangUntilAbort);
    const started = Date.now();
    const out = await brainGenerate(req({ timeoutMs: MIN_TIMEOUT_MS }), CTX, { fetchImpl: fn, env: ENV });
    expect(out).toMatchObject({ kind: "unavailable", reason: "timeout", detail: `client_timeout_${MIN_TIMEOUT_MS}ms` });
    expect(Date.now() - started).toBeGreaterThanOrEqual(MIN_TIMEOUT_MS - 50);
    expect(Date.now() - started).toBeLessThan(MIN_TIMEOUT_MS + 2000);
    expect(calls).toHaveLength(1);
  });
  it("propagates caller cancellation to the request and throws GenerationAborted (no result)", async () => {
    const controller = new AbortController();
    const { fn, calls } = fetchStub(hangUntilAbort);
    const pending = brainGenerate(req({ signal: controller.signal }), CTX, { fetchImpl: fn, env: ENV });
    setTimeout(() => controller.abort(), 20);
    await expect(pending).rejects.toBeInstanceOf(GenerationAborted);
    expect((calls[0].init.signal as AbortSignal).aborted).toBe(true);
  });
  it("a pre-aborted signal throws before any network call", async () => {
    const controller = new AbortController();
    controller.abort();
    const { fn, calls } = fetchStub(jsonResponse(200, servedJson()));
    await expect(brainGenerate(req({ signal: controller.signal }), CTX, { fetchImpl: fn, env: ENV })).rejects.toBeInstanceOf(GenerationAborted);
    expect(calls).toHaveLength(0);
  });
});
