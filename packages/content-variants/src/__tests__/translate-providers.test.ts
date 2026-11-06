/**
 * K-T2 providers: the deterministic fake, and the ai-svc gateway provider
 * against a fake `fetch` (no network). The preflight reads the real ai-svc
 * contract in this checkout.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractLessonUnit, type LessonTemplateSource } from "../server/extract.js";
import {
  BACK_TRANSLATE_PROMPT_VERSION,
  DRAFT_PROMPT_VERSION,
  FAKE_MODEL_ID,
  GATEWAY_CAPS,
  GATEWAY_PATH,
  GATEWAY_SURFACE,
  ProviderUnavailable,
  assertGatewayBody,
  buildBackTranslateRequest,
  buildDraftRequests,
  buildGatewayBody,
  createFakeProvider,
  createGatewayProvider,
  fakeBackTranslation,
  fakeDraft,
  gatewayPreflight,
  readGatewayContract,
  runDraftChecks,
  type GatewayConfig,
} from "../server/translate/index.js";
import { TARGET_LOCALES } from "../types.js";
import { NOVA_LESSON, OPTIONS } from "./fixtures.js";

const nova = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, OPTIONS);
const paths = nova.fields.filter((f) => f.role === "translatable").map((f) => f.path);
const AI_SVC_SOURCE = readFileSync(new URL("../../../../services/ai-svc/src/ai_svc/routes/brain_generate.py", import.meta.url), "utf8");

describe("fake provider", () => {
  it("is deterministic, keeps protected spans and round-trips through back-translation in every locale", async () => {
    for (const locale of TARGET_LOCALES) {
      const [request] = buildDraftRequests(nova, locale, paths);
      const a = await createFakeProvider().draft(request);
      const b = await createFakeProvider().draft(request);
      expect(a.texts, locale).toEqual(b.texts);
      expect(a).toMatchObject({ provider: "fake", model: FAKE_MODEL_ID, route: "fake", receiptId: null, usage: { promptTokens: 0, completionTokens: 0, costCents: 0 } });
      for (const field of request.fields) {
        const draft = a.texts[field.path];
        for (const keep of field.keep) expect(draft, `${locale} ${field.path}`).toContain(keep);
        const back = fakeBackTranslation(draft, locale);
        expect(back.toLowerCase(), `${locale} ${field.path}`).toBe(field.text.toLowerCase());
      }
    }
  });

  it("writes numbers the locale's way and passes the deterministic checks", () => {
    expect(fakeDraft("Share 3.5 pies among 4,520 kids.", "de", [])).toBe("Sháré 3,5 píés ámóng 4.520 kíds.");
    expect(fakeDraft("Share 3.5 pies.", "ar", [])).toContain("٣٫٥");
    const field = { path: "p", source: "Tap the number that comes next in the pattern of 12 shapes.", protected: [], context: { key: "prompt", pattern: "prompt" } };
    for (const locale of TARGET_LOCALES) {
      const results = runDraftChecks({ unit: { gradeBand: "2" }, field, locale }, fakeDraft(field.source, locale, []));
      expect(results.filter((r) => !r.passed), locale).toEqual([]);
    }
  });

  it("injects faults for tests", async () => {
    const provider = createFakeProvider({ faults: { draft: ({ path }) => (path === "lesson.title" ? null : path === "lesson.why" ? "English echo" : undefined) } });
    const [request] = buildDraftRequests(nova, "es", paths);
    const result = await provider.draft(request);
    expect(result.texts["lesson.title"]).toBeUndefined();
    expect(result.texts["lesson.why"]).toBe("English echo");
    expect(provider.calls.draft).toBe(1);
  });
});

const CONFIG: GatewayConfig = { baseUrl: "https://ai-svc.internal.test", token: "synthetic-token", budgetTenantId: "content-pipeline-budget", timeoutMs: 30_000, selfHostedOnly: false };

function served(body: Record<string, unknown>, text: string, attribution: Record<string, unknown> = {}) {
  return new Response(
    JSON.stringify({
      schema_version: "aivo.brain-generate.v1",
      request_id: body.request_id,
      text,
      attribution: { receipt_id: "rcpt-1", route: "self-hosted", model_family: "aivo-lingo-1", ...attribution },
      usage: { prompt_tokens: 900, completion_tokens: 300, cost_cents: 2 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function fakeFetch(answer: (body: Record<string, unknown>) => Response) {
  const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  const impl = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push({ url, headers: init.headers as Record<string, string>, body });
    return answer(body);
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("gateway wire body", () => {
  const body = buildGatewayBody({ requestId: "ctr-1", tenantId: "content-pipeline-budget", prompt: "p", promptVersion: DRAFT_PROMPT_VERSION, maxTokens: 9999, timeoutMs: 30_000 });

  it("names no learner, carries no learner context, asserts no consent and chooses no model", () => {
    expect(body).toEqual({
      schema_version: "aivo.brain-generate.v1",
      request_id: "ctr-1",
      purpose: "brain_generic",
      surface: GATEWAY_SURFACE,
      tenant_id: "content-pipeline-budget",
      learner_id: null,
      model_family: null,
      system: expect.any(String),
      prompt: "p",
      governed_context: null,
      max_tokens: 4096,
      timeout_ms: 30_000,
      prompt_version: "content-translate/v1",
      third_party_ai_consent: false,
    });
    expect(() => assertGatewayBody(body)).not.toThrow();
  });

  it("is refused if anything learner-shaped is added", () => {
    expect(() => assertGatewayBody({ ...body, learner_id: "learner-1" })).toThrow(/learner/);
    expect(() => assertGatewayBody({ ...body, governed_context: "profile card" })).toThrow(/learner context/);
    expect(() => assertGatewayBody({ ...body, learner_name: "Sam" })).toThrow(/unexpected keys/);
    expect(() => assertGatewayBody({ ...body, model_family: "claude" })).toThrow(/model/);
  });
});

describe("gateway provider (fake fetch, no network)", () => {
  const [request] = buildDraftRequests(nova, "es", ["lesson.title", "lesson.why"]);

  it("posts the governed route and records provider, model, receipt and usage", async () => {
    const { impl, calls } = fakeFetch((body) => served(body, '{"lesson.title": "Comparar fracciones", "lesson.why": "Comparar ayuda a Nova."}'));
    const provider = createGatewayProvider(CONFIG, { fetchImpl: impl, newRequestId: () => "ctr-test" });
    const result = await provider.draft(request);
    expect(result).toEqual({
      texts: { "lesson.title": "Comparar fracciones", "lesson.why": "Comparar ayuda a Nova." },
      provider: "ai-svc:self-hosted",
      model: "aivo-lingo-1",
      route: "self-hosted",
      receiptId: "rcpt-1",
      usage: { promptTokens: 900, completionTokens: 300, costCents: 2 },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`https://ai-svc.internal.test${GATEWAY_PATH}`);
    expect(calls[0].headers["x-tenant-id"]).toBe("content-pipeline-budget");
    expect(calls[0].headers["x-internal-auth"]).toBe("synthetic-token");
    expect(calls[0].body).toMatchObject({ learner_id: null, governed_context: null, prompt_version: DRAFT_PROMPT_VERSION, surface: "content-pipeline" });
    // The whole instruction is in the prompt (a self-hosted model never sees `system`).
    expect(String(calls[0].body.prompt)).toMatch(/Return ONLY a JSON object/);
    expect(String(calls[0].body.prompt)).toContain('"text":"Comparing fractions"');

    const back = await provider.backTranslate(buildBackTranslateRequest(nova, "es", new Map([["lesson.title", "Comparar fracciones"]])));
    expect(back.route).toBe("self-hosted");
    expect(calls[1].body.prompt_version).toBe(BACK_TRANSLATE_PROMPT_VERSION);
  });

  it("stops the run on a 4xx and fails only the call on a 5xx; never retries", async () => {
    for (const [status, stop] of [[429, true], [422, true], [401, true], [503, false]] as const) {
      const { impl, calls } = fakeFetch(() => new Response(JSON.stringify({ error: { code: "quota-exhausted" } }), { status }));
      const error = await createGatewayProvider(CONFIG, { fetchImpl: impl }).draft(request).catch((e) => e);
      expect(error, String(status)).toBeInstanceOf(ProviderUnavailable);
      expect(error.stopRun, String(status)).toBe(stop);
      expect(calls).toHaveLength(1);
    }
  });

  it("refuses an answer with no central receipt or the wrong request id", async () => {
    const noReceipt = fakeFetch((body) => served(body, "{}", { receipt_id: "" }));
    await expect(createGatewayProvider(CONFIG, { fetchImpl: noReceipt.impl }).draft(request)).rejects.toThrow(/receipt/);
    const wrongId = fakeFetch((body) => served({ ...body, request_id: "other" }, "{}"));
    await expect(createGatewayProvider(CONFIG, { fetchImpl: wrongId.impl }).draft(request)).rejects.toThrow(/contract/);
  });

  it("returns no texts for an answer that is not JSON", async () => {
    const { impl } = fakeFetch((body) => served(body, "Sorry, I can't."));
    expect((await createGatewayProvider(CONFIG, { fetchImpl: impl }).draft(request)).texts).toEqual({});
  });

  it("rejects a hosted-fallback answer under --self-hosted-only, keeping its usage", async () => {
    const { impl } = fakeFetch((body) => served(body, "{}", { route: "hosted-fallback", model_family: "hosted" }));
    const error = await createGatewayProvider({ ...CONFIG, selfHostedOnly: true }, { fetchImpl: impl }).draft(request).catch((e) => e);
    expect(error).toMatchObject({ reason: "route_not_allowed", receiptId: "rcpt-1", usage: { costCents: 2 } });
    const hosted = await createGatewayProvider(CONFIG, { fetchImpl: impl }).draft(request);
    expect(hosted).toMatchObject({ provider: "ai-svc:hosted-fallback", model: "hosted" });
  });
});

describe("gatewayPreflight", () => {
  const env = { AI_SVC_URL: "https://ai-svc.internal.test", INTERNAL_AI_TOKEN: "synthetic", AIVO_CONTENT_TRANSLATE_BUDGET_TENANT: "content-pipeline-budget" };
  /** ai-svc as it was before decision 8: the surface is not admitted. */
  const notAdmitting = AI_SVC_SOURCE.replace('SURFACES = ("web-brain", "brain-svc", "content-pipeline")', 'SURFACES = ("web-brain", "brain-svc")').replace(
    'surface: Literal["web-brain", "brain-svc", "content-pipeline"]',
    'surface: Literal["web-brain", "brain-svc"]',
  );
  /** Admitted, but not as a content surface (not synthetic, not closed to learner data). */
  const notContent = AI_SVC_SOURCE.replace('CONTENT_SURFACES = ("content-pipeline",)', "CONTENT_SURFACES = ()");

  it("reads the real ai-svc contract: the surface is admitted, as a content surface", () => {
    expect(readGatewayContract(AI_SVC_SOURCE)).toEqual({
      schemaVersion: "aivo.brain-generate.v1",
      purposes: ["tutor_turn", "iep_draft", "iep_notice", "brain_generic"],
      surfaces: ["web-brain", "brain-svc", GATEWAY_SURFACE],
      surfaceLiteral: ["web-brain", "brain-svc", GATEWAY_SURFACE],
      contentSurfaces: [GATEWAY_SURFACE],
    });
  });

  it("keeps the twin literals equal to ai-svc's", () => {
    const literal = (name: string) => Number(new RegExp(`^${name}\\s*=\\s*([\\d_]+)`, "m").exec(AI_SVC_SOURCE)![1].replace(/_/g, ""));
    expect(GATEWAY_CAPS).toEqual({
      maxPromptChars: literal("MAX_PROMPT_CHARS"),
      maxSystemChars: literal("MAX_SYSTEM_CHARS"),
      maxTokens: literal("MAX_TOKENS_CEILING"),
      maxTimeoutMs: literal("MAX_TIMEOUT_MS"),
    });
    expect(AI_SVC_SOURCE).toContain('prefix="/api/ai/brain"');
    expect(AI_SVC_SOURCE).toContain('@router.post("/generate"');
    expect(GATEWAY_PATH).toBe("/api/ai/brain/generate");
  });

  it("passes on this checkout's ai-svc with --live, the gateway configuration, a budget tenant and a limit", () => {
    expect(gatewayPreflight({ live: true, env, limitUnits: 5, contractSource: AI_SVC_SOURCE })).toMatchObject({
      ok: true,
      config: { baseUrl: env.AI_SVC_URL, budgetTenantId: "content-pipeline-budget", selfHostedOnly: false },
    });
  });

  it("still refuses without each of the other conditions", () => {
    const refused = gatewayPreflight({ live: false, env: {}, limitUnits: null, contractSource: AI_SVC_SOURCE });
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.reasons.map((r) => r.split(" ")[0])).toEqual(["--live", "AI_SVC_URL", "INTERNAL_AI_TOKEN", "AIVO_CONTENT_TRANSLATE_BUDGET_TENANT", "--limit"]);
    const noCheckout = gatewayPreflight({ live: true, env, limitUnits: 5, contractSource: null });
    expect(!noCheckout.ok && noCheckout.reasons).toEqual([expect.stringMatching(/brain_generate\.py was not found/)]);
  });

  it("refuses an ai-svc that does not admit the surface, or not as a content surface", () => {
    const old = gatewayPreflight({ live: true, env, limitUnits: 5, contractSource: notAdmitting });
    expect(!old.ok && old.reasons).toEqual([expect.stringMatching(/does not admit the surface "content-pipeline"/)]);
    const plain = gatewayPreflight({ live: true, env, limitUnits: 5, contractSource: notContent });
    expect(!plain.ok && plain.reasons).toEqual([expect.stringMatching(/not as a content surface/)]);
  });

  it("never falls back to the development token and never echoes a value", () => {
    const result = gatewayPreflight({ live: true, env: { ...env, INTERNAL_AI_TOKEN: "", NODE_ENV: "development" }, limitUnits: 5, contractSource: AI_SVC_SOURCE });
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain(env.AI_SVC_URL);
  });
});
