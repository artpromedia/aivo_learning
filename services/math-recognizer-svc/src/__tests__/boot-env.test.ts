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
});
