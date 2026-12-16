import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  fixtureAuthHeaderOk,
  fixtureDiagnosticsAllowed,
  fixtureTestModeEnabled,
} from "../src/lib/fixture-diagnostics.js";

// #607 review thread 4948130652: service authentication alone must never
// unlock reviewer quotes. Only a verified staging fixture request does.

const STAGING_FIXTURE_ENV = {
  LEARNING_TEST_MODE: "1",
  NODE_ENV: "staging",
  FIXTURE_AUTH_TOKEN: "fixture-secret",
} as NodeJS.ProcessEnv;

const VERIFIED_HEADERS = { "x-fixture-diagnostics": "1", "x-fixture-auth": "fixture-secret" };

describe("A1-Diag-1 fixture diagnostics gate", () => {
  it("allows quotes only for a service caller with the fixture secret in fixture test mode", () => {
    assert.equal(fixtureDiagnosticsAllowed("service", VERIFIED_HEADERS, STAGING_FIXTURE_ENV), true);
  });

  it("refuses a service caller that only sends x-fixture-diagnostics (the old rule)", () => {
    assert.equal(
      fixtureDiagnosticsAllowed("service", { "x-fixture-diagnostics": "1" }, STAGING_FIXTURE_ENV),
      false,
    );
  });

  it("refuses a wrong or empty fixture secret", () => {
    for (const secret of ["wrong-secret", "", "fixture-secre", "fixture-secret "]) {
      assert.equal(
        fixtureDiagnosticsAllowed(
          "service",
          { "x-fixture-diagnostics": "1", "x-fixture-auth": secret },
          STAGING_FIXTURE_ENV,
        ),
        false,
        `secret ${JSON.stringify(secret)} must not pass`,
      );
    }
  });

  it("refuses every non-service relationship even with the secret", () => {
    for (const relationship of ["self", "guardian", "teacher", "district_admin", undefined]) {
      assert.equal(fixtureDiagnosticsAllowed(relationship, VERIFIED_HEADERS, STAGING_FIXTURE_ENV), false);
    }
  });

  it("refuses without the diagnostics header", () => {
    assert.equal(
      fixtureDiagnosticsAllowed("service", { "x-fixture-auth": "fixture-secret" }, STAGING_FIXTURE_ENV),
      false,
    );
  });

  it("is off in production, with test mode off, or with no fixture secret configured", () => {
    const off: NodeJS.ProcessEnv[] = [
      { ...STAGING_FIXTURE_ENV, NODE_ENV: "production" },
      { ...STAGING_FIXTURE_ENV, LEARNING_TEST_MODE: "0" },
      { ...STAGING_FIXTURE_ENV, LEARNING_TEST_MODE: undefined },
      { ...STAGING_FIXTURE_ENV, FIXTURE_AUTH_TOKEN: "" },
      { ...STAGING_FIXTURE_ENV, FIXTURE_AUTH_TOKEN: undefined },
    ];
    for (const env of off) {
      assert.equal(fixtureTestModeEnabled(env), false);
      assert.equal(fixtureDiagnosticsAllowed("service", VERIFIED_HEADERS, env), false);
    }
  });

  it("never accepts a repeated (array) fixture-auth header", () => {
    assert.equal(
      fixtureAuthHeaderOk({ "x-fixture-auth": ["fixture-secret", "fixture-secret"] }, STAGING_FIXTURE_ENV),
      false,
    );
  });
});
