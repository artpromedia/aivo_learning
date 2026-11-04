/**
 * SEC-3 (red team 2026-11-04): identity-svc's boot contract carries the
 * matrix-required production settings helm delivers (ID-026 surface cookie
 * secret, ID-010 WebAuthn relying party), so a production or staging pod
 * without them refuses to boot instead of degrading per request.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertBootEnv, BootEnvError } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";

const GOOD = {
  DATABASE_URL: "postgres://aivo@db.internal:5432/aivo",
  COMMS_SVC_URL: "http://comms-svc:3000",
  SURFACE_COOKIE_SECRET: "7c1e9a3f5b7d9e1c3a5f7b9d1e3c5a7f9b1d3e5c7a9f1b3d",
  WEBAUTHN_RP_ID: "aivolearning.com",
  WEBAUTHN_ORIGINS: "https://app.aivolearning.com",
};

describe("identity-svc boot contract: matrix-required settings", () => {
  for (const nodeEnv of ["production", "staging"]) {
    for (const name of ["SURFACE_COOKIE_SECRET", "WEBAUTHN_RP_ID", "WEBAUTHN_ORIGINS"]) {
      it(`refuses to boot in ${nodeEnv} without ${name}`, () => {
        const env = { ...GOOD } as Record<string, string>;
        delete env[name];
        assert.deepEqual(
          assertBootEnv(bootEnvContract, { env: env as NodeJS.ProcessEnv, nodeEnv, collect: true }),
          [`${name} is required but unset`],
        );
        assert.throws(() => assertBootEnv(bootEnvContract, { env: env as NodeJS.ProcessEnv, nodeEnv }), BootEnvError);
      });
    }
  }

  it("rejects a placeholder surface cookie secret in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: { ...GOOD, SURFACE_COOKIE_SECRET: "change-me-surface-cookie-secret" } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, ["SURFACE_COOKIE_SECRET looks like a placeholder/default value — set a real secret"]);
  });

  it("boots with the full helm-delivered set, and stays quiet in development", () => {
    assert.deepEqual(assertBootEnv(bootEnvContract, { env: GOOD as NodeJS.ProcessEnv, nodeEnv: "production", collect: true }), []);
    assert.deepEqual(assertBootEnv(bootEnvContract, { env: {} as NodeJS.ProcessEnv, nodeEnv: "development", collect: true }), []);
  });
});
