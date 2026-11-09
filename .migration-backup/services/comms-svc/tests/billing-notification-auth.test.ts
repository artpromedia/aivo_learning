/**
 * Contract tests for the billing-notification internal-key auth.
 *
 * These lock in the fix for the silent "parent never received the subscription
 * / upgrade email" failure: the internal key must be fail-closed AND its
 * misconfiguration must be loud (a boot throw) rather than a silent 401 storm
 * that strands the billing → comms outbox.
 *
 * Pure (no DB / no Postmark), so they always run under `node --test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { authorized, assertInternalKeyConfiguredInProd } from "../src/routes/billing-notifications.ts";

function withEnv(overrides: Record<string, string | undefined>, fn: () => void): void {
  const keys = Object.keys(overrides);
  const prev: Record<string, string | undefined> = {};
  for (const k of keys) prev[k] = process.env[k];
  for (const k of keys) {
    if (overrides[k] === undefined) delete process.env[k];
    else process.env[k] = overrides[k];
  }
  try {
    fn();
  } finally {
    for (const k of keys) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
}

const req = (key?: string) => ({ headers: key === undefined ? {} : { "x-internal-key": key } });

test("accepts a request whose key matches the configured INTERNAL_SERVICE_KEY", () => {
  withEnv({ INTERNAL_SERVICE_KEY: "secret-123", NODE_ENV: "production" }, () => {
    assert.equal(authorized(req("secret-123")), true);
  });
});

test("rejects a wrong or missing key when configured", () => {
  withEnv({ INTERNAL_SERVICE_KEY: "secret-123", NODE_ENV: "production" }, () => {
    assert.equal(authorized(req("nope")), false);
    assert.equal(authorized(req()), false);
  });
});

test("is fail-closed in production when the key is unset (rejects even a present header)", () => {
  withEnv({ INTERNAL_SERVICE_KEY: undefined, NODE_ENV: "production" }, () => {
    // Misconfigured prod: expected resolves to "" → reject everything rather
    // than fail open. (Boot assertion below is what makes this loud.)
    assert.equal(authorized(req("anything")), false);
    assert.equal(authorized(req()), false);
  });
});

test("accepts the dev key fallback outside production", () => {
  withEnv({ INTERNAL_SERVICE_KEY: undefined, NODE_ENV: "development" }, () => {
    assert.equal(authorized(req("aivo-internal-dev-key")), true);
    assert.equal(authorized(req("wrong")), false);
  });
});

test("assertInternalKeyConfiguredInProd throws when the key is missing in production", () => {
  withEnv({ INTERNAL_SERVICE_KEY: undefined, NODE_ENV: "production" }, () => {
    assert.throws(() => assertInternalKeyConfiguredInProd(), /INTERNAL_SERVICE_KEY is required in production/);
  });
});

test("assertInternalKeyConfiguredInProd is a no-op when configured in production", () => {
  withEnv({ INTERNAL_SERVICE_KEY: "secret-123", NODE_ENV: "production" }, () => {
    assert.doesNotThrow(() => assertInternalKeyConfiguredInProd());
  });
});

test("assertInternalKeyConfiguredInProd is a no-op outside production", () => {
  withEnv({ INTERNAL_SERVICE_KEY: undefined, NODE_ENV: "development" }, () => {
    assert.doesNotThrow(() => assertInternalKeyConfiguredInProd());
  });
});
