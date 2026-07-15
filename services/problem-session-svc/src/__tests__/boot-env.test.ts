import { describe, expect, it } from "vitest";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../boot-env.js";

describe("problem-session-svc boot env contract", () => {
  it("empty production env yields no missing-var problems (db guard lives in index.ts)", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual([]);
  });

  it("flags a malformed RECOMMENDATION_SVC_URL in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: { RECOMMENDATION_SVC_URL: "not-a-url" } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    expect(problems).toEqual(["RECOMMENDATION_SVC_URL is not a valid URL"]);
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
