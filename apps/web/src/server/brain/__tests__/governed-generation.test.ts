/**
 * CC-06 — `generate()` end-to-end over the governed ai-svc path (fetch stubbed at
 * the HTTP boundary; no live call, no DB).
 *
 * Proves, for the web Brain's ONLY model path:
 *   - self-hosted success carries the central attribution (route, AIVO family,
 *     receipt id) into the result AND the trace;
 *   - hosted fallback is a CENTRAL decision reflected in the receipt — the web
 *     never learns a vendor model id and records the central cost;
 *   - total failure (unreachable / 5xx / malformed / empty) degrades to the
 *     deterministic floor, attributed as `deterministic-fallback` + reason;
 *   - a central budget refusal (429/402) is surfaced as BudgetExceeded with
 *     ONE call — no retry storm; the local ledger fast-fails before the call;
 *   - timeout → deterministic floor; caller cancellation → GenerationAborted
 *     (never canned text); tenant-scope violation → thrown, never text;
 *   - attribution is present on EVERY generation, and the only host the web
 *     ever contacts is AI_SVC_URL — no AIVO model id can reach a provider.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { generate, BudgetExceeded, GenerationAborted, TenantScopeViolation, hasModelAccess, brainModelName, BRAIN_GENERATE_SCHEMA_VERSION } from "../llm";
import { __setTraceSink, type LlmTrace } from "../llmTrace";
import { _resetLedgerForTests, addSpend, spentToday } from "../llmBudget";
import { MIN_TIMEOUT_MS } from "../aiSvcClient";

const ENV = { AI_SVC_URL: "http://ai-svc.internal:8000", AI_SVC_TOKEN: "internal-ai-token", NODE_ENV: "test" };
const INPUT = {
  system: "PERSONA",
  prompt: "Situation: keep going.",
  fallback: "CANNED LINE",
  cachedContext: "LEARNER CONTEXT — extended time",
  tenantId: "tenant-demo",
  learnerId: "liam",
  requestId: "req-gen-1",
};

function attribution(over: Record<string, unknown> = {}) {
  return {
    receipt_id: "22222222-2222-4222-8222-222222222222",
    request_id: "req-gen-1",
    schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
    prompt_version: "web-brain/v1",
    route: "self-hosted",
    model_family: "aivo-educore",
    model_version_hash: "sha256:" + "cd".repeat(32),
    fallback_class: "none",
    fallback_reason_hash: null,
    attempts: 1,
    cache_hit: false,
    serving_stage: "canary",
    tenant_authorization: "verified-learner-scope",
    ...over,
  };
}
function served(text = "Great thinking — keep going!", att: Record<string, unknown> = {}, usage = { prompt_tokens: 40, completion_tokens: 12, cost_cents: 0 }) {
  return new Response(JSON.stringify({ schema_version: BRAIN_GENERATE_SCHEMA_VERSION, request_id: "req-gen-1", text, attribution: attribution(att), usage }), { status: 200 });
}
function envelope(status: number, code: string, details?: Record<string, unknown>) {
  return new Response(JSON.stringify({ error: { code, message: code, retryable: false, ...(details ? { details } : {}) } }), { status });
}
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
function hangUntilAbort(init: RequestInit): Promise<Response> {
  return new Promise((_r, reject) => {
    init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
  });
}

let traces: LlmTrace[];
beforeEach(() => {
  traces = [];
  __setTraceSink((t) => traces.push(t));
  _resetLedgerForTests();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  __setTraceSink(null);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("self-hosted success", () => {
  it("returns the text with the central attribution and traces route + receipt + AIVO family", async () => {
    const { fn, calls } = fetchStub(served());
    const r = await generate(INPUT, { fetchImpl: fn, env: ENV });
    expect(r.text).toBe("Great thinking — keep going!");
    expect(r.model).toBe("aivo-educore");
    expect(r.grounded).toBe(false);
    expect(r.attribution).toMatchObject({
      route: "self-hosted",
      receiptId: "22222222-2222-4222-8222-222222222222",
      modelFamily: "aivo-educore",
      requestId: "req-gen-1",
      schemaVersion: BRAIN_GENERATE_SCHEMA_VERSION,
      fallbackClass: "none",
      servingStage: "canary",
    });
    expect(r.attribution.fallbackReason).toBeUndefined();
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ model: "aivo-educore", route: "self-hosted", receiptId: "22222222-2222-4222-8222-222222222222", requestId: "req-gen-1", grounded: false, costUsd: 0, promptTokens: 40, completionTokens: 12, tenantId: "tenant-demo", learnerId: "liam" });
    expect(spentToday("tenant-demo")).toBe(0);
    // Governed context rides as the minimized prefix; the purpose defaults to the closed vocabulary.
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.governed_context).toBe("LEARNER CONTEXT — extended time");
    expect(body.purpose).toBe("brain_generic");
    expect(body.max_tokens).toBe(600);
  });
});

describe("hosted fallback — a central decision reflected in the receipt", () => {
  it("attributes hosted-fallback with the opaque family, records the central cost, and never learns a vendor id", async () => {
    const { fn } = fetchStub(
      served("Sure!", { route: "hosted-fallback", model_family: "hosted", model_version_hash: null, fallback_class: "self_hosted_unavailable", fallback_reason_hash: "hmac-sha256:" + "ef".repeat(32), attempts: 3, serving_stage: null, cache_hit: true }, { prompt_tokens: 1000, completion_tokens: 200, cost_cents: 3 }),
    );
    const r = await generate({ ...INPUT, purpose: "tutor_turn" }, { fetchImpl: fn, env: ENV });
    expect(r.model).toBe("hosted");
    // A hosted answer carries no version hash (the web never holds even a digest of a vendor model id).
    expect(r.attribution).toMatchObject({ route: "hosted-fallback", modelFamily: "hosted", modelVersionHash: null, fallbackClass: "self_hosted_unavailable", fallbackReasonHash: "hmac-sha256:" + "ef".repeat(32), cacheHit: true });
    const dumped = JSON.stringify(r);
    for (const leak of ["anthropic", "claude", "openai", "gemini"]) expect(dumped).not.toContain(leak);
    expect(traces[0]).toMatchObject({ model: "hosted", route: "hosted-fallback", costUsd: 0.03, cacheHit: true });
    expect(spentToday("tenant-demo")).toBeCloseTo(0.03, 6);
  });
});

describe("total failure → deterministic fallback, attributed", () => {
  it.each([
    ["unreachable", () => fetchStub(Object.assign(new Error("ECONNREFUSED"), { name: "TypeError" }))],
    ["http_5xx", () => fetchStub(envelope(503, "dependency-unavailable"))],
    ["malformed_response", () => fetchStub(new Response("<html>", { status: 200 }))],
    ["schema_mismatch", () => fetchStub(new Response(JSON.stringify({ schema_version: "v0", request_id: "req-gen-1", text: "x", attribution: attribution() }), { status: 200 }))],
  ])("%s → canned text with route deterministic-fallback and the reason on result + trace", async (reason, mk) => {
    const { fn, calls } = mk();
    const r = await generate(INPUT, { fetchImpl: fn, env: ENV });
    expect(r).toMatchObject({ text: "CANNED LINE", model: "deterministic", grounded: true });
    expect(r.attribution).toMatchObject({ route: "deterministic-fallback", fallbackReason: reason, modelFamily: "deterministic", receiptId: null, requestId: "req-gen-1" });
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ model: "deterministic", route: "deterministic-fallback", fallbackReason: reason, grounded: true, costUsd: 0, receiptId: null });
    expect(calls).toHaveLength(1); // no retry
  });

  it("an empty central completion degrades to the floor but keeps the central receipt id", async () => {
    const { fn } = fetchStub(served("   "));
    const r = await generate(INPUT, { fetchImpl: fn, env: ENV });
    expect(r.text).toBe("CANNED LINE");
    expect(r.attribution).toMatchObject({ route: "deterministic-fallback", fallbackReason: "empty_completion", receiptId: "22222222-2222-4222-8222-222222222222" });
    expect(traces[0].receiptId).toBe("22222222-2222-4222-8222-222222222222");
  });

  it("a served answer with no central receipt id is never trusted: the floor answers (malformed_response), receiptId null", async () => {
    const { fn } = fetchStub(served("text with no receipt", { receipt_id: null }));
    const r = await generate(INPUT, { fetchImpl: fn, env: ENV });
    expect(r.text).toBe("CANNED LINE");
    expect(r.grounded).toBe(true);
    expect(r.attribution).toMatchObject({ route: "deterministic-fallback", fallbackReason: "malformed_response", receiptId: null, modelFamily: "deterministic" });
    expect(traces[0]).toMatchObject({ route: "deterministic-fallback", fallbackReason: "malformed_response", receiptId: null });
  });

  it("no AI_SVC_URL → deterministic floor with reason unconfigured and no network call (CI posture)", async () => {
    const { fn, calls } = fetchStub(served());
    const r = await generate(INPUT, { fetchImpl: fn, env: {} });
    expect(r.attribution).toMatchObject({ route: "deterministic-fallback", fallbackReason: "unconfigured" });
    expect(calls).toHaveLength(0);
    expect(traces[0].fallbackReason).toBe("unconfigured");
  });

  it("no tenant context → fail closed to the floor (missing_tenant_context), no network call, no trace — and a structured warning, never silent", async () => {
    const { fn, calls } = fetchStub(served());
    const r = await generate({ system: "s", prompt: "p", fallback: "F", purpose: "iep_notice", requestId: "req-no-tenant" }, { fetchImpl: fn, env: ENV });
    expect(r.attribution).toMatchObject({ route: "deterministic-fallback", fallbackReason: "missing_tenant_context" });
    expect(calls).toHaveLength(0);
    expect(traces).toHaveLength(0);
    // The omission is a caller-contract bug: with ai-svc configured it must be visible to operators.
    const warned = (console.warn as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((c) => String(c[0]));
    const line = warned.find((w) => w.includes('"name":"llm.governed_path_unavailable"') && w.includes('"reason":"missing_tenant_context"'));
    expect(line).toBeDefined();
    expect(JSON.parse(line as string)).toMatchObject({ requestId: "req-no-tenant", purpose: "iep_notice" });
  });
});

describe("budget refusal — surfaced, never retried", () => {
  it("central 429 quota-exhausted → BudgetExceeded (central) after exactly one call; no trace, no spend", async () => {
    const { fn, calls } = fetchStub(envelope(429, "quota-exhausted", { tenantId: "tenant-demo", spendCents: 8100, capCents: 8000 }));
    const err = await generate(INPUT, { fetchImpl: fn, env: ENV }).catch((e) => e);
    expect(err).toBeInstanceOf(BudgetExceeded);
    expect(err.central).toBe(true);
    expect(err.tenantId).toBe("tenant-demo");
    expect(err.spentUsd).toBeCloseTo(81, 6);
    expect(err.capUsd).toBeCloseTo(80, 6);
    expect(calls).toHaveLength(1);
    expect(traces).toHaveLength(0);
    expect(spentToday("tenant-demo")).toBe(0);
  });
  it("central 402 → BudgetExceeded too", async () => {
    const { fn } = fetchStub(envelope(402, "quota-exhausted", { spendCents: 10, capCents: 5 }));
    await expect(generate(INPUT, { fetchImpl: fn, env: ENV })).rejects.toBeInstanceOf(BudgetExceeded);
  });
  it("the local ledger fast-fails BEFORE the governed call when this replica is over cap", async () => {
    vi.stubEnv("AI_DAILY_TENANT_CAP_USD", "1");
    _resetLedgerForTests();
    addSpend("tenant-demo", 1);
    const { fn, calls } = fetchStub(served());
    await expect(generate(INPUT, { fetchImpl: fn, env: ENV })).rejects.toBeInstanceOf(BudgetExceeded);
    expect(calls).toHaveLength(0);
  });
  it("the local cap is NOT enforced when only the deterministic floor can run (no AI_SVC_URL)", async () => {
    vi.stubEnv("AI_DAILY_TENANT_CAP_USD", "1");
    _resetLedgerForTests();
    addSpend("tenant-demo", 999);
    const r = await generate(INPUT, { env: {} });
    expect(r.grounded).toBe(true);
  });
});

describe("timeout, cancellation, tenant isolation", () => {
  it("a hung ai-svc is cut at the timeout and the floor answers with reason timeout", async () => {
    const { fn } = fetchStub(hangUntilAbort);
    const started = Date.now();
    const r = await generate({ ...INPUT, timeoutMs: MIN_TIMEOUT_MS }, { fetchImpl: fn, env: ENV });
    expect(r.attribution).toMatchObject({ route: "deterministic-fallback", fallbackReason: "timeout" });
    expect(r.text).toBe("CANNED LINE");
    expect(Date.now() - started).toBeLessThan(MIN_TIMEOUT_MS + 2000);
    expect(traces[0].fallbackReason).toBe("timeout");
  });
  it("caller cancellation propagates (AbortSignal) and throws GenerationAborted — no canned text, no trace", async () => {
    const controller = new AbortController();
    const { fn, calls } = fetchStub(hangUntilAbort);
    const pending = generate({ ...INPUT, signal: controller.signal }, { fetchImpl: fn, env: ENV });
    setTimeout(() => controller.abort(), 20);
    await expect(pending).rejects.toBeInstanceOf(GenerationAborted);
    expect((calls[0].init.signal as AbortSignal).aborted).toBe(true);
    expect(traces).toHaveLength(0);
  });
  it("the tenant header is the server-side auth context and a cross-tenant refusal from ai-svc is thrown, never served", async () => {
    const { fn, calls } = fetchStub(envelope(403, "tenant-scope-violation"));
    await expect(generate(INPUT, { fetchImpl: fn, env: ENV })).rejects.toBeInstanceOf(TenantScopeViolation);
    expect((calls[0].init.headers as Record<string, string>)["x-tenant-id"]).toBe("tenant-demo");
    expect(JSON.parse(String(calls[0].init.body)).tenant_id).toBe("tenant-demo");
    expect(traces).toHaveLength(0);
  });
  it("a DISTINCT auth context (the actor's tenant) that disagrees with the resource tenant is refused before any network call — no text, no trace, no spend", async () => {
    const { fn, calls } = fetchStub(served());
    await expect(generate({ ...INPUT, auth: { tenantId: "tenant-elsewhere" } }, { fetchImpl: fn, env: ENV })).rejects.toBeInstanceOf(TenantScopeViolation);
    expect(calls).toHaveLength(0);
    expect(traces).toHaveLength(0);
    expect(spentToday("tenant-demo")).toBe(0);
  });
  it("with a distinct auth context that agrees, the header carries the ACTOR's tenant and the body the resource tenant (equal), and the served attribution reports ai-svc's verified-learner-scope", async () => {
    const { fn, calls } = fetchStub(served());
    const r = await generate({ ...INPUT, auth: { tenantId: "tenant-demo" } }, { fetchImpl: fn, env: ENV });
    expect((calls[0].init.headers as Record<string, string>)["x-tenant-id"]).toBe("tenant-demo");
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ tenant_id: "tenant-demo", learner_id: "liam" });
    expect(r.attribution.tenantAuthorization).toBe("verified-learner-scope");
  });
  it("tenantAuthorization is what ai-svc enforced: caller-asserted comes back as such, and the deterministic floor carries null (no central check happened)", async () => {
    const { fn } = fetchStub(served("ok", { tenant_authorization: "caller-asserted" }));
    const r = await generate({ ...INPUT, learnerId: undefined, purpose: "brain_generic" }, { fetchImpl: fn, env: ENV });
    expect(r.attribution.tenantAuthorization).toBe("caller-asserted");
    const { fn: down } = fetchStub(new Error("ECONNREFUSED"));
    const floor = await generate(INPUT, { fetchImpl: down, env: ENV });
    expect(floor.attribution).toMatchObject({ route: "deterministic-fallback", tenantAuthorization: null });
    const unconfigured = await generate(INPUT, { env: { NODE_ENV: "test" } });
    expect(unconfigured.attribution.tenantAuthorization).toBeNull();
  });
});

describe("attribution on every generation; only the governed host is ever contacted", () => {
  it("every outcome kind carries route / requestId / schemaVersion / modelFamily", async () => {
    const cases = [
      fetchStub(served()),
      fetchStub(served("x", { route: "hosted-fallback", model_family: "hosted", model_version_hash: null, fallback_class: "provider_error", serving_stage: null })),
      fetchStub(envelope(503, "dependency-unavailable")),
      fetchStub(served("")),
    ];
    for (const { fn } of cases) {
      const r = await generate(INPUT, { fetchImpl: fn, env: ENV });
      expect(["self-hosted", "hosted-fallback", "deterministic-fallback"]).toContain(r.attribution.route);
      expect(r.attribution.requestId).toBe("req-gen-1");
      expect(r.attribution.schemaVersion).toBe(BRAIN_GENERATE_SCHEMA_VERSION);
      expect(r.attribution.modelFamily).toBeTruthy();
      expect(r.model).toBe(r.attribution.modelFamily);
    }
    const unconfigured = await generate(INPUT, { env: {} });
    expect(unconfigured.attribution.route).toBe("deterministic-fallback");
    expect(traces.every((t) => t.route && "receiptId" in t)).toBe(true);
  });

  it("with an AIVO family preference the request goes ONLY to AI_SVC_URL and names the family there — never a provider host", async () => {
    const { fn, calls } = fetchStub(served());
    await generate(INPUT, { fetchImpl: fn, env: { ...ENV, AI_SVC_BRAIN_MODEL_FAMILY: "aivo-educore" } });
    expect(calls.map((c) => new URL(c.url).host)).toEqual(["ai-svc.internal:8000"]);
    expect(JSON.parse(String(calls[0].init.body)).model_family).toBe("aivo-educore");
  });

  it("a legacy `adapter` field is ignored: no adapter runtime is ever called", async () => {
    const { fn, calls } = fetchStub(served());
    const legacy = { ...INPUT, adapter: { servingUrl: "http://lora-serving.internal", model: "lora-tenant-demo-liam" } } as unknown as Parameters<typeof generate>[0];
    const r = await generate(legacy, { fetchImpl: fn, env: ENV });
    expect(r.model).toBe("aivo-educore");
    expect(calls.map((c) => new URL(c.url).host)).toEqual(["ai-svc.internal:8000"]);
    expect(JSON.stringify(JSON.parse(String(calls[0].init.body)))).not.toContain("lora-serving");
  });

  it("hasModelAccess / brainModelName follow the governed configuration, never a provider key", () => {
    vi.stubEnv("AI_SVC_URL", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-should-not-matter");
    expect(hasModelAccess()).toBe(false);
    expect(brainModelName()).toBe("deterministic");
    vi.stubEnv("AI_SVC_URL", "http://ai-svc.internal:8000");
    vi.stubEnv("NODE_ENV", "test");
    expect(hasModelAccess()).toBe(true);
    expect(brainModelName()).toBe("ai-svc");
    vi.stubEnv("AI_SVC_BRAIN_MODEL_FAMILY", "aivo-educore");
    expect(brainModelName()).toBe("aivo-educore");
  });
});
