import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertBootEnv } from "@aivo/security";
import { bootEnvContract } from "../src/boot-env.js";
import { LOCAL_SAFETY_MODERATOR_EMAIL, safetyModeratorEmail } from "../src/lib/safety-moderator.js";

const DB = "postgres://user:pw@db.internal:5432/aivo";
const MODERATOR = "safety@aivolearning.com";

describe("comms-svc boot env contract", () => {
  it("empty production env reports every required var", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, [
      "DATABASE_URL is required but unset",
      "SAFETY_MODERATOR_EMAIL is required but unset",
    ]);
  });

  it("rejects a non-postgres DATABASE_URL in production", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: { DATABASE_URL: "http://not-a-database", SAFETY_MODERATOR_EMAIL: MODERATOR } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, ["DATABASE_URL must be a postgres:// URL"]);
  });

  it("is quiet in test env with nothing configured", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: {} as NodeJS.ProcessEnv,
      nodeEnv: "test",
      collect: true,
    });
    assert.deepEqual(problems, []);
  });

  // SEC-3 (red team 2026-11-04): no moderator configured in production or
  // staging ⇒ the service refuses to boot (it used to page safety@aivo.local).
  for (const nodeEnv of ["production", "staging"]) {
    it(`refuses to boot in ${nodeEnv} without SAFETY_MODERATOR_EMAIL`, () => {
      const env = { DATABASE_URL: DB } as NodeJS.ProcessEnv;
      assert.deepEqual(assertBootEnv(bootEnvContract, { env, nodeEnv, collect: true }), [
        "SAFETY_MODERATOR_EMAIL is required but unset",
      ]);
      assert.throws(() => assertBootEnv(bootEnvContract, { env, nodeEnv }), /SAFETY_MODERATOR_EMAIL is required/);
    });
  }

  it("rejects an undeliverable moderator address in production", () => {
    for (const bad of [
      "safety@aivo.local",
      "safety@localhost",
      "not-an-address",
      "ops@example.invalid",
      // X16: RFC 2606 / RFC 6761 reserved placeholder domains.
      "safety@example.com",
      "safety@EXAMPLE.COM",
      "safety@example.org",
      "safety@example.net",
      "safety@mail.example.com",
      "safety@example.com.",
      "moderator@example.test",
      "safety@aivo.test",
      "safety@aivo.example",
      "safety@aivo.invalid",
      "safety@aivo.localhost",
    ]) {
      const problems = assertBootEnv(bootEnvContract, {
        env: { DATABASE_URL: DB, SAFETY_MODERATOR_EMAIL: bad } as NodeJS.ProcessEnv,
        nodeEnv: "production",
        collect: true,
      });
      assert.equal(problems.length, 1, bad);
      assert.match(problems[0], /SAFETY_MODERATOR_EMAIL must be/);
    }
  });

  it("does not mistake a real domain that merely contains a reserved name for a placeholder", () => {
    for (const good of ["safety@notexample.com", "safety@example.com.au", "safety@testing.aivolearning.com", "safety@example-district.org"]) {
      const problems = assertBootEnv(bootEnvContract, {
        env: { DATABASE_URL: DB, SAFETY_MODERATOR_EMAIL: good } as NodeJS.ProcessEnv,
        nodeEnv: "production",
        collect: true,
      });
      assert.deepEqual(problems, [], good);
    }
  });

  it("boots in production with a real moderator address", () => {
    const problems = assertBootEnv(bootEnvContract, {
      env: { DATABASE_URL: DB, SAFETY_MODERATOR_EMAIL: MODERATOR } as NodeJS.ProcessEnv,
      nodeEnv: "production",
      collect: true,
    });
    assert.deepEqual(problems, []);
  });
});

// The boot refusal and the helm values ship together: if a values file loses
// the address (or carries an undeliverable one) every comms-svc pod in that
// environment crash-loops, so the two are pinned to each other here.
describe("helm delivers a moderator address the boot contract accepts", () => {
  for (const nodeEnv of ["production", "staging"]) {
    it(`values-${nodeEnv}.yaml sets a deliverable SAFETY_MODERATOR_EMAIL`, () => {
      const values = readFileSync(
        new URL(`../../../infra/helm/aivo-service/values-${nodeEnv}.yaml`, import.meta.url),
        "utf8",
      );
      const match = values.match(/^  SAFETY_MODERATOR_EMAIL:\s*"([^"]+)"\s*$/m);
      assert.ok(match, `values-${nodeEnv}.yaml env.SAFETY_MODERATOR_EMAIL is missing`);
      const problems = assertBootEnv(bootEnvContract, {
        env: { DATABASE_URL: DB, SAFETY_MODERATOR_EMAIL: match[1] } as NodeJS.ProcessEnv,
        nodeEnv,
        collect: true,
      });
      assert.deepEqual(problems, []);
      assert.equal(safetyModeratorEmail({ NODE_ENV: nodeEnv, SAFETY_MODERATOR_EMAIL: match[1] }), match[1]);
    });
  }
});

describe("comms-svc safety moderator address", () => {
  it("uses the configured address in every environment", () => {
    for (const NODE_ENV of ["production", "staging", "development", "test"]) {
      assert.equal(safetyModeratorEmail({ NODE_ENV, SAFETY_MODERATOR_EMAIL: MODERATOR }), MODERATOR);
    }
  });

  it("keeps a clearly local default only for NODE_ENV development/test", () => {
    assert.equal(safetyModeratorEmail({ NODE_ENV: "development" }), LOCAL_SAFETY_MODERATOR_EMAIL);
    assert.equal(safetyModeratorEmail({ NODE_ENV: "test" }), LOCAL_SAFETY_MODERATOR_EMAIL);
    assert.match(LOCAL_SAFETY_MODERATOR_EMAIL, /@localhost$/);
  });

  it("has no fallback address in production, staging or an unknown NODE_ENV", () => {
    for (const NODE_ENV of ["production", "staging", undefined, ""]) {
      assert.equal(safetyModeratorEmail({ NODE_ENV }), null, String(NODE_ENV));
    }
  });
});
