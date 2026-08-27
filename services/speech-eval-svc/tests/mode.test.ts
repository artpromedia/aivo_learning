/**
 * Unit tests for services/mode.ts — the single source of truth for
 * SPEECH_EVAL_MODE resolution and the production-readiness gate.
 *
 * Closes the gap named in the Day-One speech audit: "mock is the default
 * whenever SPEECH_EVAL_MODE is unset" must never be true again.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSpeechEvalMode, isMockMode, assertProductionReady } from "../src/services/mode.js";

test("resolveSpeechEvalMode: unset resolves to undefined, never mock", () => {
  assert.equal(resolveSpeechEvalMode({} as NodeJS.ProcessEnv), undefined);
});

test("resolveSpeechEvalMode: blank/whitespace resolves to undefined", () => {
  assert.equal(resolveSpeechEvalMode({ SPEECH_EVAL_MODE: "  " } as NodeJS.ProcessEnv), undefined);
});

test("resolveSpeechEvalMode: an unrecognized value resolves to undefined, not mock", () => {
  assert.equal(resolveSpeechEvalMode({ SPEECH_EVAL_MODE: "fixture" } as NodeJS.ProcessEnv), undefined);
});

test("resolveSpeechEvalMode: explicit mock/live are case-insensitive and trimmed", () => {
  assert.equal(resolveSpeechEvalMode({ SPEECH_EVAL_MODE: " Mock " } as NodeJS.ProcessEnv), "mock");
  assert.equal(resolveSpeechEvalMode({ SPEECH_EVAL_MODE: "LIVE" } as NodeJS.ProcessEnv), "live");
});

test("isMockMode: unset is never mock (the audited default-to-mock bug)", () => {
  assert.equal(isMockMode({} as NodeJS.ProcessEnv), false);
});

test("isMockMode: only an explicit mock opt-in is mock", () => {
  assert.equal(isMockMode({ SPEECH_EVAL_MODE: "mock" } as NodeJS.ProcessEnv), true);
  assert.equal(isMockMode({ SPEECH_EVAL_MODE: "live" } as NodeJS.ProcessEnv), false);
});

test("assertProductionReady: non-production is always ready regardless of mode", () => {
  assert.equal(
    assertProductionReady({ env: {} as NodeJS.ProcessEnv, providerName: "null" }),
    null,
  );
});

test("assertProductionReady: production + unset mode is rejected (not silently mock)", () => {
  const problem = assertProductionReady({
    env: { NODE_ENV: "production" } as NodeJS.ProcessEnv,
    providerName: "openai-whisper",
  });
  assert.ok(problem);
  assert.equal(problem?.reason, "mode-unset-or-invalid");
});

test("assertProductionReady: production + explicit mock is rejected", () => {
  const problem = assertProductionReady({
    env: { NODE_ENV: "production", SPEECH_EVAL_MODE: "mock" } as NodeJS.ProcessEnv,
    providerName: "openai-whisper",
  });
  assert.ok(problem);
  assert.equal(problem?.reason, "mock-mode-forbidden");
});

test("assertProductionReady: production + live mode but no bound provider is rejected", () => {
  const problem = assertProductionReady({
    env: { NODE_ENV: "production", SPEECH_EVAL_MODE: "live" } as NodeJS.ProcessEnv,
    providerName: "null",
  });
  assert.ok(problem);
  assert.equal(problem?.reason, "no-asr-provider-configured");
});

test("assertProductionReady: production + live mode + a bound provider is ready", () => {
  const problem = assertProductionReady({
    env: { NODE_ENV: "production", SPEECH_EVAL_MODE: "live" } as NodeJS.ProcessEnv,
    providerName: "openai-whisper",
  });
  assert.equal(problem, null);
});
