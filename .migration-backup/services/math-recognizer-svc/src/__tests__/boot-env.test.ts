import { describe, expect, it } from "vitest";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../boot-env.js";

describe("math-recognizer-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual(["INTERNAL_SERVICE_TOKEN is required but unset"]);
  });

  it("rejects a placeholder token in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: { INTERNAL_SERVICE_TOKEN: "aivo-internal-dev-token" } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([
      "INTERNAL_SERVICE_TOKEN looks like a placeholder/default value — set a real secret",
    ]);
  });

  it("is quiet in test env with nothing configured", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "test",
      collect: true,
    });
    expect(problems).toEqual([]);
  });

  it("rejects an unregistered provider selection in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        INTERNAL_SERVICE_TOKEN: "a-real-secret-value-of-length",
        MATH_RECOGNIZER_PROVIDER: "ml-vision-typo",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("not a registered provider");
    expect(problems[0]).toContain("rule-based");
  });

  it("accepts the registered rule-based provider in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        INTERNAL_SERVICE_TOKEN: "a-real-secret-value-of-length",
        MATH_RECOGNIZER_PROVIDER: "rule-based",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([]);
  });
});
