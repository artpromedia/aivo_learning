import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

describe("assessment-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "DATABASE_URL is required but unset",
      "INTERNAL_SERVICE_TOKEN is required but unset",
      "INTERNAL_SERVICE_KEY is required but unset",
      "OCR_SVC_URL is required but unset",
    ]);
  });

  it("rejects placeholder secrets and non-postgres DATABASE_URL in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {
        DATABASE_URL: "mysql://nope",
        INTERNAL_SERVICE_TOKEN: "change-me-change-me",
        INTERNAL_SERVICE_KEY: "a-real-looking-internal-key",
        OCR_SVC_URL: "disabled",
        PROBLEM_SESSION_SVC_URL: "not-a-url",
      } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "DATABASE_URL must be a postgres:// URL",
      "INTERNAL_SERVICE_TOKEN looks like a placeholder/default value — set a real secret",
      "PROBLEM_SESSION_SVC_URL is not a valid URL",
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

  // SEC-3 (red team 2026-11-04): an unset OCR_SVC_URL silently degraded every
  // IEP upload. Production/staging now refuse to boot without it; a
  // deployment with no provider records that decision as "disabled".
  const BASE = {
    DATABASE_URL: "postgres://user:pw@db.internal:5432/aivo",
    INTERNAL_SERVICE_TOKEN: "b0a1c2d3e4f5a6b7c8d9e0f1a2b3c4d5",
    INTERNAL_SERVICE_KEY: "f0e1d2c3b4a5968778695a4b3c2d1e0f",
  };

  for (const nodeEnv of ["production", "staging"]) {
    it(`refuses to boot in ${nodeEnv} without OCR_SVC_URL`, () => {
      const env = { ...BASE } as NodeJS.ProcessEnv;
      assert.deepEqual(assertBootEnv(bootEnvContract, { env, nodeEnv, collect: true }), [
        "OCR_SVC_URL is required but unset",
      ]);
      assert.throws(() => assertBootEnv(bootEnvContract, { env, nodeEnv }), /OCR_SVC_URL is required/);
    });
  }

  it("accepts an allowlisted endpoint or the explicit \"disabled\" decision", () => {
    for (const value of [
      "https://ocr.internal.example/ocr",
      "http://ocr-svc.aivo-prod.svc.cluster.local:8080/ocr",
      "disabled",
    ]) {
      const env = { ...BASE, OCR_SVC_URL: value } as NodeJS.ProcessEnv;
      assert.deepEqual(assertBootEnv(bootEnvContract, { env, nodeEnv: "production", collect: true }), [], value);
    }
  });

  it("rejects an endpoint outside the OCR destination allowlist", () => {
    for (const value of ["http://evil.example.com/ocr", "not a url", "ftp://ocr.svc/x"]) {
      const env = { ...BASE, OCR_SVC_URL: value } as NodeJS.ProcessEnv;
      const problems = assertBootEnv(bootEnvContract, { env, nodeEnv: "production", collect: true });
      assert.equal(problems.length, 1, value);
      assert.match(problems[0], /OCR_SVC_URL must be/);
    }
  });
});
