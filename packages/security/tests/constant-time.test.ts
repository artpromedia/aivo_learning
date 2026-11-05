import { describe, it, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { timingSafeEqualAny, timingSafeEqualString } from "../src/timing-safe.js";
import { matchesInternalServiceToken, matchesLegacyInternalSecret } from "../src/internal-service-token.js";

const SAVED = {
  TOKEN: process.env.INTERNAL_SERVICE_TOKEN,
  KEY: process.env.INTERNAL_SERVICE_KEY,
  NODE_ENV: process.env.NODE_ENV,
  MODE: process.env.AIVO_SERVICE_AUTH_MODE,
};

function restore() {
  const put = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
  put("INTERNAL_SERVICE_TOKEN", SAVED.TOKEN);
  put("INTERNAL_SERVICE_KEY", SAVED.KEY);
  put("NODE_ENV", SAVED.NODE_ENV);
  put("AIVO_SERVICE_AUTH_MODE", SAVED.MODE);
}

/** Count node:crypto timingSafeEqual calls made while `fn` runs. */
function countTimingSafeEqualCalls(fn: () => void): number {
  const spy = mock.method(crypto, "timingSafeEqual");
  syncBuiltinESMExports();
  try {
    fn();
    return spy.mock.callCount();
  } finally {
    spy.mock.restore();
    syncBuiltinESMExports();
  }
}

describe("timingSafeEqualString", () => {
  it("matches equal non-empty strings only", () => {
    assert.equal(timingSafeEqualString("secret", "secret"), true);
    assert.equal(timingSafeEqualString("secret", "secreT"), false);
    assert.equal(timingSafeEqualString("secret", "secret-longer"), false);
    assert.equal(timingSafeEqualString("", ""), false);
    assert.equal(timingSafeEqualString("x", ""), false);
    assert.equal(timingSafeEqualString(undefined, undefined), false);
    assert.equal(timingSafeEqualString(["secret"], "secret"), false);
    assert.equal(timingSafeEqualString("secret", undefined), false);
  });

  it("compares fixed-length digests, so a length difference does not throw", () => {
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(timingSafeEqualString("a", "a-much-longer-secret"), false)), 1);
  });

  it("timingSafeEqualAny checks every candidate", () => {
    assert.equal(timingSafeEqualAny("b", ["a", "b", "c"]), true);
    assert.equal(timingSafeEqualAny("z", ["a", "b", "c"]), false);
    assert.equal(timingSafeEqualAny("", ["", "a"]), false);
    // A first-candidate match still compares the rest.
    assert.equal(countTimingSafeEqualCalls(() => timingSafeEqualAny("a", ["a", "b", "c"])), 3);
  });
});

describe("matchesInternalServiceToken (constant time, rollout mode)", () => {
  afterEach(restore);

  it("compares against every candidate in constant time", () => {
    process.env.NODE_ENV = "production";
    process.env.INTERNAL_SERVICE_TOKEN = "tok";
    process.env.INTERNAL_SERVICE_KEY = "key";
    delete process.env.AIVO_SERVICE_AUTH_MODE;
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(matchesInternalServiceToken("tok"), true)), 2);
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(matchesInternalServiceToken("nope"), false)), 2);
  });

  it("refuses the static secret in enforce mode", () => {
    process.env.NODE_ENV = "production";
    process.env.INTERNAL_SERVICE_TOKEN = "tok";
    process.env.AIVO_SERVICE_AUTH_MODE = "accept";
    assert.equal(matchesInternalServiceToken("tok"), true);
    process.env.AIVO_SERVICE_AUTH_MODE = "enforce";
    assert.equal(matchesInternalServiceToken("tok"), false);
  });

  it("matchesLegacyInternalSecret keeps one exact value, constant time, refused in enforce", () => {
    delete process.env.AIVO_SERVICE_AUTH_MODE;
    assert.equal(countTimingSafeEqualCalls(() => assert.equal(matchesLegacyInternalSecret("k", "k"), true)), 1);
    assert.equal(matchesLegacyInternalSecret("k", "other"), false);
    assert.equal(matchesLegacyInternalSecret("", ""), false);
    assert.equal(matchesLegacyInternalSecret("k", undefined), false);
    process.env.AIVO_SERVICE_AUTH_MODE = "enforce";
    assert.equal(matchesLegacyInternalSecret("k", "k"), false);
  });
});
