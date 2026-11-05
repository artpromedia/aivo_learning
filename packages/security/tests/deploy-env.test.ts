import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assertNoTestModeInProduction,
  enabledTestModeFlags,
  isProductionDeploy,
  resolveDeployEnv,
  TestModeInProductionError,
} from "../src/deploy-env.js";
import { assertBootEnv, BootEnvError, type BootEnvContract } from "../src/boot-env.js";

type Env = Record<string, string | undefined>;

test("unset AIVO_DEPLOY_ENV under NODE_ENV=production is production", () => {
  assert.equal(resolveDeployEnv({ NODE_ENV: "production" }), "production");
  assert.equal(resolveDeployEnv({ NODE_ENV: "production", AIVO_DEPLOY_ENV: "" }), "production");
  assert.equal(resolveDeployEnv({ NODE_ENV: "production", AIVO_DEPLOY_ENV: "   " }), "production");
  assert.equal(isProductionDeploy({ NODE_ENV: "production" }), true);
});

test("only explicit development/test/staging/preview values are non-production", () => {
  for (const value of ["development", "test", "staging", "preview", "Staging", " preview "]) {
    assert.equal(isProductionDeploy({ NODE_ENV: "production", AIVO_DEPLOY_ENV: value }), false, value);
  }
  for (const value of ["production", "prod", "live", "qa", "stage", "dev", "unknown"]) {
    assert.equal(resolveDeployEnv({ NODE_ENV: "production", AIVO_DEPLOY_ENV: value }), "production", value);
    // An explicit unknown value is production even when NODE_ENV is not.
    assert.equal(resolveDeployEnv({ NODE_ENV: "development", AIVO_DEPLOY_ENV: value }), "production", value);
  }
});

test("without AIVO_DEPLOY_ENV, a non-production NODE_ENV keeps its meaning", () => {
  assert.equal(resolveDeployEnv({ NODE_ENV: "staging" }), "staging");
  assert.equal(resolveDeployEnv({ NODE_ENV: "test" }), "test");
  assert.equal(resolveDeployEnv({ NODE_ENV: "development" }), "development");
  assert.equal(resolveDeployEnv({}), "development");
  // The nodeEnv argument wins over env.NODE_ENV (assertBootEnv passes it).
  assert.equal(resolveDeployEnv({ NODE_ENV: "development" }, "production"), "production");
});

test("enabledTestModeFlags lists truthy *_TEST_MODE names only", () => {
  const env: Env = {
    IDENTITY_TEST_MODE: "1",
    FAMILY_TEST_MODE: "true",
    COMMS_TEST_MODE: "0",
    BILLING_TEST_MODE: "false",
    WEB_TEST_MODE: "",
    TUTOR_TEST_MODE: " TRUE ",
    TEST_MODE_NOTES: "1",
    E2E_CLERK_TEST_MODEL: "1",
  };
  assert.deepEqual(enabledTestModeFlags(env), ["FAMILY_TEST_MODE", "IDENTITY_TEST_MODE", "TUTOR_TEST_MODE"]);
});

test("a production process with a truthy *_TEST_MODE refuses to boot", () => {
  for (const value of ["1", "true"]) {
    const env: Env = { NODE_ENV: "production", IDENTITY_TEST_MODE: value };
    assert.throws(() => assertNoTestModeInProduction(env), TestModeInProductionError);
  }
  // Unset AIVO_DEPLOY_ENV is production: refused.
  assert.throws(
    () => assertNoTestModeInProduction({ NODE_ENV: "production", WEB_TEST_MODE: "1" }),
    /WEB_TEST_MODE is enabled/,
  );
});

test("falsy flags and non-production deployments boot", () => {
  assert.doesNotThrow(() =>
    assertNoTestModeInProduction({
      NODE_ENV: "production",
      IDENTITY_TEST_MODE: "0",
      FAMILY_TEST_MODE: "0",
      TUTOR_TEST_MODE: "0",
      LEARNING_TEST_MODE: "0",
      COMMS_TEST_MODE: "0",
      BILLING_TEST_MODE: "false",
    }),
  );
  // Staging (helm NODE_ENV=staging) and the staging web overlay
  // (NODE_ENV=production + AIVO_DEPLOY_ENV=staging) run fixtures on purpose.
  assert.doesNotThrow(() => assertNoTestModeInProduction({ NODE_ENV: "staging", IDENTITY_TEST_MODE: "1" }));
  assert.doesNotThrow(() =>
    assertNoTestModeInProduction({ NODE_ENV: "production", AIVO_DEPLOY_ENV: "staging", WEB_TEST_MODE: "1" }),
  );
  assert.doesNotThrow(() => assertNoTestModeInProduction({ NODE_ENV: "test", FAMILY_TEST_MODE: "1" }));
});

const CONTRACT: BootEnvContract = { service: "example-svc", vars: [] };

test("assertBootEnv refuses a production boot with a truthy *_TEST_MODE (every service)", () => {
  const env = { NODE_ENV: "production", COMMS_TEST_MODE: "1" } as NodeJS.ProcessEnv;
  const problems = assertBootEnv(CONTRACT, { env, collect: true });
  assert.deepEqual(problems, [
    'COMMS_TEST_MODE is enabled — test-mode flags are forbidden in production (set it to "0" or remove it)',
  ]);
  assert.throws(() => assertBootEnv(CONTRACT, { env }), BootEnvError);
  // The nodeEnv option is honored the same way the contract checks honor it.
  assert.throws(
    () => assertBootEnv(CONTRACT, { env: { LEARNING_TEST_MODE: "true" } as NodeJS.ProcessEnv, nodeEnv: "production" }),
    BootEnvError,
  );
});

test("assertBootEnv keeps staging and local test-mode flags bootable", () => {
  for (const nodeEnv of ["staging", "test", "development"]) {
    const env = { NODE_ENV: nodeEnv, IDENTITY_TEST_MODE: "1" } as NodeJS.ProcessEnv;
    assert.deepEqual(assertBootEnv(CONTRACT, { env, collect: true }), [], nodeEnv);
  }
  const helmProduction = {
    NODE_ENV: "production",
    IDENTITY_TEST_MODE: "0",
    FAMILY_TEST_MODE: "0",
    TUTOR_TEST_MODE: "0",
    LEARNING_TEST_MODE: "0",
    COMMS_TEST_MODE: "0",
    BILLING_TEST_MODE: "false",
  } as NodeJS.ProcessEnv;
  assert.deepEqual(assertBootEnv(CONTRACT, { env: helmProduction, collect: true }), []);
});
