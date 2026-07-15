import { describe, expect, it } from "vitest";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../boot-env.js";

describe("homework-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual(["INTERNAL_SERVICE_TOKEN is required but unset"]);
  });

  it("flags weak token and malformed AUDIT_SVC_URL in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        INTERNAL_SERVICE_TOKEN: "short",
        AUDIT_SVC_URL: "not-a-url",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([
      "INTERNAL_SERVICE_TOKEN is shorter than 16 chars — weak secret",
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
