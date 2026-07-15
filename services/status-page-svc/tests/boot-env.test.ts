import { describe, expect, it } from "vitest";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

describe("status-page-svc boot env contract", () => {
  it("empty production env yields no missing-var problems (db/token/url guards live in index.ts + routes/status.ts)", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([]);
  });

  it("flags malformed values when set in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        AUDIT_SVC_URL: "not-a-url",
        PORT: "abc",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([
      "AUDIT_SVC_URL is not a valid URL",
      "PORT must be an integer",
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
