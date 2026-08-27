/**
 * POST /api/speech-eval/evaluate — pins the honesty gaps closed by this
 * change:
 *   - mock is never a silent default (unset mode attempts the live path);
 *   - mock reached in production still refuses with a typed unavailable
 *     envelope instead of fabricating scores (previously untested);
 *   - a real ASR transcript with too-low confidence yields
 *     not-enough-evidence (null scores), never a fabricated low score;
 *   - every response carries provider/model/scoring-version provenance.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/index.js";
import { __resetAsrProvider } from "../src/services/asr-provider.js";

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
  for (const [name, value] of Object.entries(fields)) {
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
    },
    payload: body,
  });
}

test("evaluate: explicit mock mode returns degraded scores with mock provenance", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "mock" }, async () => {
    __resetAsrProvider();
    const app = await buildApp();
    const res = await postEvaluate(app);
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.degraded, true);
    assert.equal(body.state, "degraded");
    assert.equal(body.provenance.provider, "mock");
    assert.equal(body.provenance.scoringMethod.id, "deterministic-fnv1a-mock");
    await app.close();
  });
});

test("evaluate: mock mode reached in production still refuses (no fabricated score)", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "mock" }, async () => {
    __resetAsrProvider();
    const app = await buildApp();
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const res = await postEvaluate(app);
      assert.equal(res.statusCode, 503);
      const body = res.json();
      assert.equal(body.degraded, true);
      assert.equal(body.state, "unavailable");
      assert.equal(typeof body.error, "string");
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
      await app.close();
    }
  });
});

test("evaluate: unset mode never silently mocks — no provider configured fails closed as unavailable", async () => {
  await withEnv(
    { SPEECH_EVAL_MODE: undefined, ASR_PROVIDER: undefined, OPENAI_API_KEY: undefined },
    async () => {
      __resetAsrProvider();
      const app = await buildApp();
      const res = await postEvaluate(app);
      assert.equal(res.statusCode, 503);
      const body = res.json();
      assert.equal(body.state, "unavailable");
      // Must NOT look like the mock scorer's shape (no perWord/echoed transcript).
      assert.equal(body.scores, undefined);
      await app.close();
    },
  );
});

test("evaluate: a confident live transcript is scored with live provenance", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "live", ASR_PROVIDER: "openai", OPENAI_API_KEY: "test-key" }, async () => {
    __resetAsrProvider();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          text: "the cat sat",
          duration: 1.2,
          segments: [{ avg_logprob: -0.05, no_speech_prob: 0.01 }],
        }),
        { status: 200 },
      )) as typeof fetch;
    try {
      const app = await buildApp();
      const res = await postEvaluate(app, { targetText: "the cat sat", language: "en-US" });
      assert.equal(res.statusCode, 200);
      const body = res.json();
      assert.equal(body.state, "live");
      assert.equal(body.degraded, false);
      assert.equal(typeof body.scores.pronunciation, "number");
      assert.equal(typeof body.scores.fluency, "number");
      assert.equal(body.provenance.provider, "openai-whisper");
      assert.equal(body.provenance.model, "whisper-1");
      assert.ok(typeof body.provenance.asrConfidence === "number" && body.provenance.asrConfidence > 0.9);
      assert.equal(body.provenance.scoringMethod.grade, "degraded"); // never phoneme-level
      await app.close();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test("evaluate: a low-confidence live transcript yields not-enough-evidence, never a fabricated low score", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "live", ASR_PROVIDER: "openai", OPENAI_API_KEY: "test-key" }, async () => {
    __resetAsrProvider();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          text: "mumble mumble",
          duration: 1.2,
          // Very low avg_logprob + high no_speech_prob -> low derived confidence.
          segments: [{ avg_logprob: -4, no_speech_prob: 0.9 }],
        }),
        { status: 200 },
      )) as typeof fetch;
    try {
      const app = await buildApp();
      const res = await postEvaluate(app);
      assert.equal(res.statusCode, 200);
      const body = res.json();
      assert.equal(body.state, "not-enough-evidence");
      assert.equal(body.scores.pronunciation, null);
      assert.equal(body.scores.fluency, null);
      assert.equal(body.degraded, true);
      assert.equal(body.provenance.provider, "openai-whisper");
      await app.close();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

test("evaluate: provider HTTP failure fails closed as unavailable, never a fabricated score", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "live", ASR_PROVIDER: "openai", OPENAI_API_KEY: "test-key" }, async () => {
    __resetAsrProvider();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response("", { status: 500 })) as typeof fetch;
    try {
      const app = await buildApp();
      const res = await postEvaluate(app);
      assert.equal(res.statusCode, 503);
      const body = res.json();
      assert.equal(body.state, "unavailable");
      assert.equal(body.provenance.provider, "openai-whisper");
      await app.close();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
