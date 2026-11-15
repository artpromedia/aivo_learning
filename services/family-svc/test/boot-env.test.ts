import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

describe("family-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "DATABASE_URL is required but unset",
      "INTERNAL_SERVICE_KEY is required but unset",
      "INTERNAL_SERVICE_TOKEN is required but unset",
    ]);
  });

  it("rejects weak values and malformed optional entries in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "postgres://family:pw@db:5432/family",
        INTERNAL_SERVICE_KEY: "secret",
        INTERNAL_SERVICE_TOKEN: "synthetic-family-internal-token-0123",
        RECOMMENDATION_SVC_URL: "not-a-url",
        SYLLABUS_S3_BUCKET: "Bad_Bucket_Name",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "INTERNAL_SERVICE_KEY is shorter than 16 chars — weak secret",
      "RECOMMENDATION_SVC_URL is not a valid URL",
      "SYLLABUS_S3_BUCKET is not a valid bucket name",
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
