import { describe, expect, it } from "vitest";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../boot-env.js";

describe("recommendation-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([
      "INTERNAL_SERVICE_TOKEN is required but unset",
      "INTERNAL_SERVICE_KEY is required but unset",
    ]);
  });

  it("flags weak secrets and malformed peer URLs in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        INTERNAL_SERVICE_TOKEN: "aivo-internal-dev-token",
        INTERNAL_SERVICE_KEY: "a-strong-enough-internal-key",
        COMMS_SVC_URL: "not-a-url",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([
      "INTERNAL_SERVICE_TOKEN looks like a placeholder/default value — set a real secret",
      "COMMS_SVC_URL is not a valid URL",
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
