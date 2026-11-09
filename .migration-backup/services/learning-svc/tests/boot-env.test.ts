import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

describe("learning-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, ["DATABASE_URL is required but unset"]);
  });

  it("validates optional peer URLs when set in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "postgres://learning:pw@db:5432/learning",
        MASTERY_SVC_URL: "not-a-url",
        RECOMMENDATION_SVC_URL: "http://recommendation-svc:3066",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, ["MASTERY_SVC_URL is not a valid URL"]);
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

describe("learning-svc boot env — adaptive serving policy switches (A01/R6)", () => {
  it("an invalid enforcement or draft-content value refuses to boot in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "postgres://learning:pw@db:5432/learning",
        AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: "enforcce",
        AIVO_DRAFT_CONCEPT_CONTENT: "maybe",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.equal(problems.length, 2);
    assert.ok(problems.some((p) => p.includes("AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT")));
    assert.ok(problems.some((p) => p.includes("AIVO_DRAFT_CONCEPT_CONTENT")));
  });

  it("valid values and unset values boot", () => {
    for (const env of [
      { AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: "enforce", AIVO_DRAFT_CONCEPT_CONTENT: "deny" },
      { AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT: "record" },
      {},
    ]) {
      const problems = assertBootEnv(bootEnvContract, {
        env: { DATABASE_URL: "postgres://learning:pw@db:5432/learning", ...env } as NodeJS.ProcessEnv,
        nodeEnv: "production",
        collect: true,
      });
      assert.deepEqual(problems, []);
    }
  });
});
