/**
 * ASR provider selector + ai-svc-backed provider (CC-07 follow-up,
 * NEW-SPEECH-EVAL-DIRECT-HOSTED-ASR).
 *
 * Learner audio may only leave this service toward ai-svc's governed
 * transcription route, over the shared internal-service credential and
 * scoped to a tenant. The direct OpenAI / Azure providers are gone and their
 * selector values are not selectable. Nothing here touches the network — the
 * fetch is injected.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  __resetAsrProvider,
  AiSvcTranscribeProvider,
  getAsrProvider,
  RETIRED_DIRECT_PROVIDER_REASON,
  RETIRED_DIRECT_PROVIDERS,
} from "../src/services/asr-provider.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const original: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    original[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k]!;
  }
  return Promise.resolve(fn()).finally(() => {
    for (const k of Object.keys(original)) {
      if (original[k] === undefined) delete process.env[k];
      else process.env[k] = original[k]!;
    }
  });
}

type Captured = { url: string; init: RequestInit };

function fakeFetch(
  respond: (url: string, init: RequestInit) => { status: number; body?: unknown },
  calls: Captured[],
): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init: init ?? {} });
    const r = respond(u, init ?? {});
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), {
      status: r.status,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
}

const INPUT = {
  audio: Buffer.from("fake-webm-bytes-not-a-recording"),
  mimetype: "audio/webm",
  filename: "recording.webm",
  language: "en-US",
  tenantId: "tenant-speech-test",
  sessionId: "synthetic-session", turnId: "synthetic-turn", captureGeneration: "capture-A", learnerAuthorization: "Bearer synthetic-learner",
};

test("defaults to NullProvider when ASR_PROVIDER is unset", async () => {
  await withEnv({ ASR_PROVIDER: undefined }, async () => {
    __resetAsrProvider();
    const p = getAsrProvider();
    assert.equal(p.name, "null");
    const result = await p.transcribe(INPUT);
    assert.equal(result.status, "unavailable");
  });
});

test("the retired direct hosted providers are NOT selectable", async () => {
  for (const retired of RETIRED_DIRECT_PROVIDERS) {
    await withEnv(
      {
        ASR_PROVIDER: retired,
        OPENAI_API_KEY: "would-have-been-used",
        AZURE_SPEECH_KEY: "would-have-been-used",
        AZURE_SPEECH_REGION: "eastus",
      },
      async () => {
        __resetAsrProvider();
        const p = getAsrProvider();
        assert.equal(p.name, "null", retired);
        const result = await p.transcribe(INPUT);
        assert.equal(result.status, "unavailable");
        assert.equal(
          result.status === "unavailable" ? result.reason : "",
          RETIRED_DIRECT_PROVIDER_REASON,
        );
      },
    );
  }
});

test("unknown provider value falls back to NullProvider", async () => {
  await withEnv({ ASR_PROVIDER: "deepgram" }, () => {
    __resetAsrProvider();
    assert.equal(getAsrProvider().name, "null");
  });
});

test("selects the ai-svc provider (dev token + default URL outside production)", async () => {
  await withEnv(
    { ASR_PROVIDER: "ai-svc", AI_SVC_URL: undefined, INTERNAL_AI_TOKEN: undefined, NODE_ENV: "test" },
    () => {
      __resetAsrProvider();
      assert.equal(getAsrProvider().name, "ai-svc-transcribe");
    },
  );
});

test("the provider module holds no hosted-vendor key or host (source pin)", () => {
  const src = readFileSync(path.join(HERE, "../src/services/asr-provider.ts"), "utf8");
  for (const banned of [
    "api.openai.com",
    "speech.microsoft.com",
    "process.env.OPENAI_API_KEY",
    "process.env.AZURE_SPEECH_KEY",
    "AZURE_SPEECH_REGION",
    "Ocp-Apim-Subscription-Key",
    "Bearer ${",
  ]) {
    assert.ok(!src.includes(banned), `asr-provider.ts must not contain ${banned}`);
  }
});

test("ai-svc provider posts base64 audio to /api/ai/transcribe with the internal credential + tenant", async () => {
  const calls: Captured[] = [];
  const provider = new AiSvcTranscribeProvider({
    baseUrl: "http://ai-svc.test:3004/",
    internalToken: "shared-internal-token",
    fetchImpl: fakeFetch(
      () => ({
        status: 200,
        body: { transcript: "the cat sat", language: "en", model: "whisper-1", duration_ms: 412 },
      }),
      calls,
    ),
  });
  const result = await provider.transcribe(INPUT);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "http://ai-svc.test:3004/api/ai/transcribe");
  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(headers["x-internal-auth"], "shared-internal-token");
  assert.equal(headers["x-internal-service"], "speech-eval-svc");
  assert.equal(headers["x-tenant-id"], "tenant-speech-test");
  assert.ok(!("authorization" in headers), "no vendor bearer");
  const body = JSON.parse(String(calls[0].init.body)) as Record<string, unknown>;
  assert.equal(body.audio_base64, INPUT.audio.toString("base64"));
  assert.equal(body.mime_type, "audio/webm");
  assert.equal(body.locale, "en-US");
  assert.equal(body.session_id, INPUT.sessionId);
  assert.equal(body.turn_id, INPUT.turnId);
  assert.equal(body.capture_generation, INPUT.captureGeneration);
  assert.equal(headers["x-aivo-learner-authorization"], INPUT.learnerAuthorization);
  assert.deepEqual(result, {
    status: "ok",
    provider: "ai-svc-transcribe",
    transcript: { text: "the cat sat", language: "en-US", durationMs: 412 },
  });
});

test("ai-svc provider refuses without a tenant and never calls out", async () => {
  const calls: Captured[] = [];
  const provider = new AiSvcTranscribeProvider({
    baseUrl: "http://ai-svc.test:3004",
    internalToken: "t",
    fetchImpl: fakeFetch(() => ({ status: 200, body: { transcript: "x" } }), calls),
  });
  const result = await provider.transcribe({ ...INPUT, tenantId: "  " });
  assert.deepEqual(result, {
    status: "unavailable",
    provider: "ai-svc-transcribe",
    reason: "tenant_required",
  });
  assert.equal(calls.length, 0);
});

test("ai-svc refusals and failures surface as unavailable, never as scores", async () => {
  for (const [status, expected] of [
    [400, "http_400"],
    [403, "http_403"],
    [429, "http_429"],
    [503, "http_503"],
  ] as const) {
    const provider = new AiSvcTranscribeProvider({
      baseUrl: "http://ai-svc.test:3004",
      internalToken: "t",
      fetchImpl: fakeFetch(() => ({ status, body: { error: { code: "x" } } }), []),
    });
    const result = await provider.transcribe(INPUT);
    assert.equal(result.status, "unavailable");
    assert.equal(result.status === "unavailable" ? result.reason : "", expected);
  }
  const empty = new AiSvcTranscribeProvider({
    baseUrl: "http://ai-svc.test:3004",
    internalToken: "t",
    fetchImpl: fakeFetch(() => ({ status: 200, body: { transcript: "   " } }), []),
  });
  const emptyResult = await empty.transcribe(INPUT);
  assert.equal(emptyResult.status === "unavailable" ? emptyResult.reason : "", "empty_transcript");

  const broken = new AiSvcTranscribeProvider({
    baseUrl: "http://ai-svc.test:3004",
    internalToken: "t",
    fetchImpl: (async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch,
  });
  const brokenResult = await broken.transcribe(INPUT);
  assert.equal(brokenResult.status, "unavailable");
  assert.equal(brokenResult.status === "unavailable" ? brokenResult.reason : "", "ECONNREFUSED");
});

test("N2 missing capture generation makes zero upload calls", async () => {
  const calls: Captured[] = [];
  const provider = new AiSvcTranscribeProvider({ baseUrl: "https://controlled.test", internalToken: "synthetic", fetchImpl: fakeFetch(() => ({ status: 200, body: { transcript: "unexpected" } }), calls) });
  const result = await provider.transcribe({ ...INPUT, captureGeneration: undefined });
  assert.equal(result.status === "unavailable" ? result.reason : "", "capture_context_required");
  assert.equal(calls.length, 0);
});
