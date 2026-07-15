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
    assert.deepEqual(problems, ["INTERNAL_SERVICE_TOKEN is required but unset"]);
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
