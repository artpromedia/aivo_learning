import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

describe("assessment-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "DATABASE_URL is required but unset",
      "INTERNAL_SERVICE_TOKEN is required but unset",
      "INTERNAL_SERVICE_KEY is required but unset",
    ]);
  });

  it("rejects placeholder secrets and non-postgres DATABASE_URL in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "mysql://nope",
        INTERNAL_SERVICE_TOKEN: "change-me-change-me",
        INTERNAL_SERVICE_KEY: "a-real-looking-internal-key",
        PROBLEM_SESSION_SVC_URL: "not-a-url",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "DATABASE_URL must be a postgres:// URL",
      "INTERNAL_SERVICE_TOKEN looks like a placeholder/default value — set a real secret",
      "PROBLEM_SESSION_SVC_URL is not a valid URL",
    ]);
  });

  it("is quiet in test env with nothing configured", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "test",
      collect: true,
    });
    assert.deepEqual(problems, []);
  });
});
