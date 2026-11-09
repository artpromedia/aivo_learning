import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

describe("speech-eval-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "INTERNAL_SERVICE_TOKEN is required but unset",
      "AI_SVC_URL is required but unset",
      "INTERNAL_AI_TOKEN is required but unset",
    ]);
  });

  it("forbids the retired direct hosted ASR providers in production (CC-07)", () => {
    for (const retired of ["openai", "azure", "openai-whisper", "azure-speech"]) {
      const problems = assertBootEnv(bootEnvContract, {
        env: {
          INTERNAL_SERVICE_TOKEN: "a-strong-production-token",
          INTERNAL_AI_TOKEN: "another-strong-production-token",
          AI_SVC_URL: "https://ai-svc.internal.example",
          SPEECH_EVAL_MODE: "live",
          ASR_PROVIDER: retired,
        } as NodeJS.ProcessEnv,
        nodeEnv: "production",
        collect: true,
      });
      assert.equal(problems.length, 1, retired);
      assert.equal(
        problems[0],
        `ASR_PROVIDER="${retired}" names a retired direct hosted ASR provider — learner audio must route through ai-svc; set ASR_PROVIDER=ai-svc`,
      );
    }
  });

  it("accepts the ai-svc provider with its URL + token in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        INTERNAL_SERVICE_TOKEN: "a-strong-production-token",
        INTERNAL_AI_TOKEN: "another-strong-production-token",
        AI_SVC_URL: "https://ai-svc.internal.example",
        SPEECH_EVAL_MODE: "live",
        ASR_PROVIDER: "ai-svc",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, []);
  });

  it("forbids the mock scoring mode in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        INTERNAL_SERVICE_TOKEN: "a-strong-production-token",
        SPEECH_EVAL_MODE: "mock",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "AI_SVC_URL is required but unset",
      "INTERNAL_AI_TOKEN is required but unset",
      'SPEECH_EVAL_MODE="mock" selects a mock/deterministic provider — forbidden in production',
    ]);
  });

  it("is quiet in test env with nothing configured (mock stays allowed in dev/test)", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: { SPEECH_EVAL_MODE: "mock" } as NodeJS.ProcessEnv,
      nodeEnv: "test",
      collect: true,
    });
    assert.deepEqual(problems, []);
  });
});
