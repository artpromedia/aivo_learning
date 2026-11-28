import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { assertBootEnv } from "@aivo/security";
import { buildApp } from "../server.js";
import { bootEnvContract } from "../boot-env.js";
import {
  checkInClusterModelEndpoint,
  handwritingBootProblems,
  OwnedHandwritingReader,
  resolveHandwritingReader,
  type HandwritingResolution,
} from "../services/handwriting-provider.js";

const DEV_TOKEN = "aivo-internal-dev-token";
const MODEL_URL = "http://handwriting-model.aivo-models.svc.cluster.local:8000/v1/read";
let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
  delete process.env.AIVO_HANDWRITING_PROVIDER;
  delete process.env.AIVO_HANDWRITING_MODEL_URL;
  delete process.env.AIVO_HANDWRITING_QUALIFICATION_ID;
});

const strokes = [
  { id: "s1", tool: "pen", points: [{ x: 0.1, y: 0.2, t: 0 }, { x: 0.2, y: 0.3, t: 16 }] },
  { id: "s2", tool: "pen", points: [{ x: 0.3, y: 0.2, t: 40 }, { x: 0.3, y: 0.6, t: 60 }] },
];

function okModel(body: unknown = { text: "12", latex: "12", confidence: 0.91, model: { id: "aivo-ink-small", version: "0.3.0" } }) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }),
  );
}

function ownedResolution(fetchImpl: typeof fetch): HandwritingResolution {
  return resolveHandwritingReader({
    env: {
      NODE_ENV: "production",
      AIVO_HANDWRITING_PROVIDER: "owned",
      AIVO_HANDWRITING_MODEL_URL: MODEL_URL,
      AIVO_HANDWRITING_QUALIFICATION_ID: "hw-eval-2026-12-01-run-7",
    } as NodeJS.ProcessEnv,
    fetchImpl,
  });
}

describe("in-cluster endpoint rule (never a hosted model)", () => {
  it.each([
    "http://model-serving-svc:3000/api/model-serving/handwriting/read",
    "http://handwriting-model.aivo-models.svc:8000/read",
    MODEL_URL,
    "https://handwriting-model.aivo-models.svc.cluster.local/read",
  ])("accepts %s", (url) => {
    expect(checkInClusterModelEndpoint(url, "production").ok).toBe(true);
  });

  it.each([
    ["https://api.openai.com/v1/responses", /never sent to a hosted model/],
    ["https://api.anthropic.com/v1/messages", /never sent to a hosted model/],
    ["https://generativelanguage.googleapis.com/v1beta/models", /never sent to a hosted model/],
    ["https://handwriting.example.com/read", /never sent to a hosted model/],
    ["http://handwriting-model.aivo-models:8000/read", /never sent to a hosted model/],
    ["http://10.0.4.12:8000/read", /IP literals are refused/],
    ["http://[fd00::1]:8000/read", /IP literals are refused/],
    ["http://user:pw@model-serving-svc:3000/read", /credentials/],
    ["ftp://model-serving-svc/read", /only http/],
    ["http://localhost:8000/read", /localhost is not an in-cluster/],
    ["not a url", /not a URL/],
  ])("refuses %s in production", (url, why) => {
    const check = checkInClusterModelEndpoint(url, "production");
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.reason).toBe("model_url_not_in_cluster");
      expect(check.detail).toMatch(why);
    }
  });

  it("allows localhost only outside production and staging", () => {
    expect(checkInClusterModelEndpoint("http://localhost:8000/read", "development").ok).toBe(true);
    expect(checkInClusterModelEndpoint("http://localhost:8000/read", "staging").ok).toBe(false);
  });
});

describe("resolution and boot", () => {
  it("is off by default and that is not a boot problem", () => {
    const r = resolveHandwritingReader({ env: {} as NodeJS.ProcessEnv });
    expect(r).toMatchObject({ mode: "none", state: "not_available", reason: "provider_off", reader: null });
    expect(handwritingBootProblems({} as NodeJS.ProcessEnv)).toEqual([]);
    expect(handwritingBootProblems({ AIVO_HANDWRITING_PROVIDER: "none" } as NodeJS.ProcessEnv)).toEqual([]);
  });

  it.each([
    [{ AIVO_HANDWRITING_PROVIDER: "hosted" }, "unknown_provider"],
    [{ AIVO_HANDWRITING_PROVIDER: "owned" }, "model_url_missing"],
    [{ AIVO_HANDWRITING_PROVIDER: "owned", AIVO_HANDWRITING_MODEL_URL: "https://api.openai.com/v1" }, "model_url_not_in_cluster"],
    [{ AIVO_HANDWRITING_PROVIDER: "owned", AIVO_HANDWRITING_MODEL_URL: MODEL_URL }, "qualification_missing"],
  ])("half-configured %j is not_available (%s) and fails boot", (env, reason) => {
    const full = { NODE_ENV: "production", ...env } as NodeJS.ProcessEnv;
    const r = resolveHandwritingReader({ env: full });
    expect(r.state).toBe("not_available");
    expect(r.reader).toBeNull();
    if (r.state === "not_available") expect(r.reason).toBe(reason);
    expect(handwritingBootProblems(full)).toHaveLength(1);
  });

  it("binds only with an in-cluster URL and a qualification id", () => {
    const r = ownedResolution(okModel() as unknown as typeof fetch);
    expect(r).toMatchObject({
      mode: "owned",
      state: "configured",
      endpointHost: "handwriting-model.aivo-models.svc.cluster.local:8000",
      qualificationId: "hw-eval-2026-12-01-run-7",
    });
  });

  it("the boot contract refuses an unknown mode and a hosted model URL in production", () => {
    const base = { INTERNAL_SERVICE_TOKEN: "a-real-secret-value-of-length" };
    const problems = assertBootEnv(bootEnvContract, {
      env: { ...base, AIVO_HANDWRITING_PROVIDER: "cloud", AIVO_HANDWRITING_MODEL_URL: "https://api.openai.com/v1" } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("must be one of none, owned");
    expect(problems[1]).toContain("never sent to a hosted model");
    expect(assertBootEnv(bootEnvContract, { env: base as NodeJS.ProcessEnv, nodeEnv: "production", collect: true })).toEqual([]);
  });
});

describe("OwnedHandwritingReader", () => {
  const reader = (fetchImpl: unknown, timeoutMs?: number) =>
    new OwnedHandwritingReader({
      url: new URL(MODEL_URL),
      qualificationId: "hw-eval-run-7",
      serviceToken: "svc-token-value",
      timeoutMs,
      fetchImpl: fetchImpl as typeof fetch,
    });

  it("sends strokes only, refuses redirects, and returns a proposal that is never scorable", async () => {
    const fetchImpl = okModel();
    const result = await reader(fetchImpl).read({ strokes, subject: "math", locale: "es-US" });
    expect(result).toEqual({
      status: "proposed",
      reading: { text: "12", latex: "12" },
      confidence: 0.91,
      model: { id: "aivo-ink-small", version: "0.3.0" },
      qualificationId: "hw-eval-run-7",
      needsConfirmation: true,
      usableForScoring: false,
    });
    expect(result).not.toHaveProperty("correctness");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(MODEL_URL);
    expect(init?.redirect).toBe("error");
    expect((init?.headers as Record<string, string>).authorization).toBe("Bearer svc-token-value");
    const sent = JSON.parse(String(init?.body));
    expect(Object.keys(sent).sort()).toEqual(["locale", "schema", "strokes", "subject"]);
    expect(sent.schema).toBe("aivo.handwriting-read/1");
    expect(sent.strokes).toEqual([
      { tool: "pen", points: [{ x: 0.1, y: 0.2, t: 0 }, { x: 0.2, y: 0.3, t: 16 }] },
      { tool: "pen", points: [{ x: 0.3, y: 0.2, t: 40 }, { x: 0.3, y: 0.6, t: 60 }] },
    ]);
  });

  it("does not call the model for blank, eraser-only or privacy-minimized ink", async () => {
    const fetchImpl = okModel();
    expect(await reader(fetchImpl).read({ strokes: [] })).toMatchObject({ status: "not_available", reason: "no_strokes" });
    expect(await reader(fetchImpl).read({ strokes: [{ tool: "eraser", points: [{ x: 0, y: 0 }] }] })).toMatchObject({ reason: "no_strokes" });
    expect(await reader(fetchImpl).read({ strokes: [{ points: 12 }] })).toMatchObject({ reason: "strokes_minimized" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    ["a non-2xx answer", vi.fn(async () => new Response("no", { status: 500 })), "model_error"],
    ["a network error", vi.fn(async () => { throw new TypeError("fetch failed"); }), "model_unreachable"],
    ["a reading with no text", okModel({ text: "", confidence: 0.9, model: { id: "m", version: "1" } }), "invalid_model_response"],
    ["a confidence outside 0..1", okModel({ text: "7", confidence: 7, model: { id: "m", version: "1" } }), "invalid_model_response"],
    ["no model identity", okModel({ text: "7", confidence: 0.5 }), "invalid_model_response"],
  ])("reports not_available on %s", async (_label, fetchImpl, reason) => {
    const result = await reader(fetchImpl).read({ strokes });
    expect(result).toEqual({ status: "not_available", reason, needsConfirmation: true, usableForScoring: false });
  });

  it("times out to not_available", async () => {
    const hang = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    expect(await reader(hang, 10).read({ strokes })).toMatchObject({ status: "not_available", reason: "model_timeout" });
  });
});

describe("POST /api/math-recognizer/handwriting/read", () => {
  it("requires the service token", async () => {
    app = await buildApp({ skipAuth: true });
    const res = await app.inject({ method: "POST", url: "/api/math-recognizer/handwriting/read", payload: { strokes } });
    expect(res.statusCode).toBe(401);
  });

  it("answers not_available when the provider is off (the default)", async () => {
    app = await buildApp({ skipAuth: true });
    const res = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/handwriting/read",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { learnerId: "learner-1", strokes },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      status: "not_available",
      reason: "provider_off",
      provider: "none",
      needsConfirmation: true,
      usableForScoring: false,
    });
    const caps = await app.inject({
      method: "GET",
      url: "/api/math-recognizer/capabilities",
      headers: { "x-service-token": DEV_TOKEN },
    });
    expect(caps.json().handwriting).toEqual({
      env: "AIVO_HANDWRITING_PROVIDER",
      mode: "none",
      state: "not_available",
      reason: "provider_off",
      proposalsOnly: true,
    });
  });

  it("answers not_available with the reason when owned is half-configured from env", async () => {
    process.env.AIVO_HANDWRITING_PROVIDER = "owned";
    process.env.AIVO_HANDWRITING_MODEL_URL = "https://api.openai.com/v1/responses";
    app = await buildApp({ skipAuth: true });
    const res = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/handwriting/read",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { strokes },
    });
    expect(res.json()).toMatchObject({ status: "not_available", reason: "model_url_not_in_cluster", provider: "owned" });
  });

  it("proxies a configured owned reader and never forwards the learner id", async () => {
    const fetchImpl = okModel();
    app = await buildApp({ skipAuth: true, handwriting: ownedResolution(fetchImpl as unknown as typeof fetch) });
    const res = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/handwriting/read",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { learnerId: "learner-1", strokes, expectedAnswer: "12" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: "proposed", provider: "owned", usableForScoring: false, needsConfirmation: true });
    const sent = String(fetchImpl.mock.calls[0]![1]?.body);
    expect(sent).not.toContain("learner-1");
    expect(sent).not.toContain("expectedAnswer");
    const caps = await app.inject({
      method: "GET",
      url: "/api/math-recognizer/capabilities",
      headers: { "x-service-token": DEV_TOKEN },
    });
    expect(caps.json().handwriting).toMatchObject({ mode: "owned", state: "configured", qualificationId: "hw-eval-2026-12-01-run-7" });
  });

  it("rejects a non-array strokes field", async () => {
    app = await buildApp({ skipAuth: true });
    const res = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/handwriting/read",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { strokes: "12" },
    });
    expect(res.statusCode).toBe(400);
  });
});
