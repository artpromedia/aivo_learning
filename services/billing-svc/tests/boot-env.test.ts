import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

describe("billing-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "DATABASE_URL is required but unset",
      "STRIPE_SECRET_KEY is required but unset",
      "STRIPE_WEBHOOK_SECRET is required but unset",
      "INTERNAL_SERVICE_KEY is required but unset",
      "AIVO_INTERNAL_SECRET is required but unset",
    ]);
  });

  it("rejects weak/placeholder provider secrets in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "postgres://billing:pw@db:5432/billing",
        STRIPE_SECRET_KEY: "sk_test_placeholder",
        STRIPE_WEBHOOK_SECRET: "whsec_a_realistic_signing_secret",
        INTERNAL_SERVICE_KEY: "an-actually-long-internal-key",
        AIVO_INTERNAL_SECRET: "another-long-internal-secret",
        IDENTITY_SVC_URL: "not a url",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "STRIPE_SECRET_KEY looks like a placeholder/default value — set a real secret",
      "IDENTITY_SVC_URL is not a valid URL",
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
