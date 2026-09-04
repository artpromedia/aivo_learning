/**
 * GET /api/speech-eval/capabilities — closes the "no capability/mode
 * discovery endpoint" gap from the Day-One speech audit. Every assertion
 * here pins that the response is DERIVED from real env/bindings, not
 * fabricated: switching env inputs must move the reported state, and the
 * scoring method must never claim better than "degraded".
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

test("capabilities: unset SPEECH_EVAL_MODE + no provider reports live mode, unbound provider, unavailable language", async () => {
  await withEnv(
    { SPEECH_EVAL_MODE: undefined, ASR_PROVIDER: undefined, OPENAI_API_KEY: undefined },
    async () => {
      __resetAsrProvider();
      const app = await buildApp();
      const res = await app.inject({ method: "GET", url: "/api/speech-eval/capabilities" });
      assert.equal(res.statusCode, 200);
      const body = res.json();
      // Unset mode is never reported as mock — mirrors mode.ts's resolver.
      assert.equal(body.mode, "live");
      assert.equal(body.provider.name, "null");
      assert.equal(body.provider.bound, false);
      assert.equal(body.languages.length, 1);
      assert.equal(body.languages[0].language, "en-US");
      assert.equal(body.languages[0].state, "unavailable");
      // The scoring method must self-describe as degraded, never phoneme-level.
      assert.equal(body.scoringMethod.grade, "degraded");
      assert.equal(body.retention.audioPersisted, false);
      await app.close();
    },
  );
});

test("capabilities: a bound live provider reports degraded-grade language capability, never live-grade", async () => {
  // ai-svc is the ONLY live binding (CC-07) — outside production the dev
  // URL/token fallbacks bind it without further env.
  await withEnv({ SPEECH_EVAL_MODE: "live", ASR_PROVIDER: "ai-svc" }, async () => {
    __resetAsrProvider();
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/api/speech-eval/capabilities" });
    const body = res.json();
    assert.equal(body.mode, "live");
    assert.equal(body.provider.name, "ai-svc-transcribe");
    assert.equal(body.provider.bound, true);
    assert.equal(body.languages[0].state, "degraded");
    await app.close();
  });
});

test("capabilities: explicit mock mode reports mode=mock and mock scoring method identity", async () => {
  await withEnv({ SPEECH_EVAL_MODE: "mock" }, async () => {
    __resetAsrProvider();
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/api/speech-eval/capabilities" });
    const body = res.json();
    assert.equal(body.mode, "mock");
    assert.equal(body.scoringMethod.id, "deterministic-fnv1a-mock");
    assert.equal(body.scoringMethod.grade, "degraded");
    await app.close();
  });
});

test("capabilities: SPEECH_EVAL_SUPPORTED_LANGUAGES widens the real configured set", async () => {
  await withEnv(
    { SPEECH_EVAL_MODE: "mock", SPEECH_EVAL_SUPPORTED_LANGUAGES: "en-US, es-MX" },
    async () => {
      __resetAsrProvider();
      const app = await buildApp();
      const res = await app.inject({ method: "GET", url: "/api/speech-eval/capabilities" });
      const body = res.json();
      assert.deepEqual(
        body.languages.map((l: { language: string }) => l.language),
        ["en-US", "es-MX"],
      );
      await app.close();
    },
  );
});
