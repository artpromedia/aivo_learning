import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";

describe("alerts-proxy-svc boot env contract", () => {
  it("empty production env yields no missing-var problems (token/db guards live in index.ts)", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, []);
  });

  it("flags a malformed STATUS_PAGE_SVC_URL in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: { STATUS_PAGE_SVC_URL: "not-a-url" } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, ["STATUS_PAGE_SVC_URL is not a valid URL"]);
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
