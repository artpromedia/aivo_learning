import { describe, expect, it } from "vitest";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../boot-env.js";

describe("responsible-ai-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual(["INTERNAL_SERVICE_TOKEN is required but unset"]);
  });

  it("flags the dev-token fallback and malformed AUDIT_SVC_URL in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        INTERNAL_SERVICE_TOKEN: "aivo-internal-dev-token",
        AUDIT_SVC_URL: "not-a-url",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([
      "INTERNAL_SERVICE_TOKEN looks like a placeholder/default value — set a real secret",
      "AUDIT_SVC_URL is not a valid URL",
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
