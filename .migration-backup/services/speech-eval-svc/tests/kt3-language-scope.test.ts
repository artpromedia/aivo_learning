/**
 * K-T3 — speech-therapy evaluation stays en-US only.
 *
 *  - SPEECH_EVAL_SUPPORTED_LANGUAGES is never widened in code: unset, the
 *    configured list is exactly ["en-US"].
 *  - /evaluate gives a language with no configured base an honest
 *    "unsupported" with no transcription call (the same verdict /attempts
 *    gives); every English tag keeps today's behaviour.
 *  - /capabilities says what the list covers and where spoken answers in
 *    other subjects go (the general recogniser, lesson response language).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/index.js";
import { __resetAsrProvider } from "../src/services/asr-provider.js";
import { configuredLanguages, isEvaluationLanguageConfigured } from "../src/routes/capabilities.js";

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

function buildMultipartPayload(
  fields: Record<string, string>,
  file: { field: string; filename: string; contentType: string; content: Buffer },
): { boundary: string; body: Buffer } {
  const boundary = `----aivotest${Math.random().toString(16).slice(2)}`;
  const CRLF = "\r\n";
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries({ sessionId: "synthetic-session", turnId: "synthetic-turn", captureGeneration: "capture-A", ...fields })) {
    chunks.push(
      Buffer.from(
        `--${boundary}${CRLF}Content-Disposition: form-data; name="${name}"${CRLF}${CRLF}${value}${CRLF}`,
      ),
    );
  }
  chunks.push(
    Buffer.from(
      `--${boundary}${CRLF}Content-Disposition: form-data; name="${file.field}"; filename="${file.filename}"${CRLF}Content-Type: ${file.contentType}${CRLF}${CRLF}`,
    ),
  );
  chunks.push(file.content);
  chunks.push(Buffer.from(CRLF));
  chunks.push(Buffer.from(`--${boundary}--${CRLF}`));
  return { boundary, body: Buffer.concat(chunks) };
}

async function postEvaluate(
  app: Awaited<ReturnType<typeof buildApp>>,
  fields: Record<string, string> = { targetText: "the cat sat", language: "en-US" },
) {
  const { boundary, body } = buildMultipartPayload(fields, {
    field: "audio",
    filename: "a.webm",
    contentType: "audio/webm",
    content: Buffer.from([1, 2, 3, 4]),
  });
  return app.inject({
    method: "POST",
    url: "/api/speech-eval/evaluate",
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`,
      "x-service-token": "aivo-internal-dev-token",
      // The tenant ai-svc charges the governed ASR call to; the provider
      // refuses an empty tenant before any egress.
      "x-tenant-id": "tenant-test",
      "x-aivo-learner-authorization": "Bearer synthetic-learner",
    },
    payload: body,
  });
}


test("the configured list is exactly en-US when ops has set nothing (never widened in code)", async () => {
  await withEnv({ SPEECH_EVAL_SUPPORTED_LANGUAGES: undefined }, () => {
    assert.deepEqual(configuredLanguages(), ["en-US"]);
    for (const tag of ["en-US", "en", "en-us", "EN-GB"]) assert.equal(isEvaluationLanguageConfigured(tag), true, tag);
    for (const tag of ["fr-FR", "es", "ar-SA", "hi-IN", "zh-CN", "", "  "]) assert.equal(isEvaluationLanguageConfigured(tag), false, tag);
  });
});

test("evaluate: a language with no configured base is unsupported — no transcription call, no score", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "live", ASR_PROVIDER: "ai-svc", SPEECH_EVAL_SUPPORTED_LANGUAGES: undefined }, async () => {
    __resetAsrProvider();
    const originalFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ transcript: "le chat" }), { status: 200 });
    }) as typeof fetch;
    try {
      const app = await buildApp();
      const res = await postEvaluate(app, { targetText: "le chat", language: "fr-FR" });
      assert.equal(res.statusCode, 200);
      const body = res.json();
      assert.equal(body.state, "unsupported");
      assert.equal(body.scores.pronunciation, null);
      assert.equal(body.scores.fluency, null);
      assert.equal(body.provenance.unsupportedReason, "language-not-configured");
      assert.equal(body.language, "fr-FR");
      assert.equal(calls, 0, "no transcription for an unevaluated language");
      await app.close();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test("evaluate: mock mode refuses an unconfigured language too", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "mock", SPEECH_EVAL_SUPPORTED_LANGUAGES: undefined }, async () => {
    __resetAsrProvider();
    const app = await buildApp();
    const res = await postEvaluate(app, { targetText: "hola", language: "es-ES" });
    assert.equal(res.json().state, "unsupported");
    // English still gets the mock scorer, exactly as before.
    const en = await postEvaluate(app, { targetText: "the cat sat", language: "en-US" });
    assert.equal(en.json().state, "degraded");
    assert.equal(en.json().provenance.provider, "mock");
    await app.close();
  });
});

test("evaluate: every English tag and an empty language keep today's live path (pin)", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "live", ASR_PROVIDER: "ai-svc", SPEECH_EVAL_SUPPORTED_LANGUAGES: undefined }, async () => {
    __resetAsrProvider();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ transcript: "the cat sat", duration_ms: 900 }), { status: 200 })) as typeof fetch;
    try {
      const app = await buildApp();
      for (const language of ["en-US", "en", "en-gb"]) {
        const body = (await postEvaluate(app, { targetText: "the cat sat", language })).json();
        assert.equal(body.state, "live", language);
        assert.equal(typeof body.scores.pronunciation, "number", language);
      }
      // An empty language is not refused here (the provider decides, as before).
      const empty = await postEvaluate(app, { targetText: "the cat sat", language: "" });
      assert.notEqual(empty.json().state, "unsupported");
      await app.close();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test("capabilities: states its scope and where other subjects' spoken answers go", async () => {
  await withEnv({ SPEECH_EVAL_MODE: undefined, ASR_PROVIDER: undefined, SPEECH_EVAL_SUPPORTED_LANGUAGES: undefined }, async () => {
    __resetAsrProvider();
    const app = await buildApp();
    const body = (await app.inject({ method: "GET", url: "/api/speech-eval/capabilities" })).json();
    assert.equal(body.scope, "speech_therapy_evaluation");
    assert.equal(body.generalRecognition.route, "/api/ai/transcribe");
    assert.equal(body.generalRecognition.languageSource, "lesson.responseLanguage");
    assert.deepEqual(body.languages.map((l: { language: string }) => l.language), ["en-US"]);
    const fr = (await app.inject({ method: "GET", url: "/api/speech-eval/capabilities?lang=fr-FR" })).json();
    assert.equal(fr.capture.captureSupported, false);
    assert.ok(fr.capture.reasons.includes("language_unsupported"));
    await app.close();
  });
});
